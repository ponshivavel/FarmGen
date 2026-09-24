import express from 'express';
import path from 'path';
import { spawn } from 'child_process';
import { createServer as createViteServer } from 'vite';

const PORT = 3000;
const PYTHON_API_PORT = 8001;
const PYTHON_API_BASE = `http://127.0.0.1:${PYTHON_API_PORT}`;

let pythonProcess: any = null;
let isPythonAvailable = false;

/**
 * Spawns and manages the Python FastAPI backend process
 */
function startPythonBackend() {
  console.log('[Server] Checking Python runtime availability...');

  // Probe if Python backend is already running on port 8001
  fetch(`${PYTHON_API_BASE}/api/satellite/health`)
    .then((res) => {
      if (res.ok) {
        console.log(`[Server] Python backend is already running on port ${PYTHON_API_PORT}.`);
        isPythonAvailable = true;
      } else {
        spawnPython();
      }
    })
    .catch(() => {
      spawnPython();
    });

  function spawnPython() {
    try {
      pythonProcess = spawn('python3', [
        'python_backend/main.py',
        String(PYTHON_API_PORT),
      ], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      // CRITICAL: Listen for 'error' event to prevent unhandled ENOENT from crashing the Node container
      pythonProcess.on('error', (err: any) => {
        console.warn(`[Server] Python backend failed to spawn (${err?.code || err?.message}). Standalone proxy mode active.`);
        pythonProcess = null;
        isPythonAvailable = false;
      });

      pythonProcess.stdout?.on('data', (data: Buffer) => {
        const text = data.toString().trim();
        if (text) console.log(`[FastAPI] ${text}`);
        isPythonAvailable = true;
      });

      pythonProcess.stderr?.on('data', (data: Buffer) => {
        const text = data.toString().trim();
        if (text) console.warn(`[FastAPI] ${text}`);
      });

      pythonProcess.on('exit', (code: number) => {
        console.log(`[FastAPI] Process exited with code ${code}. Scheduling restart in 2s...`);
        pythonProcess = null;
        isPythonAvailable = false;
        setTimeout(() => {
          if (!pythonProcess) {
            spawnPython();
          }
        }, 2000);
      });
    } catch (err: any) {
      console.warn('[Server] Could not initialize Python process:', err?.message);
      pythonProcess = null;
      isPythonAvailable = false;
    }
  }

  // Periodic supervisor watchdog every 10 seconds
  setInterval(() => {
    if (!pythonProcess) {
      console.log('[Server] Supervisor watchdog: Python process missing. Restarting...');
      spawnPython();
    }
  }, 10000);

  // Ensure graceful shutdown of python child process
  process.on('exit', () => {
    if (pythonProcess) pythonProcess.kill();
  });
  process.on('SIGINT', () => {
    if (pythonProcess) pythonProcess.kill();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    if (pythonProcess) pythonProcess.kill();
    process.exit(0);
  });
}

/**
 * Proxy helper forwarding all /api/* requests strictly to Python FastAPI backend.
 * Python is the sole business-logic and calculation authority.
 * If Python is unavailable, returns a structured 503 error with sourceStatus: UNAVAILABLE
 * instead of fabricating fake data or silently executing duplicated Node logic.
 */
async function proxyToFastApi(req: express.Request, res: express.Response) {
  const targetUrl = `${PYTHON_API_BASE}${req.originalUrl}`;
  try {
    const headers: Record<string, string> = {};
    if (req.headers['content-type']) {
      headers['Content-Type'] = req.headers['content-type'] as string;
    } else {
      headers['Content-Type'] = 'application/json';
    }
    if (req.headers['authorization']) {
      headers['Authorization'] = req.headers['authorization'] as string;
    }

    const fetchOptions: RequestInit = {
      method: req.method,
      headers,
    };

    if (['POST', 'PUT', 'PATCH'].includes(req.method) && req.body && Object.keys(req.body).length > 0) {
      fetchOptions.body = JSON.stringify(req.body);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    const apiRes = await fetch(targetUrl, {
      ...fetchOptions,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    // Update availability flag on successful communication
    isPythonAvailable = true;

    const contentType = apiRes.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await apiRes.json();
      // Map 502/503/504 to 500 so Nginx reverse proxy does not replace response with warmup.html
      const status = [502, 503, 504].includes(apiRes.status) ? 500 : apiRes.status;
      return res.status(status).json(data);
    } else {
      const text = await apiRes.text();
      const status = [502, 503, 504].includes(apiRes.status) ? 500 : apiRes.status;
      return res.status(status).send(text);
    }
  } catch (err: any) {
    isPythonAvailable = false;
    console.warn(`[Server] Python backend unavailable on port ${PYTHON_API_PORT} for ${req.method} ${req.originalUrl} (${err?.message})`);

    // Ensure Python process is active if missing
    if (!pythonProcess) {
      startPythonBackend();
    }

    // For water-zones specifically, return a valid GeoJSON FeatureCollection with UNAVAILABLE
    // so the frontend map and card can render cleanly without throwing syntax or parse errors
    if (req.originalUrl.includes('/api/water-zones')) {
      return res.status(200).json({
        type: 'FeatureCollection',
        features: [],
        source_status: 'UNAVAILABLE',
        sourceStatus: 'UNAVAILABLE',
        data_source: 'Sentinel-2 Satellite Service',
        message: 'The FarmGen backend is initializing or satellite query timed out. Please click "Try Again" or "Use Simulation Mode".',
        status: 'error',
      });
    }

    // Do NOT return 502, 503, or 504 because Nginx intercepts them and serves warmup.html (HTML instead of JSON).
    // Return HTTP 500 with JSON payload instead.
    return res.status(500).json({
      status: 'error',
      sourceStatus: 'UNAVAILABLE',
      error: 'Python backend is unavailable',
      message: 'The FarmGen Python backend is currently initializing. Please try again in a few moments.',
      endpoint: req.originalUrl,
    });
  }
}

async function startServer() {
  // Launch Python FastAPI backend
  startPythonBackend();

  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Gateway health check (Node server status)
  app.get('/gateway/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'FarmGen Gateway Server',
      role: 'Static Frontend Hosting & Reverse Proxy',
      pythonBackend: isPythonAvailable ? 'CONNECTED' : 'DISCONNECTED_OR_STARTING',
      pythonPort: PYTHON_API_PORT,
      singleSourceOfTruth: 'Python FastAPI',
    });
  });

  // ==========================================
  // Forward ALL /api/* requests strictly to Python
  // Single source of truth. No silent fallback calculations.
  // ==========================================
  app.use('/api', async (req, res) => {
    await proxyToFastApi(req, res);
  });

  // ==========================================
  // Vite middleware / static files (Static Hosting Only)
  // ==========================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[FarmGen] Server running on port ${PORT} (Proxying /api -> http://127.0.0.1:${PYTHON_API_PORT})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FarmGen server:', err);
  process.exit(1);
});

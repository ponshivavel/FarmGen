export interface UserSession {
  authenticated: boolean;
  role?: 'FARMER' | 'ADMIN' | 'BUYER';
  username?: string;
  farmer?: any;
  buyer?: any;
}

const AUTH_TOKEN_KEY = 'farmgen_auth_token';
let inMemoryToken: string | null = null;

export function getAuthToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || sessionStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
      sessionStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      sessionStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function clearAuthToken(): void {
  setAuthToken(null);
}

/**
 * Log in as either Farmer, Buyer, or Admin.
 * Credential validation takes place strictly on Python backend.
 */
export async function login(username: string, password: string): Promise<{
  success: boolean;
  role?: 'FARMER' | 'ADMIN' | 'BUYER';
  token?: string;
  farmer?: any;
  buyer?: any;
  error?: string;
}> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json();
    if (res.ok && data.success && data.token) {
      setAuthToken(data.token);
      if (data.role === 'ADMIN') {
        try {
          sessionStorage.setItem('farmgen_admin_token', data.token);
        } catch {
          // Ignore storage errors in restricted contexts
        }
      }
      return {
        success: true,
        role: data.role,
        token: data.token,
        farmer: data.farmer,
        buyer: data.buyer,
      };
    }

    return {
      success: false,
      error: data.detail || data.error || 'Invalid username or password',
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error during login',
    };
  }
}

/**
 * Verify current session on Python backend.
 */
export async function verifyCurrentSession(): Promise<UserSession> {
  const token = getAuthToken();
  if (!token) {
    return { authenticated: false };
  }

  try {
    const res = await fetch('/api/auth/me', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (res.ok) {
      const data = await res.json();
      if (data.authenticated) {
        return {
          authenticated: true,
          role: data.role,
          username: data.username,
        };
      }
    }
  } catch {
    // Error connecting to backend
  }

  clearAuthToken();
  return { authenticated: false };
}

/**
 * Log out current session on Python backend.
 */
export async function logout(): Promise<void> {
  const token = getAuthToken();
  if (token) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch {
      // Ignore network errors on logout
    }
  }
  clearAuthToken();
}

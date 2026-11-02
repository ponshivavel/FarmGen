import { AdminDashboardData } from '../types/farm';

const ADMIN_TOKEN_KEY = 'farmgen_admin_token';

let inMemoryToken: string | null = null;

export function getAdminToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) || sessionStorage.getItem('farmgen_auth_token');
  } catch {
    return null;
  }
}

export function setAdminToken(token: string | null): void {
  inMemoryToken = token;
  try {
    if (token) {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function clearAdminToken(): void {
  setAdminToken(null);
}

/**
 * Authenticates admin via Python FastAPI backend.
 * Never stores or receives credentials locally; sends to backend for validation.
 */
export async function loginAdmin(username: string, password: string): Promise<{ success: boolean; token?: string; error?: string }> {
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json();
    if (res.ok && data.success && data.token) {
      setAdminToken(data.token);
      return { success: true, token: data.token };
    }

    return {
      success: false,
      error: data.detail || data.error || 'Invalid admin credentials',
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error during admin authentication',
    };
  }
}

/**
 * Verifies if current admin session is valid on backend.
 */
export async function verifyAdminSession(): Promise<boolean> {
  const token = getAdminToken();
  if (!token) return false;

  try {
    const res = await fetch('/api/admin/verify', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (res.ok) {
      const data = await res.json();
      return Boolean(data.authenticated);
    }
  } catch {
    // Connection failure or invalid
  }
  return false;
}

/**
 * Fetches general system statistics from PostgreSQL via backend.
 */
export async function fetchAdminDashboard(): Promise<AdminDashboardData> {
  const token = getAdminToken();
  if (!token) {
    throw new Error('Unauthorized: Admin authentication token required');
  }

  const res = await fetch('/api/admin/dashboard', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    if (res.status === 401) {
      clearAdminToken();
      throw new Error('Admin session expired. Please sign in again.');
    }
    const errText = await res.text();
    throw new Error(`Failed to load admin dashboard: ${errText || res.statusText}`);
  }

  return await res.json();
}

export interface AdminFarmerSummary {
  id: string;
  name: string;
  username: string;
  email: string;
  farm_count: number;
  total_area_acres: number;
  crop: string;
  status: string;
  registered_at: string;
}

export interface AdminFarmerDetail extends AdminFarmerSummary {
  language?: string;
  unit_preference?: string;
  farms: {
    farm_id: string;
    farm_name: string;
    location?: string;
    district?: string;
    state?: string;
    area_acres: number;
    crop_name?: string;
    crop_status?: string;
    variety?: string;
    sowing_date?: string;
    growth_stage?: string;
    boundary_polygon?: [number, number][];
  }[];
}

/**
 * Fetches registered farmers list from PostgreSQL via protected admin endpoint.
 */
export async function fetchAdminUsers(): Promise<AdminFarmerSummary[]> {
  const token = getAdminToken();
  if (!token) {
    throw new Error('Unauthorized: Admin authentication token required');
  }

  const res = await fetch('/api/admin/users', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    if (res.status === 401) {
      clearAdminToken();
      throw new Error('Admin session expired. Please sign in again.');
    }
    throw new Error('Failed to load registered farmers');
  }

  return await res.json();
}

/**
 * Fetches single farmer details and farm boundaries from PostgreSQL.
 */
export async function fetchAdminUserDetail(farmerId: string): Promise<AdminFarmerDetail> {
  const token = getAdminToken();
  if (!token) {
    throw new Error('Unauthorized: Admin authentication token required');
  }

  const res = await fetch(`/api/admin/users/${encodeURIComponent(farmerId)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    if (res.status === 401) {
      clearAdminToken();
      throw new Error('Admin session expired. Please sign in again.');
    }
    throw new Error(`Failed to load details for farmer: ${farmerId}`);
  }

  return await res.json();
}

/**
 * Logs out admin session.
 */
export async function logoutAdmin(): Promise<void> {
  const token = getAdminToken();
  if (token) {
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch {
      // Ignore network errors on logout
    }
  }
  clearAdminToken();
}

export interface AdminMarketRateRecord {
  rate_id: string;
  crop: string;
  market: string;
  district?: string;
  state?: string;
  modal_price: number;
  min_price?: number;
  max_price?: number;
  unit?: string;
  currency?: string;
  source?: string;
  status?: string;
  publication_date: string;
  notes?: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
}

export async function fetchAdminMarketRates(crop?: string, market?: string): Promise<AdminMarketRateRecord[]> {
  const token = getAdminToken();
  if (!token) throw new Error('Unauthorized: Admin authentication token required');
  const params = new URLSearchParams();
  if (crop) params.set('crop', crop);
  if (market) params.set('market', market);

  const res = await fetch(`/api/admin/market-rates?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new Error('Admin authorization required');
    throw new Error('Failed to fetch admin reference rates');
  }
  return await res.json();
}

export async function saveAdminMarketRate(rateData: Partial<AdminMarketRateRecord>): Promise<{ success: boolean; rate?: any; error?: string }> {
  const token = getAdminToken();
  if (!token) throw new Error('Unauthorized: Admin authentication token required');

  const res = await fetch('/api/admin/market-rates', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(rateData),
  });
  const data = await res.json();
  if (!res.ok) {
    return { success: false, error: data.detail || data.error || 'Failed to save reference rate' };
  }
  return { success: true, rate: data.rate };
}

export async function deleteAdminMarketRate(rateId: string): Promise<boolean> {
  const token = getAdminToken();
  if (!token) throw new Error('Unauthorized: Admin authentication token required');

  const res = await fetch(`/api/admin/market-rates?rate_id=${encodeURIComponent(rateId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.ok;
}

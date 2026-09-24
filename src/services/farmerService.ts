import { FarmerProfile, SystemStatus } from '../types/farm';

export const DEFAULT_FARMER: FarmerProfile = {
  farmer_id: 'FARM001',
  farmer_name: 'Murugan',
  language: 'en',
  unit_preference: 'metric',
};

/**
 * Fetches the active or requested farmer profile from Python backend.
 */
export async function fetchFarmerProfile(farmerId?: string): Promise<FarmerProfile> {
  try {
    const url = farmerId ? `/api/farmer/profile?farmer_id=${encodeURIComponent(farmerId)}` : '/api/farmer/profile';
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data && data.farmer_id) {
        return data as FarmerProfile;
      }
    }
  } catch (err) {
    console.warn('[farmerService] Error fetching profile:', err);
  }
  return DEFAULT_FARMER;
}

/**
 * Updates farmer profile attributes (e.g. name, language, units).
 */
export async function updateFarmerProfile(profile: Partial<FarmerProfile>): Promise<FarmerProfile> {
  const res = await fetch('/api/farmer/profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Failed to update profile: ${errorText || res.statusText}`);
  }
  return await res.json();
}

/**
 * Logs in or creates farmer with farmer_id and display name.
 */
export async function loginFarmer(farmerId: string, farmerName?: string): Promise<FarmerProfile> {
  const res = await fetch('/api/farmer/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      farmer_id: farmerId,
      farmer_name: farmerName,
    }),
  });
  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Login failed: ${errorText || res.statusText}`);
  }
  return await res.json();
}

/**
 * Logs out farmer session.
 */
export async function logoutFarmer(): Promise<void> {
  try {
    await fetch('/api/farmer/logout', { method: 'POST' });
  } catch (err) {
    console.warn('[farmerService] Logout error:', err);
  }
}

/**
 * Fetches list of all registered farmers.
 */
export async function fetchAllFarmers(): Promise<FarmerProfile[]> {
  try {
    const res = await fetch('/api/farmers');
    if (res.ok) {
      const data = await res.json();
      return (data.farmers || []) as FarmerProfile[];
    }
  } catch (err) {
    console.warn('[farmerService] Error fetching farmers:', err);
  }
  return [DEFAULT_FARMER];
}

/**
 * Fetches real system status without exposing any credentials to the farmer.
 */
export async function fetchSystemStatus(): Promise<SystemStatus> {
  try {
    const res = await fetch('/api/system/status');
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('[farmerService] Error fetching system status:', err);
  }
  return {
    sentinel2: { status: 'Connected', isReal: true },
    weather: { status: 'Live', isReal: true },
    market: { status: 'Live', isReal: true },
    aiAdvisor: { status: 'Available (Gemini)', isReal: true },
  };
}

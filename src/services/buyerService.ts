import { getAuthToken } from './authService';

export interface BuyerListing {
  listing_id: string;
  buyer_id: string;
  buyer_name: string;
  crop: string;
  variety?: string;
  quantity: number;
  quantity_unit: string;
  offered_price: number;
  price_unit: string;
  quality_grade?: string;
  delivery_location: string;
  district?: string;
  contact_method: string;
  contact_phone?: string;
  contact_email?: string;
  status: 'ACTIVE' | 'CLOSED' | 'WITHDRAWN';
  notes?: string;
  expiry_date?: string;
  created_at?: string;
  updated_at?: string;
}

export interface BuyerProfile {
  buyer_id: string;
  buyer_name: string;
  company_name?: string;
  email: string;
  phone?: string;
  location?: string;
  district?: string;
  state?: string;
}

export async function fetchBuyerListings(): Promise<BuyerListing[]> {
  const token = getAuthToken();
  if (!token) throw new Error('Buyer authentication required');

  const res = await fetch('/api/buyer/listings', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    if (res.status === 403 || res.status === 401) {
      throw new Error('Buyer authentication required');
    }
    throw new Error('Failed to fetch buyer procurement listings');
  }
  return await res.json();
}

export async function createBuyerListing(listingData: Partial<BuyerListing>): Promise<{
  success: boolean;
  listing?: BuyerListing;
  error?: string;
}> {
  const token = getAuthToken();
  if (!token) throw new Error('Buyer authentication required');

  const res = await fetch('/api/buyer/listings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(listingData),
  });
  const data = await res.json();
  if (!res.ok) {
    return {
      success: false,
      error: data.detail || data.error || 'Failed to create listing',
    };
  }
  return { success: true, listing: data.listing };
}

export async function updateBuyerListing(
  listingId: string,
  updates: Partial<BuyerListing>
): Promise<{ success: boolean; error?: string }> {
  const token = getAuthToken();
  if (!token) throw new Error('Buyer authentication required');

  const res = await fetch('/api/buyer/listings/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ listing_id: listingId, ...updates }),
  });
  const data = await res.json();
  if (!res.ok) {
    return {
      success: false,
      error: data.detail || data.error || 'Failed to update listing',
    };
  }
  return { success: true };
}

export async function deleteBuyerListing(listingId: string): Promise<boolean> {
  const token = getAuthToken();
  if (!token) throw new Error('Buyer authentication required');

  const res = await fetch(`/api/buyer/listings?listing_id=${encodeURIComponent(listingId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.ok;
}

export async function fetchBuyerProfile(): Promise<BuyerProfile | null> {
  const token = getAuthToken();
  if (!token) return null;

  try {
    const res = await fetch('/api/buyer/profile', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // Return null on failure
  }
  return null;
}

export interface BuyerOrder {
  order_id: string;
  buyer_id: string;
  buyer_name: string;
  company_name?: string;
  farmer_id: string;
  farmer_name: string;
  farm_name: string;
  crop: string;
  variety?: string;
  quantity: number;
  quantity_unit: string;
  unit_price: number;
  total_price: number;
  delivery_location: string;
  district?: string;
  pickup_date?: string;
  status: 'OFFER_SENT' | 'CONFIRMED' | 'PICKUP_SCHEDULED' | 'DELIVERED' | 'SETTLED' | 'CANCELLED';
  payment_terms?: string;
  quality_grade?: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface ProduceFeedItem {
  produce_id: string;
  farm_id: string;
  farm_name: string;
  farmer_id: string;
  farmer_name: string;
  crop: string;
  variety: string;
  crop_stage: string;
  available_quantity: number;
  quantity_unit: string;
  expected_price: number;
  price_unit: string;
  quality_grade: string;
  district: string;
  location: string;
  harvest_date: string;
  status: string;
  farmer_phone: string;
  farmer_notes: string;
}

export async function fetchBuyerOrders(): Promise<BuyerOrder[]> {
  const token = getAuthToken();
  if (!token) throw new Error('Buyer authentication required');

  const res = await fetch('/api/buyer/orders', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    if (res.status === 403 || res.status === 401) {
      throw new Error('Buyer authentication required');
    }
    throw new Error('Failed to fetch buyer procurement orders');
  }
  return await res.json();
}

export async function createBuyerOrder(orderData: Partial<BuyerOrder>): Promise<{
  success: boolean;
  order?: BuyerOrder;
  error?: string;
}> {
  const token = getAuthToken();
  if (!token) throw new Error('Buyer authentication required');

  const res = await fetch('/api/buyer/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(orderData),
  });
  const data = await res.json();
  if (!res.ok) {
    return {
      success: false,
      error: data.detail || data.error || 'Failed to place procurement order',
    };
  }
  return { success: true, order: data.order };
}

export async function updateBuyerOrderStatus(
  orderId: string,
  status: string,
  notes?: string
): Promise<{ success: boolean; error?: string }> {
  const token = getAuthToken();
  if (!token) throw new Error('Buyer authentication required');

  const res = await fetch('/api/buyer/orders/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ order_id: orderId, status, notes }),
  });
  const data = await res.json();
  if (!res.ok) {
    return {
      success: false,
      error: data.detail || data.error || 'Failed to update order status',
    };
  }
  return { success: true };
}

export async function fetchProduceFeed(): Promise<ProduceFeedItem[]> {
  const res = await fetch('/api/buyer/produce-feed');
  if (!res.ok) {
    throw new Error('Failed to fetch available produce feed');
  }
  return await res.json();
}

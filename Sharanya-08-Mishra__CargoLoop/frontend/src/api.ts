const API_BASE = '/api';

let currentRole = 'company';
export function setApiRole(role: string) {
  currentRole = role;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      'x-cargoloop-role': currentRole,
      ...(options?.headers || {}),
    },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    const err: any = new Error(data.error || 'Request failed');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

export const api = {
  getOverview: () => request<any>('/overview'),
  getUsers: () => request<any[]>('/users'),
  getVehicles: () => request<any[]>('/vehicles'),
  createVehicle: (body: any) =>
    request<any>('/vehicles', { method: 'POST', body: JSON.stringify(body) }),
  getShipments: () => request<any[]>('/shipments'),
  createShipment: (body: any) =>
    request<any>('/shipments', { method: 'POST', body: JSON.stringify(body) }),
  matchShipment: (shipmentId: number) => request<any>(`/match/${shipmentId}`),
  createBooking: (body: any) =>
    request<any>('/bookings', { method: 'POST', body: JSON.stringify(body) }),
  getPackages: () => request<any[]>('/packages'),
  getPackageDetail: (code: string) => request<any>(`/packages/${encodeURIComponent(code)}`),
  scanPackage: (code: string, body: any) =>
    request<any>(`/packages/${encodeURIComponent(code)}/scan`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  verifyDelivery: (code: string, body: any) =>
    request<any>(`/packages/${encodeURIComponent(code)}/verify-delivery`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getIncidents: () => request<any[]>('/incidents'),
  updateIncident: (id: number, status: string) =>
    request<any>(`/incidents/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  getRecoveryCases: () => request<any[]>('/recovery'),
  reportMissing: (body: any) =>
    request<any>('/recovery/report', { method: 'POST', body: JSON.stringify(body) }),
  matchUnidentified: (body: any) =>
    request<any>('/recovery/match-unidentified', { method: 'POST', body: JSON.stringify(body) }),
  updateRecoveryCase: (id: number, body: any) =>
    request<any>(`/recovery/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  getReverseLogistics: () => request<any>('/reverse-logistics'),
  getMapData: () => request<any>('/map-data'),
  getJourneyIntelligence: (vehicleId: number) =>
    request<any>(`/journey-intelligence/${vehicleId}`),
  simulateDisruption: (body: {
    vehicleId: number;
    scenario:
      | 'VEHICLE_BREAKDOWN'
      | 'HIGHWAY_CLOSURE'
      | 'SHIPMENT_CANCELLATION'
      | 'UNEXPECTED_DEMAND'
      | 'DELAYED_PICKUP';
  }) =>
    request<any>('/journey-intelligence/simulate-disruption', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  chatCargoPilot: (body: { message: string; role: string; history: { role: string; text: string }[] }) =>
    request<{ configured: boolean; model: string; reply: string }>('/chat', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getRoadRoute: (fromLat: number, fromLng: number, toLat: number, toLng: number) =>
    request<any>(`/route?fromLat=${fromLat}&fromLng=${fromLng}&toLat=${toLat}&toLng=${toLng}`),
  geocodeAddress: (q: string) =>
    request<any>(`/geocode?q=${encodeURIComponent(q)}`),
  getWeather: (city: string) =>
    request<any>(`/weather?city=${encodeURIComponent(city)}`),
  uploadPhoto: async (file: File): Promise<{ url: string }> => {
    const fd = new FormData();
    fd.append('photo', file);
    const res = await fetch(`${API_BASE}/upload`, { method: 'POST', body: fd });
    if (!res.ok) throw new Error('Photo upload failed');
    return res.json();
  },
};

export const CITIES = ['Bengaluru', 'Hyderabad', 'Chennai', 'Pune', 'Mumbai'];

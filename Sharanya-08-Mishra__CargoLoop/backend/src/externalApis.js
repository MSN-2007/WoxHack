import { haversineKm } from './matching.js';

const routeCache = new Map();
const geocodeCache = new Map();
const weatherCache = new Map();

// 1. OSRM Road Routing API (with caching + timeout + graceful fallback)
export async function getRoadRoute(fromLat, fromLng, toLat, toLng) {
  const key = `${Number(fromLat).toFixed(3)},${Number(fromLng).toFixed(3)}->${Number(toLat).toFixed(3)},${Number(toLng).toFixed(3)}`;
  if (routeCache.has(key)) {
    return { ...routeCache.get(key), cached: true };
  }

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route) throw new Error('No route returned by OSRM');

    const result = {
      source: 'OSRM_LIVE',
      distanceKm: Math.round((route.distance / 1000) * 10) / 10,
      durationMins: Math.round(route.duration / 60),
      // Convert [lng, lat] -> [lat, lng] for Leaflet
      coordinates: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    };
    routeCache.set(key, result);
    return { ...result, cached: false };
  } catch (err) {
    const fallbackKm = Math.round(haversineKm(fromLat, fromLng, toLat, toLng) * 1.18);
    return {
      source: 'FALLBACK_ESTIMATE',
      distanceKm: fallbackKm,
      durationMins: Math.round((fallbackKm / 52) * 60),
      coordinates: [
        [Number(fromLat), Number(fromLng)],
        [Number(toLat), Number(toLng)],
      ],
      cached: false,
      fallbackReason: err.message,
    };
  }
}

// 2. OpenStreetMap Nominatim Geocoding API (respects usage policy + caching)
export async function geocodeAddress(query) {
  const clean = String(query || '').trim();
  if (!clean) return { source: 'NOMINATIM', results: [] };
  const key = clean.toLowerCase();
  if (geocodeCache.has(key)) {
    return { source: 'NOMINATIM', cached: true, results: geocodeCache.get(key) };
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'CargoLoop-WOXHACK2026/1.0 (hackathon-demo)' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
    const raw = await res.json();
    const results = raw.map((item) => ({
      displayName: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
    }));
    geocodeCache.set(key, results);
    return { source: 'NOMINATIM_LIVE', cached: false, results };
  } catch (err) {
    return { source: 'FALLBACK', cached: false, results: [], error: err.message };
  }
}

// 3. Open-Meteo Weather API (free, no key required, 15-min cache)
export async function getCorridorWeather(lat, lng, city = '') {
  const key = `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`;
  const cached = weatherCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < 15 * 60 * 1000) {
    return { ...cached.data, cached: true };
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation,wind_speed_10m,weather_code`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = await res.json();
    const c = data.current || {};
    const precip = Number(c.precipitation || 0);
    const wind = Number(c.wind_speed_10m || 0);
    const temp = Number(c.temperature_2m ?? 26);

    let advisory = 'Clear';
    let disruptionRisk = 'low';
    if (precip >= 5 || wind >= 40) {
      advisory = precip >= 5 ? 'Heavy Rain Advisory' : 'High Wind Advisory';
      disruptionRisk = 'high';
    } else if (precip > 0 || wind >= 25) {
      advisory = precip > 0 ? 'Light Rain' : 'Breezy Conditions';
      disruptionRisk = 'moderate';
    }

    const result = {
      source: 'OPEN_METEO_LIVE',
      city,
      temperatureC: temp,
      precipitationMm: precip,
      windSpeedKmh: wind,
      advisory,
      disruptionRisk,
    };
    weatherCache.set(key, { fetchedAt: Date.now(), data: result });
    return { ...result, cached: false };
  } catch (err) {
    return {
      source: 'FALLBACK',
      city,
      advisory: 'Weather unavailable',
      disruptionRisk: 'unknown',
      error: err.message,
    };
  }
}

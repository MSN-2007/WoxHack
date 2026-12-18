import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db, { initDatabase, CITIES } from './db.js';
import { matchShipmentToVehicles, haversineKm } from './matching.js';
import { buildJourneyIntelligence, simulateDisruption } from './journeyEngine.js';
import { askCargoPilot } from './cargopilot.js';
import { getRoadRoute, geocodeAddress, getCorridorWeather } from './externalApis.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initDatabase();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// File uploads for package photos & delivery proofs
const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `pkg-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

const STEP_MAP = {
  registered: 1,
  pickup_verified: 2,
  loaded: 3,
  in_transit: 4,
  checkpoint_verified: 5,
  out_for_delivery: 6,
  delivered: 7,
};

// Role-based access control middleware (checks x-cargoloop-role header when provided)
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const role = (req.headers['x-cargoloop-role'] || '').toString().toLowerCase();
    if (role && !allowedRoles.includes(role)) {
      return res.status(403).json({
        error: `Forbidden: role '${role}' is not authorized for this operation (requires ${allowedRoles.join(' or ')}).`,
      });
    }
    next();
  };
}

// --- Health & Cities ---
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'CargoLoop API', cities: Object.keys(CITIES) });
});

app.get('/api/users', (_req, res) => {
  const users = db.prepare('SELECT * FROM users ORDER BY id').all();
  res.json(users);
});

// --- Upload photo ---
app.post('/api/upload', upload.single('photo'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No image file uploaded' });
  }
  res.json({ url: `/uploads/${req.file.filename}` });
});

// --- Vehicles ---
app.get('/api/vehicles', (_req, res) => {
  const rows = db.prepare(`
    SELECT
      v.id as vehicle_id, v.*,
      t.company_name as transporter_name, t.reliability_score, t.completed_deliveries, t.on_time_rate,
      r.id as route_id, r.origin_city, r.origin_lat, r.origin_lng,
      r.destination_city, r.destination_lat, r.destination_lng,
      r.waypoints_json, r.departure_time, r.arrival_time,
      r.distance_km, r.is_return_journey, r.base_rate_per_kg
    FROM vehicles v
    JOIN transporters t ON v.transporter_id = t.id
    LEFT JOIN vehicle_routes r ON r.vehicle_id = v.id
    ORDER BY v.id ASC
  `).all();
  res.json(rows);
});

app.post('/api/vehicles', requireRole('transporter', 'admin'), (req, res) => {
  const {
    code, plate_number, type, driver_name,
    max_weight_kg, available_weight_kg, max_volume_m3, available_volume_m3,
    cargo_types, origin_city, destination_city, departure_time, arrival_time,
    is_return_journey, base_rate_per_kg
  } = req.body;

  if (!code || !plate_number || !origin_city || !destination_city) {
    return res.status(400).json({ error: 'Missing required vehicle or route fields' });
  }
  const orig = CITIES[origin_city] || CITIES.Bengaluru;
  const dest = CITIES[destination_city] || CITIES.Hyderabad;
  const distKm = Math.max(80, Math.round(haversineKm(orig.lat, orig.lng, dest.lat, dest.lng) * 1.18));

  try {
    const vRes = db.prepare(`
      INSERT INTO vehicles (
        transporter_id, code, plate_number, type, driver_name,
        max_weight_kg, available_weight_kg, max_volume_m3, available_volume_m3,
        cargo_types, current_city, current_lat, current_lng, status, is_return_trip
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)
    `).run(
      1,
      code.trim().toUpperCase(),
      plate_number.trim().toUpperCase(),
      type || '20ft Closed Container',
      driver_name || 'Assigned Driver',
      Number(max_weight_kg) || 6000,
      Number(available_weight_kg ?? max_weight_kg) || 6000,
      Number(max_volume_m3) || 24,
      Number(available_volume_m3 ?? max_volume_m3) || 24,
      cargo_types || 'general,electronics,returns,packaging',
      origin_city,
      orig.lat,
      orig.lng,
      is_return_journey ? 1 : 0
    );

    const vehicleId = vRes.lastInsertRowid;
    db.prepare(`
      INSERT INTO vehicle_routes (
        vehicle_id, origin_city, origin_lat, origin_lng,
        destination_city, destination_lat, destination_lng,
        waypoints_json, departure_time, arrival_time, distance_km, is_return_journey, base_rate_per_kg
      ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?)
    `).run(
      vehicleId,
      origin_city, orig.lat, orig.lng,
      destination_city, dest.lat, dest.lng,
      departure_time || '2026-12-17T18:00:00',
      arrival_time || '2026-12-18T06:00:00',
      distKm,
      is_return_journey ? 1 : 0,
      Number(base_rate_per_kg) || 6.5
    );

    res.status(201).json({ id: vehicleId, message: 'Vehicle & route registered' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- Shipments ---
app.get('/api/shipments', (_req, res) => {
  const rows = db.prepare(`
    SELECT s.*, b.name as business_name, v.code as vehicle_code,
      (SELECT COUNT(*) FROM packages p WHERE p.shipment_id = s.id) as package_count
    FROM shipments s
    JOIN businesses b ON s.business_id = b.id
    LEFT JOIN vehicles v ON s.assigned_vehicle_id = v.id
    ORDER BY s.id DESC
  `).all();
  res.json(rows);
});

app.post('/api/shipments', requireRole('company', 'business', 'admin'), (req, res) => {
  const {
    title, cargo_type, is_reverse_logistics, reverse_category,
    pickup_city, destination_city, total_weight_kg, total_volume_m3,
    deadline, package_name, package_description, dimensions_cm,
    sender_name, receiver_name, photo_url
  } = req.body;

  if (!title || !pickup_city || !destination_city || !total_weight_kg) {
    return res.status(400).json({ error: 'Missing required shipment fields' });
  }

  const orig = CITIES[pickup_city] || CITIES.Bengaluru;
  const dest = CITIES[destination_city] || CITIES.Hyderabad;
  const count = db.prepare('SELECT COUNT(*) as c FROM shipments').get().c + 1;
  const trackingCode = `CL-SHP-2026-${String(count).padStart(3, '0')}`;

  const sRes = db.prepare(`
    INSERT INTO shipments (
      tracking_code, business_id, title, cargo_type, is_reverse_logistics, reverse_category,
      pickup_city, pickup_lat, pickup_lng, destination_city, destination_lat, destination_lng,
      total_weight_kg, total_volume_m3, deadline, status
    ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `).run(
    trackingCode,
    title,
    cargo_type || 'general',
    is_reverse_logistics ? 1 : 0,
    reverse_category || null,
    pickup_city, orig.lat, orig.lng,
    destination_city, dest.lat, dest.lng,
    Number(total_weight_kg),
    Number(total_volume_m3) || Math.max(1, Number((Number(total_weight_kg) / 220).toFixed(1))),
    deadline || '2026-12-19T18:00:00'
  );

  const shipmentId = sRes.lastInsertRowid;

  // Automatically create an individual package with unique QR identity
  const pkgCount = db.prepare('SELECT COUNT(*) as c FROM packages').get().c + 100;
  const pkgCode = `EM-PKG-${String(pkgCount).padStart(4, '0')}`;
  const otp = String(Math.floor(100000 + Math.random() * 900000));

  const pRes = db.prepare(`
    INSERT INTO packages (
      package_code, shipment_id, product_name, description, weight_kg, dimensions_cm, photo_url,
      sender_name, sender_phone, receiver_name, receiver_phone, destination_city,
      status, last_verified_location, last_verified_lat, last_verified_lng, last_handler_name, delivery_otp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '+91-98450-11223', ?, '+91-98491-55667', ?, 'registered', ?, ?, ?, ?, ?)
  `).run(
    pkgCode, shipmentId,
    package_name || title,
    package_description || `Individual tracked unit for ${title}`,
    Number(total_weight_kg),
    dimensions_cm || '60x45x40',
    photo_url || null,
    sender_name || 'Deccan Electronics Hub',
    receiver_name || `${destination_city} Receiving Hub`,
    destination_city,
    `${pickup_city} Dispatch Hub`,
    orig.lat, orig.lng,
    sender_name || 'Ananya Rao',
    otp
  );

  const pkgId = pRes.lastInsertRowid;
  db.prepare(`
    INSERT INTO tracking_events (package_id, event_type, status_step, location, lat, lng, handler_name, notes)
    VALUES (?, 'registered', 1, ?, ?, ?, ?, 'Package registered with unique QR identity')
  `).run(pkgId, `${pickup_city} Dispatch Hub`, orig.lat, orig.lng, sender_name || 'Ananya Rao');

  db.prepare(`
    INSERT INTO delivery_verifications (package_id, otp_code, verified) VALUES (?, ?, 0)
  `).run(pkgId, otp);

  res.status(201).json({ id: shipmentId, tracking_code: trackingCode, package_code: pkgCode });
});

// --- Smart Cargo Matching Engine ---
app.get('/api/match/:shipmentId', (req, res) => {
  const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(req.params.shipmentId);
  if (!shipment) {
    return res.status(404).json({ error: 'Shipment not found' });
  }

  const vehicles = db.prepare(`
    SELECT
      v.id as vehicle_id, v.*,
      t.company_name as transporter_name, t.reliability_score,
      r.id as route_id, r.origin_city, r.origin_lat, r.origin_lng,
      r.destination_city, r.destination_lat, r.destination_lng,
      r.departure_time, r.arrival_time, r.distance_km, r.is_return_journey, r.base_rate_per_kg
    FROM vehicles v
    JOIN transporters t ON v.transporter_id = t.id
    JOIN vehicle_routes r ON r.vehicle_id = v.id
  `).all();

  const { matches, rejected } = matchShipmentToVehicles(shipment, vehicles);
  res.json({ shipment, matches, rejected });
});

// --- Book Vehicle (Prevents Overbooking & Updates Capacity) ---
app.post('/api/bookings', (req, res) => {
  const { shipmentId, vehicleId, routeId, matchScore, agreedCostInr, detourKm, savingsInr, co2SavedKg } = req.body;
  const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId);
  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(vehicleId);

  if (!shipment || !vehicle) {
    return res.status(404).json({ error: 'Shipment or vehicle not found' });
  }
  if (shipment.status !== 'pending') {
    return res.status(400).json({ error: 'Shipment is already booked or in transit' });
  }
  if (
    vehicle.available_weight_kg < shipment.total_weight_kg ||
    vehicle.available_volume_m3 < shipment.total_volume_m3
  ) {
    return res.status(409).json({ error: 'Overbooking prevented: insufficient remaining vehicle capacity' });
  }

  const newWeight = Math.max(0, Number((vehicle.available_weight_kg - shipment.total_weight_kg).toFixed(1)));
  const newVolume = Math.max(0, Number((vehicle.available_volume_m3 - shipment.total_volume_m3).toFixed(1)));

  db.prepare('UPDATE vehicles SET available_weight_kg = ?, available_volume_m3 = ? WHERE id = ?')
    .run(newWeight, newVolume, vehicle.id);

  db.prepare('UPDATE shipments SET status = ?, assigned_vehicle_id = ?, estimated_cost_inr = ? WHERE id = ?')
    .run('booked', vehicle.id, Number(agreedCostInr) || 0, shipment.id);

  db.prepare('UPDATE packages SET assigned_vehicle_id = ? WHERE shipment_id = ?')
    .run(vehicle.id, shipment.id);

  const bRes = db.prepare(`
    INSERT INTO bookings (shipment_id, vehicle_id, route_id, match_score, agreed_cost_inr, detour_km, savings_inr, co2_saved_kg, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed')
  `).run(
    shipment.id, vehicle.id, routeId || 1,
    Number(matchScore) || 90,
    Number(agreedCostInr) || 5000,
    Number(detourKm) || 10,
    Number(savingsInr) || 2500,
    Number(co2SavedKg) || 95
  );

  res.status(201).json({
    bookingId: bRes.lastInsertRowid,
    remainingWeightKg: newWeight,
    remainingVolumeM3: newVolume,
    message: `Booked onto ${vehicle.code}. Capacity updated.`,
  });
});

// --- Packages & Individual QR Tracking ---
app.get('/api/packages', (_req, res) => {
  const rows = db.prepare(`
    SELECT p.*, s.tracking_code as shipment_code, s.title as shipment_title,
      v.code as assigned_vehicle_code, v.current_city as vehicle_current_city,
      v.current_lat as vehicle_lat, v.current_lng as vehicle_lng,
      r.origin_city as vehicle_origin, r.destination_city as vehicle_destination
    FROM packages p
    JOIN shipments s ON p.shipment_id = s.id
    LEFT JOIN vehicles v ON p.assigned_vehicle_id = v.id
    LEFT JOIN vehicle_routes r ON r.vehicle_id = v.id
    ORDER BY p.id ASC
  `).all();
  res.json(rows);
});

app.get('/api/packages/:code', (req, res) => {
  const pkg = db.prepare(`
    SELECT p.*, s.tracking_code as shipment_code, s.title as shipment_title, s.is_reverse_logistics,
      v.code as assigned_vehicle_code, v.plate_number, v.driver_name,
      v.current_city as vehicle_current_city, v.current_lat as vehicle_lat, v.current_lng as vehicle_lng,
      r.origin_city as vehicle_origin, r.destination_city as vehicle_destination
    FROM packages p
    JOIN shipments s ON p.shipment_id = s.id
    LEFT JOIN vehicles v ON p.assigned_vehicle_id = v.id
    LEFT JOIN vehicle_routes r ON r.vehicle_id = v.id
    WHERE UPPER(p.package_code) = UPPER(?)
  `).get(req.params.code);

  if (!pkg) {
    return res.status(404).json({ error: `Package ${req.params.code} not found` });
  }

  const events = db.prepare(`
    SELECT te.*, v.code as vehicle_code
    FROM tracking_events te
    LEFT JOIN vehicles v ON te.vehicle_id = v.id
    WHERE te.package_id = ?
    ORDER BY te.id ASC
  `).all(pkg.id);

  const incidents = db.prepare(`
    SELECT si.*, v1.code as expected_vehicle_code, v2.code as scanned_vehicle_code
    FROM security_incidents si
    LEFT JOIN vehicles v1 ON si.expected_vehicle_id = v1.id
    LEFT JOIN vehicles v2 ON si.scanned_vehicle_id = v2.id
    WHERE si.package_id = ?
    ORDER BY si.id DESC
  `).all(pkg.id);

  const verification = db.prepare(
    'SELECT verified, verified_by, proof_photo_url, condition_notes, damage_reported, verified_at FROM delivery_verifications WHERE package_id = ?'
  ).get(pkg.id);

  // Compute distance gap between vehicle's simulated location and package's last verified scan
  let locationGapKm = 0;
  if (pkg.vehicle_lat && pkg.vehicle_lng) {
    locationGapKm = Math.round(
      haversineKm(pkg.last_verified_lat, pkg.last_verified_lng, pkg.vehicle_lat, pkg.vehicle_lng)
    );
  }

  res.json({
    package: pkg,
    events,
    incidents,
    verification,
    locationGapKm,
  });
});

// --- Scan Package + Wrong-Vehicle / Misrouting Detection ---
app.post('/api/packages/:code/scan', (req, res) => {
  const { action, vehicleCode, location, handlerName, notes, photoUrl } = req.body;
  const pkg = db.prepare(`
    SELECT p.*, v.code as assigned_vehicle_code, r.origin_city as expected_origin, r.destination_city as expected_dest
    FROM packages p
    LEFT JOIN vehicles v ON p.assigned_vehicle_id = v.id
    LEFT JOIN vehicle_routes r ON r.vehicle_id = v.id
    WHERE UPPER(p.package_code) = UPPER(?)
  `).get(req.params.code);

  if (!pkg) {
    return res.status(404).json({ error: `Package ${req.params.code} not found` });
  }

  let scannedVehicle = null;
  if (vehicleCode) {
    scannedVehicle = db.prepare(`
      SELECT v.*, r.origin_city, r.destination_city
      FROM vehicles v
      LEFT JOIN vehicle_routes r ON r.vehicle_id = v.id
      WHERE UPPER(v.code) = UPPER(?)
    `).get(vehicleCode);
  }

  // WRONG VEHICLE / MISROUTING DETECTION during loading!
  if (
    action === 'loaded' &&
    pkg.assigned_vehicle_id &&
    scannedVehicle &&
    scannedVehicle.id !== pkg.assigned_vehicle_id
  ) {
    const incidentDesc = `MISROUTING BLOCKED: Package ${pkg.package_code} (assigned to ${pkg.assigned_vehicle_code}, ${pkg.expected_origin} → ${pkg.expected_dest}) was scanned for loading onto ${scannedVehicle.code} (${scannedVehicle.origin_city} → ${scannedVehicle.destination_city}).`;
    const recommendedAction = `REJECT loading onto ${scannedVehicle.code}. Transfer ${pkg.package_code} to Bay ${pkg.assigned_vehicle_code} (${pkg.expected_origin} → ${pkg.expected_dest}) and re-scan to confirm.`;

    const incRes = db.prepare(`
      INSERT INTO security_incidents (
        package_id, incident_type, severity, expected_vehicle_id, scanned_vehicle_id,
        intended_destination, location, description, recommended_action, status
      ) VALUES (?, 'WRONG_VEHICLE_LOAD', 'critical', ?, ?, ?, ?, ?, ?, 'open')
    `).run(
      pkg.id,
      pkg.assigned_vehicle_id,
      scannedVehicle.id,
      pkg.destination_city,
      location || pkg.last_verified_location,
      incidentDesc,
      recommendedAction
    );

    return res.status(409).json({
      alert: true,
      incidentId: incRes.lastInsertRowid,
      error: 'WRONG VEHICLE DETECTED — LOADING REJECTED',
      packageCode: pkg.package_code,
      expectedVehicle: {
        code: pkg.assigned_vehicle_code,
        route: `${pkg.expected_origin} → ${pkg.expected_dest}`,
      },
      scannedVehicle: {
        code: scannedVehicle.code,
        route: `${scannedVehicle.origin_city} → ${scannedVehicle.destination_city}`,
      },
      intendedDestination: pkg.destination_city,
      recommendedAction,
    });
  }

  // Valid scan -> persist tracking event & update package state
  const step = STEP_MAP[action] || 3;
  const loc = location || pkg.last_verified_location;
  const cityMatch = Object.keys(CITIES).find((c) => loc.toLowerCase().includes(c.toLowerCase()));
  const coords = cityMatch ? CITIES[cityMatch] : { lat: pkg.last_verified_lat, lng: pkg.last_verified_lng };

  db.prepare(`
    UPDATE packages
    SET status = ?, last_verified_location = ?, last_verified_lat = ?, last_verified_lng = ?,
        last_scan_at = datetime('now'), last_handler_name = ?, is_missing = 0
    WHERE id = ?
  `).run(action, loc, coords.lat, coords.lng, handlerName || 'Field Handler', pkg.id);

  db.prepare(`
    INSERT INTO tracking_events (package_id, event_type, status_step, location, lat, lng, handler_name, vehicle_id, notes, photo_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    pkg.id,
    action,
    step,
    loc,
    coords.lat,
    coords.lng,
    handlerName || 'Field Handler',
    scannedVehicle ? scannedVehicle.id : pkg.assigned_vehicle_id,
    notes || `Verified ${action.replaceAll('_', ' ')} scan`,
    photoUrl || null
  );

  res.json({
    alert: false,
    message: `Package ${pkg.package_code} verified: ${action.replaceAll('_', ' ')}`,
    status: action,
    location: loc,
  });
});

// --- Delivery OTP Verification + Damage Reporting (Single-use + Rate Limited) ---
const otpFailedAttempts = new Map();

app.post('/api/packages/:code/verify-delivery', (req, res) => {
  const { otp, verifiedBy, conditionNotes, damageReported, proofPhotoUrl } = req.body;
  const codeKey = String(req.params.code || '').toUpperCase();
  const attempts = otpFailedAttempts.get(codeKey) || 0;
  if (attempts >= 5) {
    return res.status(429).json({ error: 'Too many failed OTP attempts. Please contact dispatch.' });
  }

  const pkg = db.prepare('SELECT * FROM packages WHERE UPPER(package_code) = UPPER(?)').get(req.params.code);
  if (!pkg) {
    return res.status(404).json({ error: 'Package not found' });
  }
  if (pkg.status === 'delivered') {
    return res.status(409).json({ error: 'OTP already used: package is already verified and delivered.' });
  }
  if (String(otp).trim() !== String(pkg.delivery_otp)) {
    otpFailedAttempts.set(codeKey, attempts + 1);
    return res.status(400).json({ error: 'Invalid delivery OTP. Verification rejected.' });
  }
  otpFailedAttempts.delete(codeKey);

  db.prepare(`
    UPDATE delivery_verifications
    SET verified = 1, verified_by = ?, proof_photo_url = ?, condition_notes = ?, damage_reported = ?, verified_at = datetime('now')
    WHERE package_id = ?
  `).run(verifiedBy || pkg.receiver_name, proofPhotoUrl || null, conditionNotes || 'Delivered in good condition', damageReported ? 1 : 0, pkg.id);

  db.prepare(`
    UPDATE packages
    SET status = 'delivered', is_damaged = ?, last_verified_location = ?, last_scan_at = datetime('now'), last_handler_name = ?
    WHERE id = ?
  `).run(damageReported ? 1 : 0, `${pkg.destination_city} Receiver`, verifiedBy || pkg.receiver_name, pkg.id);

  db.prepare(`
    INSERT INTO tracking_events (package_id, event_type, status_step, location, lat, lng, handler_name, vehicle_id, notes, photo_url)
    VALUES (?, 'delivered', 7, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    pkg.id,
    `${pkg.destination_city} Receiver`,
    CITIES[pkg.destination_city]?.lat || pkg.last_verified_lat,
    CITIES[pkg.destination_city]?.lng || pkg.last_verified_lng,
    verifiedBy || pkg.receiver_name,
    pkg.assigned_vehicle_id,
    damageReported ? `Delivered WITH DAMAGE REPORT: ${conditionNotes}` : 'OTP verified delivery completed',
    proofPhotoUrl || null
  );

  res.json({ message: 'Delivery OTP verified and chain-of-custody closed.' });
});

// --- Security Incidents ---
app.get('/api/incidents', (_req, res) => {
  const rows = db.prepare(`
    SELECT si.*, p.package_code, p.product_name,
      v1.code as expected_vehicle_code, v2.code as scanned_vehicle_code
    FROM security_incidents si
    JOIN packages p ON si.package_id = p.id
    LEFT JOIN vehicles v1 ON si.expected_vehicle_id = v1.id
    LEFT JOIN vehicles v2 ON si.scanned_vehicle_id = v2.id
    ORDER BY si.id DESC
  `).all();
  res.json(rows);
});

app.patch('/api/incidents/:id', requireRole('admin', 'transporter'), (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE security_incidents SET status = ? WHERE id = ?').run(status || 'resolved', req.params.id);
  res.json({ message: 'Incident updated' });
});

// --- Cargo Recovery Centre ---
app.get('/api/recovery', (_req, res) => {
  const cases = db.prepare(`
    SELECT rc.*, p.package_code, p.product_name, p.description as package_description,
      p.destination_city, p.weight_kg, p.dimensions_cm, p.status as package_status,
      v1.code as last_vehicle_code, v2.code as matched_vehicle_code
    FROM recovery_cases rc
    JOIN packages p ON rc.package_id = p.id
    LEFT JOIN vehicles v1 ON rc.last_vehicle_id = v1.id
    LEFT JOIN vehicles v2 ON rc.matched_vehicle_id = v2.id
    ORDER BY rc.id DESC
  `).all();
  res.json(cases);
});

app.post('/api/recovery/report', (req, res) => {
  const { packageCode, reportedBy, notes } = req.body;
  const pkg = db.prepare('SELECT * FROM packages WHERE UPPER(package_code) = UPPER(?)').get(packageCode);
  if (!pkg) {
    return res.status(404).json({ error: `Package ${packageCode} not found` });
  }

  db.prepare('UPDATE packages SET is_missing = 1, status = ? WHERE id = ?').run('missing', pkg.id);

  const rRes = db.prepare(`
    INSERT INTO recovery_cases (package_id, reported_by, status, last_verified_location, last_handler, last_vehicle_id, recovery_notes)
    VALUES (?, ?, 'investigating', ?, ?, ?, ?)
  `).run(
    pkg.id,
    reportedBy || 'Operations Manager',
    pkg.last_verified_location,
    pkg.last_handler_name,
    pkg.assigned_vehicle_id,
    notes || 'Reported missing by user'
  );

  db.prepare(`
    INSERT INTO security_incidents (
      package_id, incident_type, severity, expected_vehicle_id, intended_destination, location, description, recommended_action
    ) VALUES (?, 'MISSING_PACKAGE', 'high', ?, ?, ?, ?, ?)
  `).run(
    pkg.id,
    pkg.assigned_vehicle_id,
    pkg.destination_city,
    pkg.last_verified_location,
    `Package ${pkg.package_code} reported missing. Last verified at ${pkg.last_verified_location} by ${pkg.last_handler_name}.`,
    'Initiate hub audit and assign compatible recovery vehicle from Cargo Recovery Centre.'
  );

  res.status(201).json({ id: rRes.lastInsertRowid, message: `Recovery case opened for ${pkg.package_code}` });
});

// Metadata-based Unidentified Package Matching (transparently labelled!)
app.post('/api/recovery/match-unidentified', (req, res) => {
  const { keywords, destinationCity, approxWeightKg } = req.body;
  const missingPkgs = db.prepare(`
    SELECT p.*, v.code as last_vehicle_code
    FROM packages p
    LEFT JOIN vehicles v ON p.assigned_vehicle_id = v.id
    WHERE p.is_missing = 1 OR p.status = 'missing'
  `).all();

  const tokens = (keywords || '')
    .toLowerCase()
    .split(/[\s,.-]+/)
    .filter((t) => t.length > 2);

  const candidates = missingPkgs.map((p) => {
    let score = 0;
    const matchedFields = [];
    const haystack = `${p.package_code} ${p.product_name} ${p.description} ${p.destination_city}`.toLowerCase();

    if (tokens.length > 0) {
      const hits = tokens.filter((t) => haystack.includes(t));
      if (hits.length > 0) {
        score += Math.min(50, (hits.length / tokens.length) * 50);
        matchedFields.push(`Keyword match (${hits.join(', ')})`);
      }
    }
    if (destinationCity && p.destination_city.toLowerCase() === destinationCity.toLowerCase()) {
      score += 30;
      matchedFields.push(`Destination match (${p.destination_city})`);
    }
    if (approxWeightKg) {
      const diff = Math.abs(p.weight_kg - Number(approxWeightKg));
      if (diff <= 5) {
        score += 20;
        matchedFields.push(`Weight within ±5 kg (${p.weight_kg} kg)`);
      } else if (diff <= 15) {
        score += 10;
        matchedFields.push(`Weight within ±15 kg (${p.weight_kg} kg)`);
      }
    }

    return {
      packageCode: p.package_code,
      productName: p.product_name,
      description: p.description,
      destinationCity: p.destination_city,
      weightKg: p.weight_kg,
      lastVerifiedLocation: p.last_verified_location,
      lastHandler: p.last_handler_name,
      confidenceScore: Math.round(score),
      matchedFields,
    };
  });

  candidates.sort((a, b) => b.confidenceScore - a.confidenceScore);
  res.json({
    method: 'Metadata-based similarity matching (keywords, destination, weight)',
    candidates,
  });
});

app.patch('/api/recovery/:id', (req, res) => {
  const { status, matchedVehicleId, recoveryNotes } = req.body;
  const rc = db.prepare('SELECT * FROM recovery_cases WHERE id = ?').get(req.params.id);
  if (!rc) return res.status(404).json({ error: 'Recovery case not found' });

  db.prepare(`
    UPDATE recovery_cases
    SET status = ?, matched_vehicle_id = COALESCE(?, matched_vehicle_id),
        recovery_notes = COALESCE(?, recovery_notes),
        resolved_at = CASE WHEN ? = 'recovered' THEN datetime('now') ELSE resolved_at END
    WHERE id = ?
  `).run(status || rc.status, matchedVehicleId || null, recoveryNotes || null, status || rc.status, rc.id);

  if (status === 'recovered') {
    db.prepare('UPDATE packages SET is_missing = 0, status = ? WHERE id = ?').run('in_transit', rc.package_id);
  }
  res.json({ message: 'Recovery case updated' });
});

// --- Reverse Logistics ---
app.get('/api/reverse-logistics', (_req, res) => {
  const shipments = db.prepare(`
    SELECT s.*, b.name as business_name, v.code as vehicle_code
    FROM shipments s
    JOIN businesses b ON s.business_id = b.id
    LEFT JOIN vehicles v ON s.assigned_vehicle_id = v.id
    WHERE s.is_reverse_logistics = 1
    ORDER BY s.id DESC
  `).all();

  const returningVehicles = db.prepare(`
    SELECT v.*, t.company_name as transporter_name, t.reliability_score,
      r.origin_city, r.destination_city, r.distance_km, r.departure_time, r.arrival_time, r.base_rate_per_kg
    FROM vehicles v
    JOIN transporters t ON v.transporter_id = t.id
    JOIN vehicle_routes r ON r.vehicle_id = v.id
    WHERE r.is_return_journey = 1
  `).all();

  res.json({ shipments, returningVehicles });
});

// --- Interactive Map Data (Clearly labelled simulated GPS) ---
app.get('/api/map-data', (_req, res) => {
  const vehicles = db.prepare(`
    SELECT v.id, v.code, v.type, v.driver_name, v.status, v.is_return_trip,
      v.max_weight_kg, v.available_weight_kg, v.current_city, v.current_lat, v.current_lng,
      r.origin_city, r.origin_lat, r.origin_lng, r.destination_city, r.destination_lat, r.destination_lng
    FROM vehicles v
    LEFT JOIN vehicle_routes r ON r.vehicle_id = v.id
  `).all();

  const shipments = db.prepare(`
    SELECT id, tracking_code, title, is_reverse_logistics, status,
      pickup_city, pickup_lat, pickup_lng, destination_city, destination_lat, destination_lng
    FROM shipments
  `).all();

  const missingPackages = db.prepare(`
    SELECT id, package_code, product_name, destination_city, last_verified_location,
      last_verified_lat, last_verified_lng, last_handler_name
    FROM packages WHERE is_missing = 1 OR status = 'missing'
  `).all();

  const incidents = db.prepare(`
    SELECT si.id, si.incident_type, si.severity, si.location, si.description, p.package_code,
      p.last_verified_lat as lat, p.last_verified_lng as lng
    FROM security_incidents si
    JOIN packages p ON si.package_id = p.id
    WHERE si.status = 'open'
  `).all();

  res.json({
    gpsMode: 'SIMULATED_DEMONSTRATION_COORDINATES',
    notice: 'Vehicle positions use realistic simulated Indian highway coordinates for demonstration (not live GPS hardware).',
    vehicles,
    shipments,
    missingPackages,
    incidents,
  });
});

// --- Dynamic Analytics & Sustainability Dashboard ---
app.get('/api/overview', (_req, res) => {
  const totalShipments = db.prepare('SELECT COUNT(*) as c FROM shipments').get().c;
  const availableVehicles = db.prepare('SELECT COUNT(*) as c FROM vehicles WHERE available_weight_kg > 0').get().c;
  const vehStats = db.prepare('SELECT SUM(max_weight_kg) as maxW, SUM(available_weight_kg) as availW FROM vehicles').get();
  const avgUtilization = vehStats.maxW > 0
    ? Math.round(((vehStats.maxW - vehStats.availW) / vehStats.maxW) * 1000) / 10
    : 0;

  const bookingAgg = db.prepare(`
    SELECT COUNT(*) as count, COALESCE(SUM(savings_inr), 0) as savings, COALESCE(SUM(co2_saved_kg), 0) as co2
    FROM bookings
  `).get();

  const deliveredPackages = db.prepare("SELECT COUNT(*) as c FROM packages WHERE status = 'delivered'").get().c;
  const totalPackages = db.prepare('SELECT COUNT(*) as c FROM packages').get().c;
  const missingPackages = db.prepare('SELECT COUNT(*) as c FROM packages WHERE is_missing = 1').get().c;
  const misroutingPrevented = db.prepare("SELECT COUNT(*) as c FROM security_incidents WHERE incident_type = 'WRONG_VEHICLE_LOAD'").get().c;
  const recoveredPackages = db.prepare("SELECT COUNT(*) as c FROM recovery_cases WHERE status = 'recovered'").get().c;
  const openIncidents = db.prepare("SELECT COUNT(*) as c FROM security_incidents WHERE status = 'open'").get().c;

  // Derived fuel savings: 2.68 kg CO2 per liter of diesel
  const fuelSavedLiters = Math.round((bookingAgg.co2 / 2.68) * 10) / 10;

  // Corridor breakdown for charts
  const corridorBreakdown = db.prepare(`
    SELECT r.origin_city || ' → ' || r.destination_city as corridor,
      ROUND(((v.max_weight_kg - v.available_weight_kg) * 100.0) / v.max_weight_kg, 1) as utilizationPct,
      v.available_weight_kg as availableKg
    FROM vehicles v
    JOIN vehicle_routes r ON r.vehicle_id = v.id
  `).all();

  res.json({
    metrics: {
      totalShipments,
      availableVehicles,
      avgCargoUtilizationPct: avgUtilization,
      emptyJourneysAvoided: bookingAgg.count,
      estimatedSavingsInr: Math.round(bookingAgg.savings),
      estimatedFuelSavedLiters: fuelSavedLiters,
      estimatedCo2SavedKg: Math.round(bookingAgg.co2 * 10) / 10,
      totalPackages,
      deliveredPackages,
      missingPackages,
      misroutingPrevented,
      recoveredPackages,
      openIncidents,
    },
    corridorBreakdown,
    assumptions: {
      co2PerKmConsolidatedKg: 0.26,
      dieselEmissionFactorKgPerLiter: 2.68,
      standaloneFreightRateInrPerKg: 10.5,
      note: 'All metrics are dynamically computed from live SQLite records in CargoLoop.',
    },
  });
});

// --- Journey Intelligence Engine & Logistics Digital Twin ---
app.get('/api/journey-intelligence/:vehicleId', (req, res) => {
  const vehicle = db.prepare(`
    SELECT v.id as vehicle_id, v.*, r.origin_city, r.origin_lat, r.origin_lng,
      r.destination_city, r.destination_lat, r.destination_lng,
      r.departure_time, r.arrival_time, r.distance_km, r.is_return_journey, r.base_rate_per_kg
    FROM vehicles v
    JOIN vehicle_routes r ON r.vehicle_id = v.id
    WHERE v.id = ?
  `).get(req.params.vehicleId);

  if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });

  const pendingShipments = db.prepare(`
    SELECT s.*, b.name as business_name
    FROM shipments s
    JOIN businesses b ON s.business_id = b.id
    WHERE s.status = 'pending'
    ORDER BY s.id ASC
  `).all();

  res.json(buildJourneyIntelligence(vehicle, pendingShipments));
});

app.post('/api/journey-intelligence/simulate-disruption', (req, res) => {
  const { vehicleId, scenario } = req.body;
  const targetVehicle = db.prepare(`
    SELECT v.id as vehicle_id, v.*, r.origin_city, r.destination_city
    FROM vehicles v
    LEFT JOIN vehicle_routes r ON r.vehicle_id = v.id
    WHERE v.id = ?
  `).get(vehicleId);

  if (!targetVehicle) return res.status(404).json({ error: 'Vehicle not found' });

  const affectedShipments = db.prepare(`
    SELECT s.*, b.name as business_name
    FROM shipments s
    JOIN businesses b ON s.business_id = b.id
    WHERE s.assigned_vehicle_id = ?
  `).all(targetVehicle.id);

  const otherVehicles = db.prepare(`
    SELECT v.id as vehicle_id, v.*, r.origin_city, r.destination_city
    FROM vehicles v
    LEFT JOIN vehicle_routes r ON r.vehicle_id = v.id
    WHERE v.id != ? AND v.available_weight_kg > 0
  `).all(targetVehicle.id);

  res.json(simulateDisruption(scenario || 'VEHICLE_BREAKDOWN', targetVehicle, affectedShipments, otherVehicles));
});

// QR-Verified Emergency Package Transfer (preserves full custody history)
app.post('/api/recovery/emergency-transfer', (req, res) => {
  const { packageCode, targetVehicleCode, handlerName, qrVerified } = req.body;
  if (!qrVerified) {
    return res.status(400).json({ error: 'Individual package QR verification is required before confirming emergency transfer.' });
  }
  const pkg = db.prepare('SELECT * FROM packages WHERE UPPER(package_code) = UPPER(?)').get(packageCode);
  const veh = db.prepare('SELECT * FROM vehicles WHERE UPPER(code) = UPPER(?)').get(targetVehicleCode);
  if (!pkg || !veh) {
    return res.status(404).json({ error: 'Package or target backup vehicle not found' });
  }

  db.prepare('UPDATE packages SET assigned_vehicle_id = ?, status = ?, last_scan_at = datetime(\'now\'), last_handler_name = ? WHERE id = ?')
    .run(veh.id, 'in_transit', handlerName || 'Emergency Transfer Officer', pkg.id);

  db.prepare(`
    INSERT INTO tracking_events (package_id, event_type, status_step, location, lat, lng, handler_name, vehicle_id, notes)
    VALUES (?, 'emergency_transfer', 4, ?, ?, ?, ?, ?, ?)
  `).run(
    pkg.id,
    pkg.last_verified_location,
    pkg.last_verified_lat,
    pkg.last_verified_lng,
    handlerName || 'Emergency Transfer Officer',
    veh.id,
    `QR-verified emergency transfer completed onto backup vehicle ${veh.code}`
  );

  res.json({ message: `Package ${pkg.package_code} QR-verified and transferred to ${veh.code}. Custody history preserved.` });
});

// --- CargoPilot AI Assistant (Gemini API + Live SQLite Grounding) ---
app.post('/api/chat', async (req, res) => {
  const { message, role, history } = req.body || {};
  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Message is required' });
  }
  if (message.length > 1200) {
    return res.status(400).json({ error: 'Message exceeds maximum length (1200 characters)' });
  }
  try {
    const result = await askCargoPilot({
      message: message.trim(),
      role: role || 'business',
      history: Array.isArray(history) ? history : [],
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'CargoPilot encountered an error generating a response.' });
  }
});

// --- Live External APIs: OSRM Routing, Nominatim Geocoding, Open-Meteo Weather ---
app.get('/api/route', async (req, res) => {
  const { fromLat, fromLng, toLat, toLng } = req.query;
  if (!fromLat || !fromLng || !toLat || !toLng) {
    return res.status(400).json({ error: 'fromLat, fromLng, toLat, and toLng are required' });
  }
  const route = await getRoadRoute(Number(fromLat), Number(fromLng), Number(toLat), Number(toLng));
  res.json(route);
});

app.get('/api/geocode', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Query parameter q is required' });
  const data = await geocodeAddress(q);
  res.json(data);
});

app.get('/api/weather', async (req, res) => {
  const { lat, lng, city } = req.query;
  const targetLat = Number(lat) || CITIES[String(city)]?.lat || CITIES.Bengaluru.lat;
  const targetLng = Number(lng) || CITIES[String(city)]?.lng || CITIES.Bengaluru.lng;
  const data = await getCorridorWeather(targetLat, targetLng, String(city || 'Bengaluru'));
  res.json(data);
});

// Serve built frontend in production (single-service deploy on Render / Railway)
const frontendDist = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`CargoLoop API running on http://localhost:${PORT}`);
});

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'cargoloop.db');
const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');

export const CITIES = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Kurnool: { lat: 15.8281, lng: 78.0373 },
  Anantapur: { lat: 14.6819, lng: 77.6006 },
  Vellore: { lat: 12.9165, lng: 79.1325 },
  Solapur: { lat: 17.6599, lng: 75.9064 },
  Lonavala: { lat: 18.7546, lng: 73.4062 },
};

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('business', 'transporter', 'admin')),
      company_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS businesses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      name TEXT NOT NULL,
      gst_number TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transporters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      company_name TEXT NOT NULL,
      fleet_size INTEGER NOT NULL DEFAULT 1,
      reliability_score REAL NOT NULL DEFAULT 95.0,
      completed_deliveries INTEGER NOT NULL DEFAULT 0,
      on_time_rate REAL NOT NULL DEFAULT 94.0
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transporter_id INTEGER NOT NULL REFERENCES transporters(id),
      code TEXT UNIQUE NOT NULL,
      plate_number TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL,
      driver_name TEXT NOT NULL,
      max_weight_kg REAL NOT NULL,
      available_weight_kg REAL NOT NULL,
      max_volume_m3 REAL NOT NULL,
      available_volume_m3 REAL NOT NULL,
      cargo_types TEXT NOT NULL,
      current_city TEXT NOT NULL,
      current_lat REAL NOT NULL,
      current_lng REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'available',
      is_return_trip INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS vehicle_routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
      origin_city TEXT NOT NULL,
      origin_lat REAL NOT NULL,
      origin_lng REAL NOT NULL,
      destination_city TEXT NOT NULL,
      destination_lat REAL NOT NULL,
      destination_lng REAL NOT NULL,
      waypoints_json TEXT NOT NULL DEFAULT '[]',
      departure_time TEXT NOT NULL,
      arrival_time TEXT NOT NULL,
      distance_km REAL NOT NULL,
      is_return_journey INTEGER NOT NULL DEFAULT 0,
      base_rate_per_kg REAL NOT NULL DEFAULT 8.5
    );

    CREATE TABLE IF NOT EXISTS shipments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tracking_code TEXT UNIQUE NOT NULL,
      business_id INTEGER NOT NULL REFERENCES businesses(id),
      title TEXT NOT NULL,
      cargo_type TEXT NOT NULL,
      is_reverse_logistics INTEGER NOT NULL DEFAULT 0,
      reverse_category TEXT,
      pickup_city TEXT NOT NULL,
      pickup_lat REAL NOT NULL,
      pickup_lng REAL NOT NULL,
      destination_city TEXT NOT NULL,
      destination_lat REAL NOT NULL,
      destination_lng REAL NOT NULL,
      total_weight_kg REAL NOT NULL,
      total_volume_m3 REAL NOT NULL,
      deadline TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      assigned_vehicle_id INTEGER REFERENCES vehicles(id),
      estimated_cost_inr REAL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      package_code TEXT UNIQUE NOT NULL,
      shipment_id INTEGER NOT NULL REFERENCES shipments(id),
      product_name TEXT NOT NULL,
      description TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      dimensions_cm TEXT NOT NULL,
      photo_url TEXT,
      sender_name TEXT NOT NULL,
      sender_phone TEXT NOT NULL,
      receiver_name TEXT NOT NULL,
      receiver_phone TEXT NOT NULL,
      assigned_vehicle_id INTEGER REFERENCES vehicles(id),
      destination_city TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'registered',
      last_verified_location TEXT NOT NULL,
      last_verified_lat REAL NOT NULL,
      last_verified_lng REAL NOT NULL,
      last_scan_at TEXT DEFAULT (datetime('now')),
      last_handler_name TEXT NOT NULL,
      delivery_otp TEXT NOT NULL,
      is_missing INTEGER NOT NULL DEFAULT 0,
      is_damaged INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shipment_id INTEGER NOT NULL REFERENCES shipments(id),
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
      route_id INTEGER NOT NULL REFERENCES vehicle_routes(id),
      match_score REAL NOT NULL,
      agreed_cost_inr REAL NOT NULL,
      detour_km REAL NOT NULL,
      savings_inr REAL NOT NULL,
      co2_saved_kg REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tracking_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      package_id INTEGER NOT NULL REFERENCES packages(id),
      event_type TEXT NOT NULL,
      status_step INTEGER NOT NULL,
      location TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      handler_name TEXT NOT NULL,
      vehicle_id INTEGER REFERENCES vehicles(id),
      notes TEXT,
      photo_url TEXT,
      timestamp TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS security_incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      package_id INTEGER NOT NULL REFERENCES packages(id),
      incident_type TEXT NOT NULL,
      severity TEXT NOT NULL,
      expected_vehicle_id INTEGER REFERENCES vehicles(id),
      scanned_vehicle_id INTEGER REFERENCES vehicles(id),
      intended_destination TEXT NOT NULL,
      location TEXT NOT NULL,
      description TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recovery_cases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      package_id INTEGER NOT NULL REFERENCES packages(id),
      reported_by TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'investigating',
      last_verified_location TEXT NOT NULL,
      last_handler TEXT NOT NULL,
      last_vehicle_id INTEGER REFERENCES vehicles(id),
      unidentified_description TEXT,
      unidentified_photo_url TEXT,
      matched_vehicle_id INTEGER REFERENCES vehicles(id),
      recovery_notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS delivery_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      package_id INTEGER NOT NULL REFERENCES packages(id),
      otp_code TEXT NOT NULL,
      verified INTEGER NOT NULL DEFAULT 0,
      verified_by TEXT,
      proof_photo_url TEXT,
      condition_notes TEXT,
      damage_reported INTEGER NOT NULL DEFAULT 0,
      verified_at TEXT
    );
  `);

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount === 0) {
    seedDatabase();
  }
}

function seedDatabase() {
  // 1. Users
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, role, company_name, phone) VALUES (?, ?, ?, ?, ?)'
  );
  const uBiz1 = insertUser.run('Ananya Rao', 'ananya@deccanelectronics.in', 'business', 'Deccan Electronics Pvt Ltd', '+91-98450-11223').lastInsertRowid;
  const uBiz2 = insertUser.run('Rohan Kulkarni', 'rohan@sahyadripharma.in', 'business', 'Sahyadri Pharma & Retail', '+91-98220-44556').lastInsertRowid;
  const uTrans1 = insertUser.run('Vikram Reddy', 'vikram@southcorridor.in', 'transporter', 'SouthCorridor Freight', '+91-98490-77889').lastInsertRowid;
  const uTrans2 = insertUser.run('Karthik Nair', 'karthik@westernghatslogistics.in', 'transporter', 'WesternGhats Logistics', '+91-97410-33445').lastInsertRowid;
  const uAdmin = insertUser.run('Meera Deshmukh', 'admin@cargoloop.in', 'admin', 'CargoLoop Operations', '+91-80-4090-1000').lastInsertRowid;

  // 2. Businesses
  const insertBiz = db.prepare(
    'INSERT INTO businesses (user_id, name, gst_number, city, address) VALUES (?, ?, ?, ?, ?)'
  );
  const biz1 = insertBiz.run(uBiz1, 'Deccan Electronics Pvt Ltd', '29AABCD1234F1Z5', 'Bengaluru', 'Electronic City Phase 1, Bengaluru').lastInsertRowid;
  const biz2 = insertBiz.run(uBiz2, 'Sahyadri Pharma & Retail', '27AABCS5678K1Z2', 'Pune', 'Hinjewadi Logistics Park, Pune').lastInsertRowid;

  // 3. Transporters
  const insertTrans = db.prepare(
    'INSERT INTO transporters (user_id, company_name, fleet_size, reliability_score, completed_deliveries, on_time_rate) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const trans1 = insertTrans.run(uTrans1, 'SouthCorridor Freight', 14, 96.4, 342, 95.8).lastInsertRowid;
  const trans2 = insertTrans.run(uTrans2, 'WesternGhats Logistics', 9, 92.1, 198, 91.5).lastInsertRowid;

  // 4. Vehicles (including Truck 102 and Truck 108 for the exact demo!)
  const insertVeh = db.prepare(`
    INSERT INTO vehicles (
      transporter_id, code, plate_number, type, driver_name,
      max_weight_kg, available_weight_kg, max_volume_m3, available_volume_m3,
      cargo_types, current_city, current_lat, current_lng, status, is_return_trip
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const v102 = insertVeh.run(
    trans1, 'TRK-102', 'KA-01-AG-1020', '20ft Closed Container', 'Suresh Gowda',
    8000, 4200, 32, 18.5, 'electronics,general,returns,packaging',
    'Bengaluru', CITIES.Bengaluru.lat, CITIES.Bengaluru.lng, 'loading', 1
  ).lastInsertRowid;

  const v108 = insertVeh.run(
    trans1, 'TRK-108', 'TN-09-CL-1088', '24ft Heavy Truck', 'Murugan S.',
    10000, 6500, 40, 26.0, 'general,industrial,recyclables,packaging',
    'Bengaluru', 12.9611, 77.6387, 'loading', 0
  ).lastInsertRowid;

  const v205 = insertVeh.run(
    trans2, 'TRK-205', 'MH-12-PQ-2055', '17ft Refrigerated Van', 'Deepak Pawar',
    5000, 3100, 22, 14.0, 'pharma,electronics,general,returns',
    'Pune', CITIES.Pune.lat, CITIES.Pune.lng, 'available', 1
  ).lastInsertRowid;

  const v309 = insertVeh.run(
    trans2, 'TRK-309', 'TS-07-UB-3091', '32ft Multi-Axle', 'Ramesh Yadav',
    15000, 9800, 58, 38.0, 'general,recyclables,packaging,returns,electronics',
    'Hyderabad', 16.51, 78.22, 'in_transit', 1
  ).lastInsertRowid;

  const v412 = insertVeh.run(
    trans1, 'TRK-412', 'MH-04-DK-4122', '14ft Eicher', 'Imran Shaikh',
    4500, 3600, 18, 15.0, 'general,returns,packaging,electronics',
    'Mumbai', CITIES.Mumbai.lat, CITIES.Mumbai.lng, 'available', 1
  ).lastInsertRowid;

  // 5. Vehicle Routes
  const insertRoute = db.prepare(`
    INSERT INTO vehicle_routes (
      vehicle_id, origin_city, origin_lat, origin_lng,
      destination_city, destination_lat, destination_lng,
      waypoints_json, departure_time, arrival_time, distance_km, is_return_journey, base_rate_per_kg
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const r102 = insertRoute.run(
    v102, 'Bengaluru', CITIES.Bengaluru.lat, CITIES.Bengaluru.lng,
    'Hyderabad', CITIES.Hyderabad.lat, CITIES.Hyderabad.lng,
    JSON.stringify(['Anantapur', 'Kurnool']),
    '2026-12-17T14:00:00', '2026-12-18T02:00:00', 570, 1, 6.5
  ).lastInsertRowid;

  const r108 = insertRoute.run(
    v108, 'Bengaluru', CITIES.Bengaluru.lat, CITIES.Bengaluru.lng,
    'Chennai', CITIES.Chennai.lat, CITIES.Chennai.lng,
    JSON.stringify(['Vellore']),
    '2026-12-17T15:30:00', '2026-12-17T22:30:00', 346, 0, 7.2
  ).lastInsertRowid;

  const r205 = insertRoute.run(
    v205, 'Pune', CITIES.Pune.lat, CITIES.Pune.lng,
    'Mumbai', CITIES.Mumbai.lat, CITIES.Mumbai.lng,
    JSON.stringify(['Lonavala']),
    '2026-12-17T16:00:00', '2026-12-17T20:00:00', 149, 1, 5.8
  ).lastInsertRowid;

  const r309 = insertRoute.run(
    v309, 'Hyderabad', CITIES.Hyderabad.lat, CITIES.Hyderabad.lng,
    'Pune', CITIES.Pune.lat, CITIES.Pune.lng,
    JSON.stringify(['Solapur']),
    '2026-12-17T08:00:00', '2026-12-17T20:30:00', 560, 1, 6.2
  ).lastInsertRowid;

  const r412 = insertRoute.run(
    v412, 'Mumbai', CITIES.Mumbai.lat, CITIES.Mumbai.lng,
    'Pune', CITIES.Pune.lat, CITIES.Pune.lng,
    JSON.stringify(['Lonavala']),
    '2026-12-17T17:00:00', '2026-12-17T21:00:00', 149, 1, 5.5
  ).lastInsertRowid;

  // 6. Shipments
  const insertShip = db.prepare(`
    INSERT INTO shipments (
      tracking_code, business_id, title, cargo_type, is_reverse_logistics, reverse_category,
      pickup_city, pickup_lat, pickup_lng, destination_city, destination_lat, destination_lng,
      total_weight_kg, total_volume_m3, deadline, status, assigned_vehicle_id, estimated_cost_inr
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const s1 = insertShip.run(
    'CL-SHP-2026-001', biz1, 'Smart Meter & IoT Control Modules', 'electronics', 0, null,
    'Bengaluru', CITIES.Bengaluru.lat, CITIES.Bengaluru.lng,
    'Hyderabad', CITIES.Hyderabad.lat, CITIES.Hyderabad.lng,
    1200, 5.2, '2026-12-18T10:00:00', 'booked', v102, 7800
  ).lastInsertRowid;

  const s2 = insertShip.run(
    'CL-SHP-2026-002', biz1, 'Unmatched Batch: Edge Routers to Hyderabad', 'electronics', 0, null,
    'Bengaluru', CITIES.Bengaluru.lat, CITIES.Bengaluru.lng,
    'Hyderabad', CITIES.Hyderabad.lat, CITIES.Hyderabad.lng,
    1850, 7.4, '2026-12-18T12:00:00', 'pending', null, 0
  ).lastInsertRowid;

  const s3 = insertShip.run(
    'CL-SHP-2026-003', biz2, 'Returned Medical Diagnostics Kits (Reverse)', 'returns', 1, 'Returned Products',
    'Pune', CITIES.Pune.lat, CITIES.Pune.lng,
    'Mumbai', CITIES.Mumbai.lat, CITIES.Mumbai.lng,
    640, 3.1, '2026-12-18T09:00:00', 'pending', null, 0
  ).lastInsertRowid;

  const s4 = insertShip.run(
    'CL-SHP-2026-004', biz1, 'Reusable HDPE Logistics Crates (Reverse)', 'packaging', 1, 'Reusable Packaging',
    'Hyderabad', CITIES.Hyderabad.lat, CITIES.Hyderabad.lng,
    'Pune', CITIES.Pune.lat, CITIES.Pune.lng,
    1400, 8.5, '2026-12-18T14:00:00', 'in_transit', v309, 8680
  ).lastInsertRowid;

  const s5 = insertShip.run(
    'CL-SHP-2026-005', biz2, 'Recyclable Corrugated Cartons (Reverse)', 'recyclables', 1, 'Recyclable Materials',
    'Bengaluru', CITIES.Bengaluru.lat, CITIES.Bengaluru.lng,
    'Chennai', CITIES.Chennai.lat, CITIES.Chennai.lng,
    2100, 11.0, '2026-12-18T16:00:00', 'pending', null, 0
  ).lastInsertRowid;

  // 7. Bookings
  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      shipment_id, vehicle_id, route_id, match_score, agreed_cost_inr, detour_km, savings_inr, co2_saved_kg, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertBooking.run(s1, v102, r102, 94.5, 7800, 12, 4600, 148.2, 'confirmed');
  insertBooking.run(s4, v309, r309, 91.2, 8680, 18, 5320, 174.5, 'in_transit');

  // 8. Packages (including EM-PKG-0042 for the exact wrong-vehicle demo!)
  const insertPkg = db.prepare(`
    INSERT INTO packages (
      package_code, shipment_id, product_name, description, weight_kg, dimensions_cm, photo_url,
      sender_name, sender_phone, receiver_name, receiver_phone, assigned_vehicle_id, destination_city,
      status, last_verified_location, last_verified_lat, last_verified_lng, last_handler_name,
      delivery_otp, is_missing, is_damaged
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const p42 = insertPkg.run(
    'EM-PKG-0042', s1, 'Industrial IoT Gateway Crate #42',
    'Sealed anti-static crate containing 24 smart grid IoT gateways', 48.5, '60x45x40',
    null, 'Deccan Electronics Hub', '+91-98450-11223', 'Telangana Grid Corp', '+91-98491-55667',
    v102, 'Hyderabad', 'pickup_verified', 'Electronic City Hub, Bengaluru',
    CITIES.Bengaluru.lat, CITIES.Bengaluru.lng, 'Ananya Rao (Hub Supervisor)',
    '482910', 0, 0
  ).lastInsertRowid;

  const p43 = insertPkg.run(
    'EM-PKG-0043', s1, 'Smart Meter Sensor Array #43',
    'Calibration-grade voltage sensors with tamper-evident seal', 36.0, '50x40x35',
    null, 'Deccan Electronics Hub', '+91-98450-11223', 'Telangana Grid Corp', '+91-98491-55667',
    v102, 'Hyderabad', 'loaded', 'Electronic City Hub, Bengaluru',
    CITIES.Bengaluru.lat, CITIES.Bengaluru.lng, 'Suresh Gowda (TRK-102)',
    '739204', 0, 0
  ).lastInsertRowid;

  const p88 = insertPkg.run(
    'EM-PKG-0088', s4, 'Collapsible HDPE Crates Bundle #88',
    'Stack of 40 returnable blue industrial crates for Pune warehouse', 112.0, '120x80x90',
    null, 'Hyderabad Distribution Centre', '+91-98490-11002', 'Sahyadri Warehouse Pune', '+91-98220-44556',
    v309, 'Pune', 'checkpoint_verified', 'Solapur Highway Checkpoint',
    CITIES.Solapur.lat, CITIES.Solapur.lng, 'Ramesh Yadav (TRK-309)',
    '519082', 0, 0
  ).lastInsertRowid;

  const p91 = insertPkg.run(
    'EM-PKG-0091', s4, 'Precision Thermal Calibration Unit #91',
    'Yellow hard-shell Pelican case — missed Solapur checkpoint scan', 18.4, '45x35x25',
    null, 'Hyderabad Distribution Centre', '+91-98490-11002', 'Sahyadri Warehouse Pune', '+91-98220-44556',
    v309, 'Pune', 'missing', 'Zaheerabad Transit Hub (Last Verified)',
    17.6815, 77.6074, 'Prakash K. (Hub Loader)',
    '604118', 1, 0
  ).lastInsertRowid;

  const p95 = insertPkg.run(
    'EM-PKG-0095', s3, 'Returned Diagnostic Analyser #95',
    'Refurbishment return unit in foam-lined corrugated box', 22.0, '55x42x38',
    null, 'Sahyadri Pharma Pune', '+91-98220-44556', 'Mumbai Central Service Lab', '+91-98201-99881',
    null, 'Mumbai', 'registered', 'Hinjewadi Logistics Park, Pune',
    CITIES.Pune.lat, CITIES.Pune.lng, 'Rohan Kulkarni',
    '883421', 0, 0
  ).lastInsertRowid;

  // 9. Tracking Events
  const insertEvent = db.prepare(`
    INSERT INTO tracking_events (
      package_id, event_type, status_step, location, lat, lng, handler_name, vehicle_id, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertEvent.run(p42, 'registered', 1, 'Electronic City Hub, Bengaluru', CITIES.Bengaluru.lat, CITIES.Bengaluru.lng, 'Ananya Rao', null, 'Package digital identity & QR generated');
  insertEvent.run(p42, 'pickup_verified', 2, 'Electronic City Hub, Bengaluru', CITIES.Bengaluru.lat, CITIES.Bengaluru.lng, 'Ananya Rao', v102, 'Verified for loading onto TRK-102 (Bengaluru -> Hyderabad)');

  insertEvent.run(p43, 'registered', 1, 'Electronic City Hub, Bengaluru', CITIES.Bengaluru.lat, CITIES.Bengaluru.lng, 'Ananya Rao', null, 'Package registered');
  insertEvent.run(p43, 'pickup_verified', 2, 'Electronic City Hub, Bengaluru', CITIES.Bengaluru.lat, CITIES.Bengaluru.lng, 'Ananya Rao', v102, 'Pickup confirmed');
  insertEvent.run(p43, 'loaded', 3, 'Electronic City Hub, Bengaluru', CITIES.Bengaluru.lat, CITIES.Bengaluru.lng, 'Suresh Gowda', v102, 'Verified & loaded onto assigned vehicle TRK-102');

  insertEvent.run(p88, 'registered', 1, 'Hyderabad Distribution Centre', CITIES.Hyderabad.lat, CITIES.Hyderabad.lng, 'Dispatch Desk', null, 'Reverse logistics crate bundle registered');
  insertEvent.run(p88, 'loaded', 3, 'Hyderabad Distribution Centre', CITIES.Hyderabad.lat, CITIES.Hyderabad.lng, 'Ramesh Yadav', v309, 'Loaded onto returning truck TRK-309');
  insertEvent.run(p88, 'checkpoint_verified', 5, 'Solapur Highway Checkpoint', CITIES.Solapur.lat, CITIES.Solapur.lng, 'Ramesh Yadav', v309, 'Mid-route checkpoint QR verified');

  insertEvent.run(p91, 'registered', 1, 'Hyderabad Distribution Centre', CITIES.Hyderabad.lat, CITIES.Hyderabad.lng, 'Dispatch Desk', null, 'Registered with high-value seal');
  insertEvent.run(p91, 'pickup_verified', 2, 'Zaheerabad Transit Hub', 17.6815, 77.6074, 'Prakash K.', v309, 'Last verified scan before missing Solapur checkpoint');

  insertEvent.run(p95, 'registered', 1, 'Hinjewadi Logistics Park, Pune', CITIES.Pune.lat, CITIES.Pune.lng, 'Rohan Kulkarni', null, 'Reverse logistics return registered');

  // 10. Security Incidents (1 pre-seeded missed checkpoint alert)
  db.prepare(`
    INSERT INTO security_incidents (
      package_id, incident_type, severity, expected_vehicle_id, scanned_vehicle_id,
      intended_destination, location, description, recommended_action, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    p91, 'MISSED_CHECKPOINT', 'high', v309, null,
    'Pune', 'Solapur Highway Checkpoint',
    'Package EM-PKG-0091 was not scanned at Solapur Checkpoint while TRK-309 continued toward Pune.',
    'Contact Zaheerabad Transit Hub (Prakash K.) and dispatch next Hyderabad-Pune return vehicle for recovery.',
    'open'
  );

  // 11. Recovery Case
  db.prepare(`
    INSERT INTO recovery_cases (
      package_id, reported_by, status, last_verified_location, last_handler, last_vehicle_id, recovery_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    p91, 'Meera Deshmukh (Admin)', 'investigating', 'Zaheerabad Transit Hub',
    'Prakash K. (Hub Loader)', v309,
    'Flagged automatically after missing Solapur checkpoint scan. Awaiting hub verification and recovery truck assignment.'
  );

  // 12. Delivery Verification records
  const insertVerif = db.prepare(
    'INSERT INTO delivery_verifications (package_id, otp_code, verified) VALUES (?, ?, ?)'
  );
  insertVerif.run(p42, '482910', 0);
  insertVerif.run(p43, '739204', 0);
  insertVerif.run(p88, '519082', 0);
  insertVerif.run(p91, '604118', 0);
  insertVerif.run(p95, '883421', 0);
}

export default db;

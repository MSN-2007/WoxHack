import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import db from './db.js';
import { buildJourneyIntelligence } from './journeyEngine.js';

function getLiveCargoLoopContext(userMessage = '') {
  const vehicles = db.prepare(`
    SELECT v.id as vehicle_id, v.code, v.type, v.driver_name, v.max_weight_kg, v.available_weight_kg,
      v.max_volume_m3, v.available_volume_m3, v.cargo_types, v.current_city, v.status, v.is_return_trip,
      t.company_name as transporter_name, t.reliability_score,
      r.origin_city, r.origin_lat, r.origin_lng, r.destination_city, r.destination_lat, r.destination_lng,
      r.departure_time, r.arrival_time, r.distance_km, r.is_return_journey, r.base_rate_per_kg
    FROM vehicles v
    JOIN transporters t ON v.transporter_id = t.id
    LEFT JOIN vehicle_routes r ON r.vehicle_id = v.id
  `).all();

  const shipments = db.prepare(`
    SELECT s.id, s.tracking_code, s.title, s.cargo_type, s.is_reverse_logistics, s.reverse_category,
      s.pickup_city, s.pickup_lat, s.pickup_lng, s.destination_city, s.destination_lat, s.destination_lng,
      s.total_weight_kg, s.total_volume_m3, s.status, s.deadline,
      b.name as business_name, v.code as assigned_vehicle_code
    FROM shipments s
    JOIN businesses b ON s.business_id = b.id
    LEFT JOIN vehicles v ON s.assigned_vehicle_id = v.id
  `).all();

  const packages = db.prepare(`
    SELECT p.package_code, p.product_name, p.weight_kg, p.destination_city, p.status,
      p.last_verified_location, p.last_handler_name, p.last_scan_at, p.is_missing, p.is_damaged,
      v.code as assigned_vehicle_code
    FROM packages p
    LEFT JOIN vehicles v ON p.assigned_vehicle_id = v.id
  `).all();

  const incidents = db.prepare(`
    SELECT si.id, si.incident_type, si.severity, si.location, si.description, si.recommended_action, si.status,
      p.package_code
    FROM security_incidents si
    JOIN packages p ON si.package_id = p.id
    ORDER BY si.id DESC LIMIT 10
  `).all();

  const recoveryCases = db.prepare(`
    SELECT rc.id, rc.status, rc.last_verified_location, rc.last_handler, rc.recovery_notes,
      p.package_code, p.product_name, p.destination_city
    FROM recovery_cases rc
    JOIN packages p ON rc.package_id = p.id
  `).all();

  const bookingAgg = db.prepare(`
    SELECT COUNT(*) as count, COALESCE(SUM(savings_inr), 0) as savings, COALESCE(SUM(co2_saved_kg), 0) as co2
    FROM bookings
  `).get();

  // Compute live Journey Intelligence for any mentioned vehicle (or default TRK-102)
  const mentionedVeh =
    vehicles.find((v) => userMessage.toUpperCase().includes(v.code.toUpperCase())) || vehicles[0];
  const pendingShipments = shipments.filter((s) => s.status === 'pending');
  const journeyIntel = mentionedVeh
    ? buildJourneyIntelligence(mentionedVeh, pendingShipments)
    : null;

  return {
    vehicles: vehicles.map((v) => ({
      code: v.code,
      type: v.type,
      corridor: `${v.origin_city} -> ${v.destination_city}`,
      distanceKm: v.distance_km,
      availableWeightKg: v.available_weight_kg,
      maxWeightKg: v.max_weight_kg,
      availableVolumeM3: v.available_volume_m3,
      cargoTypes: v.cargo_types,
      isReturnJourney: Boolean(v.is_return_journey),
      ratePerKgInr: v.base_rate_per_kg,
      reliabilityPct: v.reliability_score,
      transporter: v.transporter_name,
    })),
    shipments: shipments.map((s) => ({
      trackingCode: s.tracking_code,
      title: s.title,
      business: s.business_name,
      corridor: `${s.pickup_city} -> ${s.destination_city}`,
      weightKg: s.total_weight_kg,
      volumeM3: s.total_volume_m3,
      cargoType: s.cargo_type,
      isReverseLogistics: Boolean(s.is_reverse_logistics),
      reverseCategory: s.reverse_category,
      status: s.status,
      assignedVehicle: s.assigned_vehicle_code,
    })),
    packages,
    incidents,
    recoveryCases,
    sustainability: {
      emptyJourneysAvoided: bookingAgg.count,
      estimatedSavingsInr: Math.round(bookingAgg.savings),
      estimatedCo2SavedKg: Math.round(bookingAgg.co2 * 10) / 10,
      estimatedFuelSavedLiters: Math.round((bookingAgg.co2 / 2.68) * 10) / 10,
    },
    journeyIntelligenceSample: journeyIntel
      ? {
          vehicleCode: journeyIntel.vehicle.code,
          predictedReturnCorridor: journeyIntel.prediction.predictedReturnCorridor,
          pooledShipments: journeyIntel.pooling.shipments,
          utilizationLift: `${journeyIntel.pooling.currentUtilizationPct}% -> ${journeyIntel.pooling.projectedUtilizationPct}%`,
          projectedNetProfitInr: journeyIntel.pooling.totalNetProfitInr,
          profitabilityAudit: journeyIntel.profitabilityAnalysis,
        }
      : null,
  };
}

export async function askCargoPilot({ message, role = 'company', history = [] }) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  const fullContext = getLiveCargoLoopContext(message);

  // Enforce role-specific data access on the backend
  const normalizedRole = ['customer', 'company', 'transporter', 'admin'].includes(role)
    ? role
    : 'company';

  const scopedContext =
    normalizedRole === 'customer'
      ? {
          packages: fullContext.packages.map((p) => ({
            package_code: p.package_code,
            product_name: p.product_name,
            destination_city: p.destination_city,
            status: p.status,
            last_verified_location: p.last_verified_location,
            assigned_vehicle_code: p.assigned_vehicle_code,
            is_missing: p.is_missing,
          })),
          recoveryCases: fullContext.recoveryCases,
        }
      : normalizedRole === 'company'
      ? {
          shipments: fullContext.shipments,
          vehicles: fullContext.vehicles,
          packages: fullContext.packages,
          sustainability: fullContext.sustainability,
        }
      : fullContext;

  if (!apiKey) {
    return {
      configured: false,
      model,
      reply:
        `CargoPilot (${normalizedRole} mode) is connected to your live CargoLoop database, but \`GEMINI_API_KEY\` is not set yet.\n\n` +
        'To activate Gemini AI:\n' +
        '1. Create `backend/.env` (copy from `backend/.env.example`).\n' +
        '2. Add `GEMINI_API_KEY=your_key_here` and `GEMINI_MODEL=gemini-2.5-flash`.\n' +
        '3. Restart the backend server.\n\n' +
        (normalizedRole === 'customer'
          ? `Your tracked packages: ${scopedContext.packages.length} active orders.`
          : `Live DB Snapshot: ${fullContext.vehicles.length} vehicles, ${fullContext.shipments.length} shipments, ${fullContext.sustainability.estimatedCo2SavedKg} kg CO₂ avoided.`),
    };
  }

  const ai = new GoogleGenAI({ apiKey });

  const systemInstruction = `You are CargoPilot, the intelligent logistics companion for CargoLoop (Team Techx, WOXHACK 2026, PS_ID 3.1).
Current user role: ${normalizedRole}.

STRICT RULES:
1. Answer ONLY using the role-scoped CargoLoop database snapshot provided below.
2. NEVER invent vehicle IDs, shipment codes, package locations, prices, or statuses.
3. For customer role: focus strictly on order tracking, delivery updates, and missing-package assistance. Never discuss internal fleet profitability or other companies' data.
4. For company role: focus on shipment management, vehicle recommendations, cargo pooling, reverse logistics, and cost savings.
5. For transporter role: focus on return-load predictions, route optimization, cargo compatibility, QR verification, and emergency recovery.

ROLE-SCOPED DATABASE SNAPSHOT:
${JSON.stringify(scopedContext)}`;

  const contents = [
    ...history.slice(-6).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text || '') }],
    })),
    { role: 'user', parts: [{ text: message }] },
  ];

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction,
      temperature: 0.2,
    },
  });

  return {
    configured: true,
    model,
    reply: response.text || 'I could not generate a response from the current CargoLoop data.',
  };
}

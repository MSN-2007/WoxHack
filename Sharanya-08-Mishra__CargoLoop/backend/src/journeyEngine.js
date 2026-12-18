import { haversineKm } from './matching.js';

// Advanced Cargo Compatibility Rules (Safety NEVER overridden by profitability)
const INCOMPATIBLE_PAIRS = [
  ['pharma', 'recyclables'],
  ['pharma', 'industrial'],
  ['food', 'recyclables'],
  ['food', 'industrial'],
  ['food', 'chemical'],
  ['electronics', 'recyclables'],
  ['hazardous', 'general'],
  ['hazardous', 'electronics'],
  ['hazardous', 'pharma'],
  ['hazardous', 'food'],
];

export function checkAdvancedCompatibility(vehicle, existingCargoTypes, candidateShipment) {
  const type = (candidateShipment.cargo_type || 'general').toLowerCase();

  // 1. Hazardous material hard restriction
  if (type === 'hazardous' || (candidateShipment.title || '').toLowerCase().includes('hazardous')) {
    return {
      compatible: false,
      rule: 'HAZARDOUS_RESTRICTION',
      reason: 'Restricted: Uncertified hazardous materials are blocked by safety policy.',
    };
  }

  // 2. Refrigeration requirement for pharma
  if (type === 'pharma' && !(vehicle.type || '').toLowerCase().includes('refrigerated') && !(vehicle.cargo_types || '').includes('pharma')) {
    return {
      compatible: false,
      rule: 'TEMPERATURE_CONTROL',
      reason: `Temperature mismatch: pharma requires refrigerated/temp-controlled vehicle (${vehicle.code} is ${vehicle.type}).`,
    };
  }

  // 3. Co-loading separation rules (food/chemical, pharma/recyclables, etc.)
  for (const existing of existingCargoTypes) {
    const a = existing.toLowerCase();
    for (const [x, y] of INCOMPATIBLE_PAIRS) {
      if ((a === x && type === y) || (a === y && type === x)) {
        return {
          compatible: false,
          rule: 'CO_LOADING_SEPARATION',
          reason: `Safety separation: ${type} cannot share cargo bay with ${a}.`,
        };
      }
    }
  }

  // 4. Fragile / Stackability guidance
  const fragile = type === 'electronics' || type === 'pharma';
  return {
    compatible: true,
    rule: 'PASSED',
    handlingNote: fragile
      ? 'Fragile / non-stackable top-layer placement required (LIFO sequence)'
      : 'Standard stackable floor placement',
  };
}

export function buildJourneyIntelligence(vehicle, allPendingShipments) {
  const DIESEL_PRICE_INR = 92;
  const TRUCK_KM_PER_LITER = 4.2;

  const arrivalDate = new Date(vehicle.arrival_time);
  const predictedAvailableAt = Number.isNaN(arrivalDate.getTime())
    ? '2026-12-18T02:00:00'
    : new Date(arrivalDate.getTime() + 45 * 60 * 1000).toISOString();

  const predictedLocation = vehicle.destination_city;
  const returnOrigin = vehicle.destination_city;
  const returnDestination = vehicle.origin_city;

  let remainingWeight = vehicle.available_weight_kg;
  let remainingVolume = vehicle.available_volume_m3;
  const pooledCargoTypes = [];
  const pooledShipments = [];
  const profitabilityAnalysis = [];

  for (const s of allPendingShipments) {
    const forwardDetour = Math.round(
      haversineKm(vehicle.origin_lat, vehicle.origin_lng, s.pickup_lat, s.pickup_lng) +
      haversineKm(vehicle.destination_lat, vehicle.destination_lng, s.destination_lat, s.destination_lng)
    );
    const returnDetour = Math.round(
      haversineKm(vehicle.destination_lat, vehicle.destination_lng, s.pickup_lat, s.pickup_lng) +
      haversineKm(vehicle.origin_lat, vehicle.origin_lng, s.destination_lat, s.destination_lng)
    );

    const isReturnLegMatch = returnDetour < forwardDetour;
    const detourKm = Math.min(forwardDetour, returnDetour);

    const fuelCostInr = Math.round((detourKm / TRUCK_KM_PER_LITER) * DIESEL_PRICE_INR);
    const handlingTimePenaltyInr = 450;
    const incrementalCostInr = fuelCostInr + handlingTimePenaltyInr;
    const ratePerKg = vehicle.base_rate_per_kg || 6.5;
    const revenueInr = Math.round(s.total_weight_kg * ratePerKg * (s.is_reverse_logistics ? 0.85 : 0.92));
    const netProfitInr = revenueInr - incrementalCostInr;

    // Safety & compatibility checked FIRST (never overridden by profit)
    const compat = checkAdvancedCompatibility(vehicle, pooledCargoTypes, s);
    const fitsCapacity = s.total_weight_kg <= remainingWeight && s.total_volume_m3 <= remainingVolume;
    const isProfitable = netProfitInr >= 800 && detourKm <= 260;

    let decision = 'RECOMMENDED';
    let decisionReason = isReturnLegMatch
      ? `Predicted return-leg match (${returnOrigin} → ${returnDestination})`
      : `Forward corridor multi-stop pool (${vehicle.origin_city} → ${vehicle.destination_city})`;

    if (!compat.compatible) {
      decision = 'REJECTED_INCOMPATIBLE';
      decisionReason = compat.reason;
    } else if (!fitsCapacity) {
      decision = 'REJECTED_CAPACITY';
      decisionReason = `Exceeds remaining pooled capacity (${remainingWeight} kg left)`;
    } else if (!isProfitable) {
      decision = 'REJECTED_UNPROFITABLE';
      decisionReason =
        detourKm > 260
          ? `Excessive detour (+${detourKm} km) makes stop unprofitable`
          : `Negative/low incremental profit (₹${netProfitInr} < ₹800 min)`;
    } else {
      remainingWeight = Math.max(0, Number((remainingWeight - s.total_weight_kg).toFixed(1)));
      remainingVolume = Math.max(0, Number((remainingVolume - s.total_volume_m3).toFixed(1)));
      pooledCargoTypes.push(s.cargo_type);
      pooledShipments.push({
        shipmentId: s.id,
        trackingCode: s.tracking_code,
        businessName: s.business_name,
        title: s.title,
        cargoType: s.cargo_type,
        isReverseLogistics: Boolean(s.is_reverse_logistics),
        leg: isReturnLegMatch ? 'Predicted Return Leg' : 'Active Corridor Pool',
        pickupCity: s.pickup_city,
        destinationCity: s.destination_city,
        weightKg: s.total_weight_kg,
        volumeM3: s.total_volume_m3,
        detourKm,
        revenueInr,
        incrementalCostInr,
        netProfitInr,
        handlingNote: compat.handlingNote,
      });
    }

    profitabilityAnalysis.push({
      shipmentId: s.id,
      trackingCode: s.tracking_code,
      businessName: s.business_name,
      title: s.title,
      cargoType: s.cargo_type,
      corridor: `${s.pickup_city} → ${s.destination_city}`,
      detourKm,
      fuelCostInr,
      revenueInr,
      netProfitInr,
      decision,
      decisionReason,
    });
  }

  // Build dynamic multi-stop sequence
  const stopSequence = [
    { step: 1, city: vehicle.origin_city, action: 'Depart with base manifest', loadNote: `${vehicle.max_weight_kg - vehicle.available_weight_kg} kg` },
    ...pooledShipments.map((p, idx) => ({
      step: idx + 2,
      city: p.pickupCity,
      action: `Pool pickup: ${p.trackingCode} (${p.businessName})`,
      loadNote: `+${p.weightKg} kg · ${p.handlingNote}`,
    })),
    { step: pooledShipments.length + 2, city: vehicle.destination_city, action: 'Primary hub unload & return leg start', loadNote: 'OTP + QR verified' },
  ];

  const currentUtilizationPct = Math.round(
    ((vehicle.max_weight_kg - vehicle.available_weight_kg) / vehicle.max_weight_kg) * 100
  );
  const pooledWeightAdded = pooledShipments.reduce((acc, s) => acc + s.weightKg, 0);
  const projectedUtilizationPct = Math.min(
    100,
    Math.round(((vehicle.max_weight_kg - remainingWeight) / vehicle.max_weight_kg) * 100)
  );
  const totalNetProfitInr = pooledShipments.reduce((acc, s) => acc + s.netProfitInr, 0);
  const emptyKmAvoided = pooledShipments.length > 0 ? Math.round(vehicle.distance_km * 0.72) : 0;
  const co2SavedKg = Math.round(emptyKmAvoided * 0.26 * 10) / 10;

  return {
    vehicle: {
      id: vehicle.vehicle_id,
      code: vehicle.code,
      type: vehicle.type,
      driverName: vehicle.driver_name,
      originCity: vehicle.origin_city,
      destinationCity: vehicle.destination_city,
      distanceKm: vehicle.distance_km,
      maxWeightKg: vehicle.max_weight_kg,
      availableWeightKg: vehicle.available_weight_kg,
    },
    prediction: {
      predictedAvailableAt,
      predictedLocation,
      predictedReturnCorridor: `${returnOrigin} → ${returnDestination}`,
      status: 'Rule-based corridor & time-window forecasting active',
    },
    pooling: {
      pooledCount: pooledShipments.length,
      pooledWeightAddedKg: pooledWeightAdded,
      currentUtilizationPct,
      projectedUtilizationPct,
      totalNetProfitInr,
      emptyKmAvoided,
      co2SavedKg,
      shipments: pooledShipments,
    },
    stopSequence,
    profitabilityAnalysis,
  };
}

// Isolated 5-Scenario Logistics Digital Twin Simulator (never mutates SQLite bookings)
export function simulateDisruption(scenario, targetVehicle, affectedShipments, allOtherVehicles) {
  const baseDistance = targetVehicle.distance_km || 500;
  const baseUtil = Math.round(((targetVehicle.max_weight_kg - targetVehicle.available_weight_kg) / targetVehicle.max_weight_kg) * 100);
  const baseCost = Math.round((baseDistance / 4.2) * 92);

  if (scenario === 'HIGHWAY_CLOSURE') {
    const extraKm = 68;
    const extraCost = Math.round((extraKm / 4.2) * 92);
    return {
      isolatedSimulation: true,
      scenario,
      vehicleCode: targetVehicle.code,
      summary: `Simulated highway closure on ${targetVehicle.origin_city} → ${targetVehicle.destination_city}. Diverting via state corridor adds +${extraKm} km and +90 mins.`,
      comparison: {
        original: { distanceKm: baseDistance, costInr: baseCost, delayMins: 0, utilizationPct: baseUtil },
        revised: { distanceKm: baseDistance + extraKm, costInr: baseCost + extraCost, delayMins: 90, utilizationPct: baseUtil },
      },
      redistributions: [],
      notifications: [
        `Diversion route pushed to ${targetVehicle.driver_name} (${targetVehicle.code})`,
        `Revised ETA (+90 mins) sent to affected shippers`,
      ],
    };
  }

  if (scenario === 'SHIPMENT_CANCELLATION') {
    const cancelledKg = affectedShipments[0]?.total_weight_kg || 600;
    const newUtil = Math.max(0, Math.round(((targetVehicle.max_weight_kg - targetVehicle.available_weight_kg - cancelledKg) / targetVehicle.max_weight_kg) * 100));
    return {
      isolatedSimulation: true,
      scenario,
      vehicleCode: targetVehicle.code,
      summary: `Simulated last-minute cancellation of ${cancelledKg} kg on ${targetVehicle.code}. Freed capacity immediately triggers proactive return-load backfill.`,
      comparison: {
        original: { distanceKm: baseDistance, costInr: baseCost, delayMins: 0, utilizationPct: baseUtil },
        revised: { distanceKm: baseDistance, costInr: baseCost, delayMins: 0, utilizationPct: newUtil },
      },
      redistributions: [],
      notifications: [
        `${cancelledKg} kg capacity released back to Smart Matching pool`,
        `Proactive backfill alert sent to nearby pending shippers`,
      ],
    };
  }

  if (scenario === 'UNEXPECTED_DEMAND') {
    const surgeKg = 1400;
    const fits = targetVehicle.available_weight_kg >= surgeKg;
    const newUtil = Math.min(100, Math.round(((targetVehicle.max_weight_kg - targetVehicle.available_weight_kg + (fits ? surgeKg : 0)) / targetVehicle.max_weight_kg) * 100));
    return {
      isolatedSimulation: true,
      scenario,
      vehicleCode: targetVehicle.code,
      summary: fits
        ? `Simulated urgent +${surgeKg} kg surge demand absorbed by ${targetVehicle.code} spare capacity (+22 km detour, +₹8,400 revenue).`
        : `Urgent +${surgeKg} kg surge exceeds ${targetVehicle.code} spare capacity; split recommended across backup fleet.`,
      comparison: {
        original: { distanceKm: baseDistance, costInr: baseCost, delayMins: 0, utilizationPct: baseUtil },
        revised: { distanceKm: baseDistance + (fits ? 22 : 0), costInr: baseCost + (fits ? 480 : 0), delayMins: fits ? 35 : 0, utilizationPct: newUtil },
      },
      redistributions: [],
      notifications: [
        fits ? `Urgent surge load slot pre-allocated on ${targetVehicle.code}` : `Multi-vehicle split proposal generated`,
      ],
    };
  }

  if (scenario === 'DELAYED_PICKUP') {
    return {
      isolatedSimulation: true,
      scenario,
      vehicleCode: targetVehicle.code,
      summary: `Simulated 75-minute loading bay delay at ${targetVehicle.origin_city}. Downstream delivery window remains within SLA buffer.`,
      comparison: {
        original: { distanceKm: baseDistance, costInr: baseCost, delayMins: 0, utilizationPct: baseUtil },
        revised: { distanceKm: baseDistance, costInr: baseCost + 350, delayMins: 75, utilizationPct: baseUtil },
      },
      redistributions: [],
      notifications: [
        `Updated pickup & checkpoint ETA (+75 mins) broadcast to receiving hub`,
      ],
    };
  }

  // VEHICLE_BREAKDOWN -> Emergency Load Redistribution
  const redistributions = [];
  const notifications = [];
  const backupPool = allOtherVehicles.map((v) => ({
    ...v,
    remWeight: v.available_weight_kg,
    remVol: v.available_volume_m3,
  }));

  const shipmentsToMove =
    affectedShipments.length > 0
      ? affectedShipments
      : [
          {
            id: 0,
            tracking_code: 'SIM-LOAD-01',
            title: `Active cargo manifest on ${targetVehicle.code}`,
            total_weight_kg: Math.max(400, Math.round((targetVehicle.max_weight_kg - targetVehicle.available_weight_kg) * 0.5)),
            total_volume_m3: 4.5,
            business_name: 'Deccan Electronics Pvt Ltd',
            destination_city: targetVehicle.destination_city,
          },
        ];

  let totalTransferKm = 0;
  for (const s of shipmentsToMove) {
    const candidate = backupPool
      .filter((v) => v.remWeight >= s.total_weight_kg && v.remVol >= (s.total_volume_m3 || 2))
      .sort((a, b) => {
        const distA = haversineKm(targetVehicle.current_lat, targetVehicle.current_lng, a.current_lat, a.current_lng);
        const distB = haversineKm(targetVehicle.current_lat, targetVehicle.current_lng, b.current_lat, b.current_lng);
        return distA - distB;
      })[0];

    if (candidate) {
      const pickupDistanceKm = Math.round(
        haversineKm(targetVehicle.current_lat, targetVehicle.current_lng, candidate.current_lat, candidate.current_lng)
      );
      totalTransferKm += pickupDistanceKm;
      candidate.remWeight -= s.total_weight_kg;
      candidate.remVol -= s.total_volume_m3 || 2;
      redistributions.push({
        trackingCode: s.tracking_code,
        title: s.title,
        weightKg: s.total_weight_kg,
        reassignedTo: candidate.code,
        backupVehicleId: candidate.vehicle_id,
        backupDriver: candidate.driver_name,
        distanceToTransferKm: pickupDistanceKm,
        qrVerificationRequired: true,
        status: 'REASSIGNED_PENDING_QR',
      });
      notifications.push(
        `Notified ${s.business_name}: ${s.tracking_code} reassigned from ${targetVehicle.code} to ${candidate.code} (QR transfer verification required).`
      );
    }
  }

  const extraTransferCost = Math.round((totalTransferKm / 4.2) * 92);
  return {
    isolatedSimulation: true,
    scenario: 'VEHICLE_BREAKDOWN',
    vehicleCode: targetVehicle.code,
    summary: `Simulated breakdown of ${targetVehicle.code} near ${targetVehicle.current_city}. Redistributed ${redistributions.length}/${shipmentsToMove.length} shipment(s) to nearest compatible backup vehicles.`,
    comparison: {
      original: { distanceKm: baseDistance, costInr: baseCost, delayMins: 0, utilizationPct: baseUtil },
      revised: { distanceKm: baseDistance + totalTransferKm, costInr: baseCost + extraTransferCost, delayMins: 110, utilizationPct: baseUtil },
    },
    redistributions,
    notifications,
  };
}

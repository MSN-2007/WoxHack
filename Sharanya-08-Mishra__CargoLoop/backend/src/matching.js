// Smart Cargo Matching Engine
// Hard constraints + weighted multi-factor scoring algorithm

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function matchShipmentToVehicles(shipment, vehicleRows) {
  const results = [];
  const rejected = [];

  const directShipmentKm = Math.max(
    50,
    Math.round(
      haversineKm(
        shipment.pickup_lat,
        shipment.pickup_lng,
        shipment.destination_lat,
        shipment.destination_lng
      )
    )
  );

  // Baseline standalone dedicated truck cost (~Rs 11.5 per kg or distance-adjusted)
  const standaloneCostInr = Math.round(
    shipment.total_weight_kg * 10.5 + directShipmentKm * 4.5
  );

  for (const v of vehicleRows) {
    const reasons = [];

    // Hard constraint 1: Weight capacity
    if (v.available_weight_kg < shipment.total_weight_kg) {
      reasons.push(
        `Insufficient weight capacity (${v.available_weight_kg} kg available vs ${shipment.total_weight_kg} kg needed)`
      );
    }

    // Hard constraint 2: Volume capacity
    if (v.available_volume_m3 < shipment.total_volume_m3) {
      reasons.push(
        `Insufficient volume capacity (${v.available_volume_m3} m³ available vs ${shipment.total_volume_m3} m³ needed)`
      );
    }

    // Hard constraint 3: Cargo type compatibility
    const supportedTypes = v.cargo_types.split(',').map((t) => t.trim().toLowerCase());
    if (
      !supportedTypes.includes(shipment.cargo_type.toLowerCase()) &&
      !supportedTypes.includes('general')
    ) {
      reasons.push(`Incompatible cargo type (${shipment.cargo_type})`);
    }

    // Hard constraint 4: Route compatibility (pickup near origin/waypoints & drop near destination)
    const pickupDetour = haversineKm(
      v.origin_lat,
      v.origin_lng,
      shipment.pickup_lat,
      shipment.pickup_lng
    );
    const dropDetour = haversineKm(
      v.destination_lat,
      v.destination_lng,
      shipment.destination_lat,
      shipment.destination_lng
    );
    const totalDetourKm = Math.round(pickupDetour + dropDetour);

    if (totalDetourKm > 250) {
      reasons.push(
        `Route mismatch: ${v.origin_city} → ${v.destination_city} requires ${totalDetourKm} km detour`
      );
    }

    // Hard constraint 5: Deadline check
    const arrivalMs = new Date(v.arrival_time).getTime();
    const deadlineMs = new Date(shipment.deadline).getTime();
    if (!Number.isNaN(arrivalMs) && !Number.isNaN(deadlineMs) && arrivalMs > deadlineMs) {
      reasons.push(`Arrival (${v.arrival_time}) exceeds shipment deadline (${shipment.deadline})`);
    }

    if (reasons.length > 0) {
      rejected.push({
        vehicleId: v.vehicle_id,
        vehicleCode: v.code,
        route: `${v.origin_city} → ${v.destination_city}`,
        reasons,
      });
      continue;
    }

    // --- Weighted Scoring Algorithm (0 - 100) ---
    // 1. Route & Detour Score (35 pts)
    const routeScore = Math.max(0, 35 * (1 - totalDetourKm / 250));

    // 2. Capacity Optimization Score (25 pts)
    // Rewards filling unused truck capacity efficiently
    const weightUtilizationGain = shipment.total_weight_kg / v.max_weight_kg;
    const volumeUtilizationGain = shipment.total_volume_m3 / v.max_volume_m3;
    const avgFill = (weightUtilizationGain + volumeUtilizationGain) / 2;
    const capacityScore = Math.min(25, 10 + avgFill * 25);

    // 3. Cost Efficiency Score (20 pts)
    const sharedDiscount = v.is_return_journey ? 0.82 : 0.92;
    const estimatedCostInr = Math.round(
      (shipment.total_weight_kg * v.base_rate_per_kg + totalDetourKm * 18) * sharedDiscount
    );
    const savingsInr = Math.max(500, standaloneCostInr - estimatedCostInr);
    const savingsRatio = Math.min(1, savingsInr / standaloneCostInr);
    const costScore = 20 * savingsRatio;

    // 4. Return Journey / Reverse Logistics Synergy (10 pts)
    const returnScore = v.is_return_journey ? 10 : 4;

    // 5. Transporter Reliability (10 pts)
    const reliabilityScore = (v.reliability_score / 100) * 10;

    const matchScore = Math.round(
      (routeScore + capacityScore + costScore + returnScore + reliabilityScore) * 10
    ) / 10;

    // CO2 savings: 0.26 kg CO2 per km avoided by consolidating onto an existing/returning truck
    const co2SavedKg = Math.round(directShipmentKm * 0.26 * (v.is_return_journey ? 1.15 : 0.85) * 10) / 10;

    const explanation = [];
    if (totalDetourKm <= 25) {
      explanation.push(`Direct corridor match (${v.origin_city} → ${v.destination_city}) with minimal ${totalDetourKm} km detour`);
    } else {
      explanation.push(`Compatible corridor with ${totalDetourKm} km detour`);
    }
    if (v.is_return_journey) {
      explanation.push('Utilizes an empty return journey, reducing deadhead miles and lowering freight cost by 18%');
    }
    explanation.push(
      `Fills ${Math.round(avgFill * 100)}% of vehicle capacity while keeping ${Math.round(v.available_weight_kg - shipment.total_weight_kg)} kg buffer`
    );
    explanation.push(
      `${v.transporter_name} has a ${v.reliability_score}% verified reliability score`
    );

    results.push({
      vehicleId: v.vehicle_id,
      routeId: v.route_id,
      vehicleCode: v.code,
      plateNumber: v.plate_number,
      vehicleType: v.type,
      driverName: v.driver_name,
      transporterName: v.transporter_name,
      reliabilityScore: v.reliability_score,
      originCity: v.origin_city,
      destinationCity: v.destination_city,
      departureTime: v.departure_time,
      arrivalTime: v.arrival_time,
      distanceKm: v.distance_km,
      detourKm: totalDetourKm,
      isReturnJourney: Boolean(v.is_return_journey),
      availableWeightKg: v.available_weight_kg,
      maxWeightKg: v.max_weight_kg,
      availableVolumeM3: v.available_volume_m3,
      maxVolumeM3: v.max_volume_m3,
      estimatedCostInr,
      standaloneCostInr,
      savingsInr,
      co2SavedKg,
      matchScore,
      explanation,
    });
  }

  results.sort((a, b) => b.matchScore - a.matchScore);
  return { matches: results, rejected };
}

import { describe, expect, it } from 'vitest';
import type { GeoPolygon } from '@shared/types';
import { etaMinutes, haversineKm, isValidPolygon, pointInPolygon, zonesContaining } from '../geo';

// A simple 1°×1° square around Hyderabad, [lng, lat] order.
const square: GeoPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [78, 17],
      [79, 17],
      [79, 18],
      [78, 18],
      [78, 17],
    ],
  ],
};

// A "U" shape: the notch in the middle is outside.
const uShape: GeoPolygon = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [3, 0],
      [3, 3],
      [2, 3],
      [2, 1],
      [1, 1],
      [1, 3],
      [0, 3],
    ],
  ],
};

describe('haversine distance', () => {
  it('is zero for the same point', () => {
    expect(haversineKm(17.385, 78.4867, 17.385, 78.4867)).toBe(0);
  });

  it('matches a known distance (Charminar → Shamshabad airport ≈ 14 km in a straight line)', () => {
    const d = haversineKm(17.3616, 78.4747, 17.2403, 78.4294);
    expect(d).toBeGreaterThan(13.5);
    expect(d).toBeLessThan(14.5);
  });

  it('is symmetric and ~111 km per degree of latitude', () => {
    expect(haversineKm(17, 78, 18, 78)).toBeCloseTo(111.19, 1);
    expect(haversineKm(18, 78, 17, 78)).toBeCloseTo(haversineKm(17, 78, 18, 78), 10);
  });

  it('converts distance to an ETA at 20 km/h with a 1-minute floor', () => {
    expect(etaMinutes(10)).toBe(30);
    expect(etaMinutes(0)).toBe(1);
  });
});

describe('point in polygon', () => {
  it('detects points inside and outside a square', () => {
    expect(pointInPolygon(17.5, 78.5, square)).toBe(true);
    expect(pointInPolygon(16.9, 78.5, square)).toBe(false);
    expect(pointInPolygon(17.5, 79.2, square)).toBe(false);
  });

  it('handles concave polygons (the notch of a U is outside)', () => {
    expect(pointInPolygon(0.5, 0.5, uShape)).toBe(true);
    expect(pointInPolygon(2, 1.5, uShape)).toBe(false);
    expect(pointInPolygon(2, 2.5, uShape)).toBe(true);
  });

  it('respects holes', () => {
    const withHole: GeoPolygon = {
      type: 'Polygon',
      coordinates: [
        square.coordinates[0],
        [
          [78.4, 17.4],
          [78.6, 17.4],
          [78.6, 17.6],
          [78.4, 17.6],
        ],
      ],
    };
    expect(pointInPolygon(17.5, 78.5, withHole)).toBe(false);
    expect(pointInPolygon(17.2, 78.2, withHole)).toBe(true);
  });

  it('returns only active zones containing the point, most severe first', () => {
    const zones = [
      { id: 'a', name: 'A', type: 'FLOOD' as const, severity: 2, active: true, polygon: square },
      { id: 'b', name: 'B', type: 'FLOOD' as const, severity: 5, active: true, polygon: square },
      { id: 'c', name: 'C', type: 'FLOOD' as const, severity: 5, active: false, polygon: square },
    ];
    expect(zonesContaining(17.5, 78.5, zones).map((z) => z.id)).toEqual(['b', 'a']);
  });

  it('validates GeoJSON polygons', () => {
    expect(isValidPolygon(square)).toBe(true);
    expect(isValidPolygon({ type: 'Polygon', coordinates: [[[0, 0], [1, 1]]] })).toBe(false);
    expect(isValidPolygon({ type: 'Point', coordinates: [0, 0] })).toBe(false);
    expect(isValidPolygon(null)).toBe(false);
  });
});

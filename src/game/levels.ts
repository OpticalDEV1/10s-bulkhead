import type { BulkheadConfig, HudLayout, Rect } from './types';

export const BULKHEAD_LEVELS: readonly BulkheadConfig[] = [
  {
    id: 1,
    code: 'BH-01',
    title: 'AUXILIARY LOCK',
    briefing: 'Route power switches, center steam valve, then hold SEAL.',
    dualCapacitor: false,
    ghostEnabled: false,
    switches: [
      { id: 'A1', label: 'A1', rail: 'upper', slot: 0, initialOn: false, requirement: 'ON', autoTripSeconds: 0 },
      { id: 'A2', label: 'A2', rail: 'upper', slot: 1, initialOn: true, requirement: 'OFF', autoTripSeconds: 0 },
      { id: 'B1', label: 'B1', rail: 'mid', slot: 0, initialOn: false, requirement: 'ON', autoTripSeconds: 0 },
      { id: 'B2', label: 'B2', rail: 'mid', slot: 1, initialOn: false, requirement: 'OFF', autoTripSeconds: 0 },
    ],
    valveInitial: 0.16,
    safeMin: 0.38,
    safeMax: 0.72,
    pressureDrift: 0.035,
    driftFlipAt: null,
    capAChargeRate: 1.6,
    capADrainRate: 0.25,
    capBChargeRate: 1.6,
    capBDrainRate: 0.22,
    capGreenThreshold: 0.7,
    sealHoldDuration: 1.0,
  },
  {
    id: 2,
    code: 'BH-02',
    title: 'STEAM MANIFOLD',
    briefing: 'Ghost Bus online! Stabilize both capacitors before holding SEAL.',
    dualCapacitor: true,
    ghostEnabled: true,
    switches: [
      { id: 'A1', label: 'A1', rail: 'upper', slot: 0, initialOn: false, requirement: 'ON', autoTripSeconds: 0 },
      { id: 'A2', label: 'A2', rail: 'upper', slot: 1, initialOn: false, requirement: 'ON', autoTripSeconds: 0 },
      { id: 'B1', label: 'B1', rail: 'mid', slot: 0, initialOn: true, requirement: 'OFF', autoTripSeconds: 0 },
      { id: 'B2', label: 'B2', rail: 'mid', slot: 1, initialOn: false, requirement: 'ON', autoTripSeconds: 0 },
    ],
    valveInitial: 0.84,
    safeMin: 0.32,
    safeMax: 0.62,
    pressureDrift: -0.09,
    driftFlipAt: null,
    capAChargeRate: 1.1,
    capADrainRate: 0.24,
    capBChargeRate: 1.1,
    capBDrainRate: 0.26,
    capGreenThreshold: 0.7,
    sealHoldDuration: 1.15,
  },
  {
    id: 3,
    code: 'BH-03',
    title: 'SPLIT CAPACITOR BAY',
    briefing: 'Mid breakers auto-trip & steam surges. Use Ghost Bus to hold vent!',
    dualCapacitor: true,
    ghostEnabled: true,
    switches: [
      { id: 'A1', label: 'A1', rail: 'upper', slot: 0, initialOn: false, requirement: 'ON', autoTripSeconds: 0 },
      { id: 'A2', label: 'A2', rail: 'upper', slot: 1, initialOn: true, requirement: 'OFF', autoTripSeconds: 0 },
      { id: 'B1', label: 'B1', rail: 'mid', slot: 0, initialOn: false, requirement: 'ON', autoTripSeconds: 3.8 },
      { id: 'B2', label: 'B2', rail: 'mid', slot: 1, initialOn: false, requirement: 'ON', autoTripSeconds: 3.8 },
    ],
    valveInitial: 0.14,
    safeMin: 0.44,
    safeMax: 0.70,
    pressureDrift: 0.15,
    driftFlipAt: null,
    capAChargeRate: 0.95,
    capADrainRate: 0.26,
    capBChargeRate: 1.0,
    capBDrainRate: 0.30,
    capGreenThreshold: 0.7,
    sealHoldDuration: 1.3,
  },
  {
    id: 4,
    code: 'BH-04',
    title: 'REACTOR CORE LOCK',
    briefing: 'Dual Bus relay + reversing steam surge. Cooperate with Ghost Bus!',
    dualCapacitor: true,
    ghostEnabled: true,
    switches: [
      { id: 'A1', label: 'A1', rail: 'upper', slot: 0, initialOn: false, requirement: 'DUAL', autoTripSeconds: 0 },
      { id: 'A2', label: 'A2', rail: 'upper', slot: 1, initialOn: false, requirement: 'ON', autoTripSeconds: 0 },
      { id: 'B1', label: 'B1', rail: 'mid', slot: 0, initialOn: false, requirement: 'ON', autoTripSeconds: 3.4 },
      { id: 'B2', label: 'B2', rail: 'mid', slot: 1, initialOn: true, requirement: 'OFF', autoTripSeconds: 0 },
    ],
    valveInitial: 0.18,
    safeMin: 0.38,
    safeMax: 0.62,
    pressureDrift: 0.17,
    driftFlipAt: 5.0,
    capAChargeRate: 0.9,
    capADrainRate: 0.28,
    capBChargeRate: 0.95,
    capBDrainRate: 0.32,
    capGreenThreshold: 0.72,
    sealHoldDuration: 1.35,
  },
];

export const HUD_LAYOUT: HudLayout = {
  muteButton: { x: 596, y: 16, w: 100, h: 48 },
  gaugeCenter: { cx: 360, cy: 248, r: 146 },
  switches: [
    // Upper rail: A1, A2
    { x: 64, y: 534, w: 268, h: 102 },
    { x: 388, y: 534, w: 268, h: 102 },
    // Mid rail: B1, B2
    { x: 64, y: 658, w: 268, h: 102 },
    { x: 388, y: 658, w: 268, h: 102 },
  ],
  valveTrack: { x: 76, y: 884, w: 568, h: 32 },
  valveHitArea: { x: 42, y: 834, w: 636, h: 128 },
  sealButton: { cx: 360, cy: 1106, r: 92 },
  primaryActionButton: { x: 140, y: 780, w: 440, h: 92 },
  secondaryActionButton: { x: 190, y: 896, w: 340, h: 68 },
};

export function pointInRect(x: number, y: number, rect: Rect): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function pointInCircle(x: number, y: number, cx: number, cy: number, r: number): boolean {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

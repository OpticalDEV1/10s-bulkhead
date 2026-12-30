export const LOGICAL_WIDTH = 720;
export const LOGICAL_HEIGHT = 1280;

export const ROUND_DURATION = 10.0;
export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.1;

export const VERSION_STAMP = 'Version : 0.1.0 | OpticalDEV';

export type GameState = 'TITLE' | 'PLAYING' | 'SEALED' | 'BLOWOUT';

export type SwitchRequirement = 'ON' | 'OFF' | 'DUAL';

export interface SwitchConfig {
  id: string;
  label: string;
  rail: 'upper' | 'mid';
  slot: 0 | 1;
  initialOn: boolean;
  requirement: SwitchRequirement;
  /** Optional auto-trip timer in seconds (spring-loaded breaker). 0 = latching. */
  autoTripSeconds: number;
}

export interface BulkheadConfig {
  id: number;
  code: string;
  title: string;
  briefing: string;
  dualCapacitor: boolean;
  ghostEnabled: boolean;
  switches: SwitchConfig[];
  valveInitial: number; // 0..1
  safeMin: number; // 0..1
  safeMax: number; // 0..1
  /** Base boiler pressure drift per second when valve is unheld. */
  pressureDrift: number;
  /** Optional drift reversal timestamp (seconds into round). */
  driftFlipAt: number | null;
  /** Capacitor charge/drain rates per second (0..1 scale). */
  capAChargeRate: number;
  capADrainRate: number;
  capBChargeRate: number;
  capBDrainRate: number;
  /** Minimum capacitor charge (0..1) required to be inside the green zone. */
  capGreenThreshold: number;
  /** Seconds the player must hold SEAL once capacitors are green. */
  sealHoldDuration: number;
}

export type GhostEventType =
  | 'switch_toggle'
  | 'valve_start'
  | 'valve_move'
  | 'valve_end'
  | 'seal_start'
  | 'seal_end';

export interface GhostEvent {
  /** Timestamp in seconds from round start [0, ROUND_DURATION]. */
  time: number;
  type: GhostEventType;
  /** Switch index for switch_toggle events. */
  switchIndex?: number;
  /** Normalized valve position [0, 1] for valve events. */
  valveValue?: number;
  /** Logical canvas coordinates for ghost cursor visualization. */
  x?: number;
  y?: number;
}

export interface GhostRecording {
  events: GhostEvent[];
  duration: number;
  sourceBulkheadId: number;
  loopNumber: number;
}

export interface SwitchRuntime {
  config: SwitchConfig;
  liveOn: boolean;
  ghostOn: boolean;
  /** Seconds remaining before a spring breaker trips back OFF. */
  tripTimer: number;
  /** Visual pulse timer (seconds) when toggled. */
  flashTimer: number;
  /** Visual pulse timer (seconds) when ghost toggles it. */
  ghostFlashTimer: number;
}

export interface SteamParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  age: number;
  maxAge: number;
}

export interface GhostVisualState {
  active: boolean;
  finished: boolean;
  valveActive: boolean;
  valveValue: number;
  sealHolding: boolean;
  cursorX: number;
  cursorY: number;
  cursorVisible: boolean;
  pulseAlpha: number;
}

export interface EngineCallbacks {
  onRelayClick?: (isGhost: boolean, energized: boolean) => void;
  onValveMove?: (intensity: number) => void;
  onHeartbeatTick?: (timeRemaining: number) => void;
  onSealHoldTick?: (progress: number) => void;
  onSealDenied?: () => void;
  onSealed?: () => void;
  onBlowout?: () => void;
  onButtonClick?: () => void;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Circle {
  cx: number;
  cy: number;
  r: number;
}

export interface HudLayout {
  muteButton: Rect;
  gaugeCenter: { cx: number; cy: number; r: number };
  switches: Rect[];
  valveTrack: Rect;
  valveHitArea: Rect;
  sealButton: Circle;
  primaryActionButton: Rect;
  secondaryActionButton: Rect;
}

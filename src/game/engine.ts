import { GhostPlayer, GhostRecorder } from './ghost';
import { BULKHEAD_LEVELS, HUD_LAYOUT, clamp, pointInCircle, pointInRect } from './levels';
import {
  FIXED_DT,
  MAX_FRAME_DT,
  ROUND_DURATION,
  type BulkheadConfig,
  type EngineCallbacks,
  type GameState,
  type GhostEvent,
  type GhostRecording,
  type GhostVisualState,
  type SteamParticle,
  type SwitchRuntime,
} from './types';

export interface PointerInput {
  pointerId: number;
  x: number;
  y: number;
}

export class BulkheadEngine {
  public state: GameState = 'TITLE';
  public levelIndex = 0;
  public loopCount = 0;

  public elapsedTime = 0;
  public timeRemaining = ROUND_DURATION;
  public totalRuntime = 0;

  public switches: SwitchRuntime[] = [];
  public valvePosition = 0.5;
  public capA = 0;
  public capB = 0;
  public sealProgress = 0;

  public liveDraggingValve = false;
  public liveHoldingSeal = false;
  public activeValvePointerId: number | null = null;
  public activeSealPointerId: number | null = null;

  public ghostVisual: GhostVisualState = {
    active: false,
    finished: false,
    valveActive: false,
    valveValue: 0.5,
    sealHolding: false,
    cursorX: 360,
    cursorY: 640,
    cursorVisible: false,
    pulseAlpha: 0,
  };

  public lastSealedTimeRemaining = 0;
  public lastRecordedEventCount = 0;
  public blowoutReason = '';
  public doorCloseAnim = 0; // 0 = open, 1 = slammed shut
  public screenShake = 0;
  public steamParticles: SteamParticle[] = [];

  private readonly recorder = new GhostRecorder();
  private readonly ghostPlayer = new GhostPlayer();
  private readonly callbacks: EngineCallbacks;

  private accumulator = 0;
  private lastHeartbeatSecond = 4;
  private steamSpawnTimer = 0;
  private lastValveAudioPos = 0.5;
  private rngState = 0x51a94d13;

  constructor(callbacks: EngineCallbacks = {}) {
    this.callbacks = callbacks;
    this.loadLevelState(0, false);
  }

  public get currentLevel(): BulkheadConfig {
    return BULKHEAD_LEVELS[this.levelIndex] ?? BULKHEAD_LEVELS[0];
  }

  public get totalLevels(): number {
    return BULKHEAD_LEVELS.length;
  }

  public isFinalLevel(): boolean {
    return this.levelIndex >= BULKHEAD_LEVELS.length - 1;
  }

  public getGhostRecording(): GhostRecording | null {
    return this.ghostPlayer.getRecording();
  }

  public setGhostRecording(recording: GhostRecording | null): void {
    this.ghostPlayer.load(recording);
  }

  public clearGhostRecording(): void {
    this.ghostPlayer.load(null);
    this.ghostVisual.active = false;
    this.ghostVisual.finished = true;
    this.ghostVisual.cursorVisible = false;
  }

  public startGame(levelIdx = 0): void {
    this.levelIndex = clamp(levelIdx, 0, BULKHEAD_LEVELS.length - 1);
    this.loopCount = 0;
    this.clearGhostRecording();
    this.startRound();
  }

  public startRound(): void {
    this.loopCount += 1;
    this.loadLevelState(this.levelIndex, true);
    this.state = 'PLAYING';
  }

  public nextLevel(): void {
    if (this.isFinalLevel()) {
      this.startGame(0);
      return;
    }
    this.levelIndex += 1;
    this.startRound();
  }

  public retryLevel(resetGhost = false): void {
    if (resetGhost) {
      this.clearGhostRecording();
    }
    this.startRound();
  }

  private loadLevelState(idx: number, beginRecording: boolean): void {
    const level = BULKHEAD_LEVELS[idx];
    this.elapsedTime = 0;
    this.timeRemaining = ROUND_DURATION;
    this.accumulator = 0;
    this.lastHeartbeatSecond = 4;
    this.doorCloseAnim = 0;
    this.screenShake = 0;
    this.blowoutReason = '';

    this.switches = level.switches.map((cfg) => ({
      config: cfg,
      liveOn: cfg.initialOn,
      ghostOn: false,
      tripTimer: cfg.initialOn && cfg.autoTripSeconds > 0 ? cfg.autoTripSeconds : 0,
      flashTimer: 0,
      ghostFlashTimer: 0,
    }));

    this.valvePosition = level.valveInitial;
    this.lastValveAudioPos = level.valveInitial;
    this.capA = 0;
    this.capB = 0;
    this.sealProgress = 0;
    this.liveDraggingValve = false;
    this.liveHoldingSeal = false;
    this.activeValvePointerId = null;
    this.activeSealPointerId = null;

    this.ghostPlayer.reset();
    const ghostActive = level.ghostEnabled && this.ghostPlayer.hasRecording();

    this.ghostVisual = {
      active: ghostActive,
      finished: !ghostActive,
      valveActive: false,
      valveValue: level.valveInitial,
      sealHolding: false,
      cursorX: 360,
      cursorY: 640,
      cursorVisible: false,
      pulseAlpha: 0,
    };

    if (beginRecording) {
      this.recorder.start();
    } else {
      this.recorder.stop();
    }
  }

  /**
   * Advances simulation using fixed timestep with clamped frame dt.
   */
  public advanceFrame(frameDt: number): void {
    const clampedDt = clamp(Number.isFinite(frameDt) ? frameDt : 0, 0, MAX_FRAME_DT);
    this.accumulator += clampedDt;

    while (this.accumulator >= FIXED_DT) {
      this.stepFixed(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }
  }

  /**
   * Executes one deterministic fixed-timestep tick (1/60s).
   */
  public stepFixed(dt: number): void {
    this.totalRuntime += dt;

    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 24);
    }

    this.updateSteamParticles(dt);

    if (this.state === 'SEALED') {
      this.doorCloseAnim = clamp(this.doorCloseAnim + dt * 4.5, 0, 1);
      return;
    }

    if (this.state === 'BLOWOUT') {
      this.spawnAmbientSteam(dt, true);
      return;
    }

    if (this.state !== 'PLAYING') {
      this.spawnAmbientSteam(dt, false);
      return;
    }

    const level = this.currentLevel;

    // 1. Advance 10-second clock
    this.elapsedTime = Math.min(ROUND_DURATION, this.elapsedTime + dt);
    this.timeRemaining = Math.max(0, ROUND_DURATION - this.elapsedTime);

    // Heartbeat warning ticks at 3.0, 2.0, 1.0
    if (this.timeRemaining <= 3.0 && this.timeRemaining > 0) {
      const currentWhole = Math.ceil(this.timeRemaining);
      if (currentWhole < this.lastHeartbeatSecond) {
        this.lastHeartbeatSecond = currentWhole;
        this.callbacks.onHeartbeatTick?.(this.timeRemaining);
      }
    }

    // 2. Replay due Ghost Bus events
    if (this.ghostVisual.active) {
      const dueEvents = this.ghostPlayer.collectEventsUpTo(this.elapsedTime);
      for (const ev of dueEvents) {
        this.applyGhostEvent(ev);
      }
      this.ghostVisual.finished = this.ghostPlayer.isFinished(this.elapsedTime);
      if (this.ghostVisual.pulseAlpha > 0) {
        this.ghostVisual.pulseAlpha = Math.max(0, this.ghostVisual.pulseAlpha - dt * 2.4);
      }
    }

    // 3. Update switch timers & spring auto-trip breakers
    for (const sw of this.switches) {
      if (sw.flashTimer > 0) sw.flashTimer = Math.max(0, sw.flashTimer - dt * 3.5);
      if (sw.ghostFlashTimer > 0) sw.ghostFlashTimer = Math.max(0, sw.ghostFlashTimer - dt * 2.6);

      if (sw.config.autoTripSeconds > 0 && sw.liveOn) {
        sw.tripTimer -= dt;
        if (sw.tripTimer <= 0) {
          sw.liveOn = false;
          sw.tripTimer = 0;
          sw.flashTimer = 0.7;
          this.callbacks.onRelayClick?.(false, false);
        }
      }
    }

    // 4. Update steam valve position (live thumb > ghost bus clamp > boiler drift)
    const driftDirection =
      level.driftFlipAt !== null && this.elapsedTime >= level.driftFlipAt ? -1 : 1;
    const effectiveDrift = level.pressureDrift * driftDirection;

    if (!this.liveDraggingValve) {
      if (this.ghostVisual.active && this.ghostVisual.valveActive) {
        // Ghost bus holds/pulls the steam valve pneumatically toward its recorded rail position
        const delta = this.ghostVisual.valveValue - this.valvePosition;
        const pullSpeed = 5.5;
        this.valvePosition = clamp(
          this.valvePosition + delta * Math.min(1, pullSpeed * dt) + effectiveDrift * 0.12 * dt,
          0,
          1,
        );
      } else {
        this.valvePosition = clamp(this.valvePosition + effectiveDrift * dt, 0, 1);
      }
    }

    // 5. Evaluate power routing & pressure safe band
    const powerMatched = this.isPowerRoutingMatched();
    const pressureInBand = this.isPressureInSafeBand();
    const ghostInBand =
      this.ghostVisual.active &&
      this.ghostVisual.valveActive &&
      this.ghostVisual.valveValue >= level.safeMin &&
      this.ghostVisual.valveValue <= level.safeMax;

    if (level.dualCapacitor) {
      // CAP-A tracks Power Routing; CAP-B tracks Steam Vent stability
      if (powerMatched) {
        const dualBonus = this.hasGhostSwitchBoost() ? 1.35 : 1.0;
        this.capA = clamp(this.capA + level.capAChargeRate * dualBonus * dt, 0, 1);
      } else {
        this.capA = clamp(this.capA - level.capADrainRate * dt, 0, 1);
      }

      if (pressureInBand) {
        const ventBonus = ghostInBand ? 1.45 : 1.0;
        this.capB = clamp(this.capB + level.capBChargeRate * ventBonus * dt, 0, 1);
      } else {
        this.capB = clamp(this.capB - level.capBDrainRate * dt, 0, 1);
      }
    } else {
      // Single-capacitor Bulkhead 01: CAP-A charges when both power & valve are aligned
      if (powerMatched && pressureInBand) {
        this.capA = clamp(this.capA + level.capAChargeRate * dt, 0, 1);
      } else {
        this.capA = clamp(this.capA - level.capADrainRate * dt, 0, 1);
      }
      this.capB = this.capA;
    }

    // 6. Evaluate SEAL lock hold
    const readyToSeal = this.isReadyToSeal();
    if (this.liveHoldingSeal && readyToSeal) {
      this.sealProgress = clamp(this.sealProgress + dt / level.sealHoldDuration, 0, 1);
      this.screenShake = Math.max(this.screenShake, 2.2);
      this.callbacks.onSealHoldTick?.(this.sealProgress);

      if (this.sealProgress >= 1) {
        this.completeSeal();
        return;
      }
    } else {
      this.sealProgress = clamp(this.sealProgress - dt * 1.4, 0, 1);
    }

    // 7. Ambient steam venting visual feedback
    this.spawnAmbientSteam(dt, !pressureInBand || this.timeRemaining <= 3.0);

    // 8. Check 0.0s blowout
    if (this.timeRemaining <= 0) {
      this.triggerBlowout();
    }
  }

  private applyGhostEvent(ev: GhostEvent): void {
    if (ev.x !== undefined && ev.y !== undefined) {
      this.ghostVisual.cursorX = ev.x;
      this.ghostVisual.cursorY = ev.y;
      this.ghostVisual.cursorVisible = true;
      this.ghostVisual.pulseAlpha = 1;
    }

    switch (ev.type) {
      case 'switch_toggle': {
        if (ev.switchIndex !== undefined && this.switches[ev.switchIndex]) {
          const sw = this.switches[ev.switchIndex];
          sw.ghostOn = !sw.ghostOn;
          sw.ghostFlashTimer = 1.0;
          // If it's a spring breaker and ghost energizes it, re-prime its timer
          if (sw.config.autoTripSeconds > 0 && sw.ghostOn) {
            sw.liveOn = true;
            sw.tripTimer = sw.config.autoTripSeconds;
          }
          this.callbacks.onRelayClick?.(true, sw.ghostOn);
        }
        break;
      }
      case 'valve_start':
      case 'valve_move': {
        if (ev.valveValue !== undefined) {
          this.ghostVisual.valveActive = true;
          this.ghostVisual.valveValue = clamp(ev.valveValue, 0, 1);
        }
        break;
      }
      case 'valve_end': {
        if (ev.valveValue !== undefined) {
          this.ghostVisual.valveValue = clamp(ev.valveValue, 0, 1);
        }
        this.ghostVisual.valveActive = false;
        break;
      }
      case 'seal_start': {
        this.ghostVisual.sealHolding = true;
        break;
      }
      case 'seal_end': {
        this.ghostVisual.sealHolding = false;
        break;
      }
    }
  }

  public isSwitchSatisfied(sw: SwitchRuntime): boolean {
    switch (sw.config.requirement) {
      case 'ON':
        return sw.liveOn || sw.ghostOn;
      case 'OFF':
        return !sw.liveOn;
      case 'DUAL':
        // On DUAL switches, live + ghost bus both energizing satisfies immediately;
        // if no ghost bus is active yet, live alone can charge slowly only after ghost is recorded.
        return sw.liveOn && (sw.ghostOn || !this.ghostVisual.active);
    }
  }

  public isPowerRoutingMatched(): boolean {
    return this.switches.every((sw) => this.isSwitchSatisfied(sw));
  }

  private hasGhostSwitchBoost(): boolean {
    return this.switches.some(
      (sw) => (sw.config.requirement === 'ON' || sw.config.requirement === 'DUAL') && sw.ghostOn,
    );
  }

  public isPressureInSafeBand(): boolean {
    const level = this.currentLevel;
    return this.valvePosition >= level.safeMin && this.valvePosition <= level.safeMax;
  }

  public isCapAGreen(): boolean {
    return this.capA >= this.currentLevel.capGreenThreshold;
  }

  public isCapBGreen(): boolean {
    if (!this.currentLevel.dualCapacitor) return this.isCapAGreen();
    return this.capB >= this.currentLevel.capGreenThreshold;
  }

  public isReadyToSeal(): boolean {
    return this.isCapAGreen() && this.isCapBGreen();
  }

  private completeSeal(): void {
    this.state = 'SEALED';
    this.lastSealedTimeRemaining = this.timeRemaining;
    this.doorCloseAnim = 0;
    this.screenShake = 14;
    this.liveDraggingValve = false;
    this.liveHoldingSeal = false;

    const recording = this.recorder.finalize(this.elapsedTime, this.currentLevel.id, this.loopCount);
    this.lastRecordedEventCount = recording.events.length;
    if (recording.events.length > 0) {
      this.ghostPlayer.load(recording);
    }

    this.callbacks.onSealed?.();
  }

  private triggerBlowout(): void {
    this.state = 'BLOWOUT';
    this.timeRemaining = 0;
    this.screenShake = 20;
    this.liveDraggingValve = false;
    this.liveHoldingSeal = false;

    const missingDual = this.switches.find(
      (sw) => sw.config.requirement === 'DUAL' && this.ghostVisual.active && !sw.ghostOn,
    );
    if (missingDual) {
      this.blowoutReason = `${missingDual.config.label} NEEDS LIVE + GHOST BUS`;
    } else if (!this.isPowerRoutingMatched()) {
      this.blowoutReason = 'POWER BUS MISALIGNED';
    } else if (!this.isPressureInSafeBand()) {
      this.blowoutReason = 'STEAM PRESSURE OUT OF SAFE BAND';
    } else if (!this.isCapAGreen()) {
      this.blowoutReason = 'CAP-A CHARGE BELOW GREEN ZONE';
    } else if (this.currentLevel.dualCapacitor && !this.isCapBGreen()) {
      this.blowoutReason = 'CAP-B VENT CHARGE BELOW GREEN ZONE';
    } else {
      this.blowoutReason = 'HATCH SEAL INCOMPLETE AT 0.0s';
    }

    // Save this 10-second loop so the player's next retry gets an updated Ghost Bus!
    const recording = this.recorder.finalize(ROUND_DURATION, this.currentLevel.id, this.loopCount);
    this.lastRecordedEventCount = recording.events.length;
    if (recording.events.length > 0) {
      this.ghostPlayer.load(recording);
    }

    // Burst of blowout steam puffs
    for (let i = 0; i < 18; i++) {
      this.spawnSteamPuff(120 + this.nextRandom() * 480, 840 + this.nextRandom() * 110, 1.8);
    }

    this.callbacks.onBlowout?.();
  }

  // --- Pointer Event Handlers (Logical 720x1280 coordinates) ---

  public handlePointerDown(input: PointerInput): boolean {
    const { x, y, pointerId } = input;

    if (this.state === 'TITLE') {
      if (pointInRect(x, y, HUD_LAYOUT.primaryActionButton)) {
        this.callbacks.onButtonClick?.();
        this.startGame(0);
        return true;
      }
      return false;
    }

    if (this.state === 'SEALED') {
      if (pointInRect(x, y, HUD_LAYOUT.primaryActionButton)) {
        this.callbacks.onButtonClick?.();
        this.nextLevel();
        return true;
      }
      if (pointInRect(x, y, HUD_LAYOUT.secondaryActionButton)) {
        this.callbacks.onButtonClick?.();
        this.retryLevel(false);
        return true;
      }
      return false;
    }

    if (this.state === 'BLOWOUT') {
      if (pointInRect(x, y, HUD_LAYOUT.primaryActionButton)) {
        this.callbacks.onButtonClick?.();
        this.retryLevel(false);
        return true;
      }
      if (pointInRect(x, y, HUD_LAYOUT.secondaryActionButton)) {
        this.callbacks.onButtonClick?.();
        this.retryLevel(true);
        return true;
      }
      return false;
    }

    // PLAYING state controls
    // 1. Power Switches (Tap)
    for (let i = 0; i < HUD_LAYOUT.switches.length; i++) {
      const rect = HUD_LAYOUT.switches[i];
      if (pointInRect(x, y, rect)) {
        this.toggleSwitch(i, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5);
        return true;
      }
    }

    // 2. Steam Vent Valve (Drag)
    if (pointInRect(x, y, HUD_LAYOUT.valveHitArea)) {
      this.activeValvePointerId = pointerId;
      this.liveDraggingValve = true;
      const val = this.xToValveValue(x);
      this.valvePosition = val;
      this.lastValveAudioPos = val;
      this.recorder.recordValveEvent(
        this.elapsedTime,
        'valve_start',
        val,
        x,
        HUD_LAYOUT.valveTrack.y + HUD_LAYOUT.valveTrack.h * 0.5,
      );
      this.callbacks.onValveMove?.(0.35);
      this.spawnSteamPuff(x, HUD_LAYOUT.valveTrack.y, 0.8);
      return true;
    }

    // 3. Large Red SEAL Button (Hold)
    const { cx, cy, r } = HUD_LAYOUT.sealButton;
    if (pointInCircle(x, y, cx, cy, r + 14)) {
      this.activeSealPointerId = pointerId;
      this.liveHoldingSeal = true;
      this.recorder.recordSealEvent(this.elapsedTime, 'seal_start', cx, cy);
      if (!this.isReadyToSeal()) {
        this.screenShake = Math.max(this.screenShake, 4.5);
        this.callbacks.onSealDenied?.();
      } else {
        this.callbacks.onButtonClick?.();
      }
      return true;
    }

    return false;
  }

  public handlePointerMove(input: PointerInput): void {
    if (this.state !== 'PLAYING') return;

    if (this.liveDraggingValve && this.activeValvePointerId === input.pointerId) {
      const val = this.xToValveValue(input.x);
      const delta = Math.abs(val - this.lastValveAudioPos);
      this.valvePosition = val;
      this.recorder.recordValveEvent(
        this.elapsedTime,
        'valve_move',
        val,
        clamp(input.x, HUD_LAYOUT.valveTrack.x, HUD_LAYOUT.valveTrack.x + HUD_LAYOUT.valveTrack.w),
        HUD_LAYOUT.valveTrack.y + HUD_LAYOUT.valveTrack.h * 0.5,
      );
      if (delta > 0.035) {
        this.lastValveAudioPos = val;
        this.callbacks.onValveMove?.(clamp(delta * 4, 0.15, 0.85));
        this.spawnSteamPuff(
          HUD_LAYOUT.valveTrack.x + val * HUD_LAYOUT.valveTrack.w,
          HUD_LAYOUT.valveTrack.y - 4,
          0.75,
        );
      }
    }
  }

  public handlePointerUp(pointerId: number): void {
    if (this.liveDraggingValve && this.activeValvePointerId === pointerId) {
      const x = HUD_LAYOUT.valveTrack.x + this.valvePosition * HUD_LAYOUT.valveTrack.w;
      const y = HUD_LAYOUT.valveTrack.y + HUD_LAYOUT.valveTrack.h * 0.5;
      if (this.state === 'PLAYING') {
        this.recorder.recordValveEvent(this.elapsedTime, 'valve_end', this.valvePosition, x, y);
      }
      this.liveDraggingValve = false;
      this.activeValvePointerId = null;
    }

    if (this.liveHoldingSeal && this.activeSealPointerId === pointerId) {
      const { cx, cy } = HUD_LAYOUT.sealButton;
      if (this.state === 'PLAYING') {
        this.recorder.recordSealEvent(this.elapsedTime, 'seal_end', cx, cy);
      }
      this.liveHoldingSeal = false;
      this.activeSealPointerId = null;
    }
  }

  public toggleSwitch(index: number, x?: number, y?: number): void {
    if (this.state !== 'PLAYING') return;
    const sw = this.switches[index];
    if (!sw) return;

    sw.liveOn = !sw.liveOn;
    sw.flashTimer = 1.0;
    if (sw.config.autoTripSeconds > 0) {
      sw.tripTimer = sw.liveOn ? sw.config.autoTripSeconds : 0;
    }

    const rect = HUD_LAYOUT.switches[index];
    const px = x ?? rect.x + rect.w * 0.5;
    const py = y ?? rect.y + rect.h * 0.5;

    this.recorder.recordSwitchToggle(this.elapsedTime, index, px, py);
    this.callbacks.onRelayClick?.(false, sw.liveOn);
  }

  public xToValveValue(x: number): number {
    const track = HUD_LAYOUT.valveTrack;
    return clamp((x - track.x) / track.w, 0, 1);
  }

  private spawnAmbientSteam(dt: number, intense: boolean): void {
    this.steamSpawnTimer -= dt;
    const interval = intense ? 0.12 : 0.34;
    if (this.steamSpawnTimer <= 0) {
      this.steamSpawnTimer = interval;
      const fromLeft = this.nextRandom() > 0.5;
      const ventX = fromLeft ? 98 : 622;
      const ventY = 235 + (this.nextRandom() - 0.5) * 32;
      this.spawnSteamPuff(ventX, ventY, intense ? 1.15 : 0.65);
    }
  }

  private spawnSteamPuff(x: number, y: number, strength: number): void {
    if (this.steamParticles.length >= 48) {
      this.steamParticles.shift();
    }
    this.steamParticles.push({
      x,
      y,
      vx: (this.nextRandom() - 0.5) * 38 * strength,
      vy: (-26 - this.nextRandom() * 34) * strength,
      radius: 8 + this.nextRandom() * 10 * strength,
      alpha: 0.24 * clamp(strength, 0.5, 1.5),
      age: 0,
      maxAge: 0.7 + this.nextRandom() * 0.6,
    });
  }

  private updateSteamParticles(dt: number): void {
    for (let i = this.steamParticles.length - 1; i >= 0; i--) {
      const p = this.steamParticles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.steamParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.radius += 16 * dt;
    }
  }

  private nextRandom(): number {
    // Deterministic xorshift32 for reproducible simulation
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 0xffffffff;
  }
}

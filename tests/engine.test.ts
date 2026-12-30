import { describe, expect, it, vi } from 'vitest';
import { BulkheadEngine } from '../src/game/engine';
import { GhostRecorder } from '../src/game/ghost';
import { HUD_LAYOUT } from '../src/game/levels';
import { FIXED_DT, MAX_FRAME_DT, ROUND_DURATION } from '../src/game/types';

function stepSeconds(engine: BulkheadEngine, seconds: number): void {
  const ticks = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < ticks; i++) {
    engine.stepFixed(FIXED_DT);
  }
}

describe('BulkheadEngine', () => {
  it('clamps huge frame dt values to preserve fixed-timestep stability', () => {
    const engine = new BulkheadEngine();
    engine.startGame(0);

    engine.advanceFrame(5.0); // Simulates a backgrounded browser tab
    expect(engine.elapsedTime).toBeLessThanOrEqual(MAX_FRAME_DT + 1e-6);
    expect(engine.state).toBe('PLAYING');
  });

  it('triggers heartbeat ticks at <= 3.0s and blowout at 0.0s', () => {
    const onHeartbeatTick = vi.fn();
    const onBlowout = vi.fn();

    const engine = new BulkheadEngine({ onHeartbeatTick, onBlowout });
    engine.startGame(0);
    // Record at least one action so blowout saves a ghost tape
    engine.toggleSwitch(0);

    stepSeconds(engine, ROUND_DURATION + 0.1);

    expect(engine.state).toBe('BLOWOUT');
    expect(engine.timeRemaining).toBe(0);
    expect(onHeartbeatTick).toHaveBeenCalledTimes(3);
    expect(onBlowout).toHaveBeenCalledTimes(1);
    expect(engine.getGhostRecording()).not.toBeNull();
  });

  it('completes Bulkhead 01 via switch taps, valve drag, and SEAL hold and records a Ghost Tape', () => {
    const onSealed = vi.fn();
    const onRelayClick = vi.fn();

    const engine = new BulkheadEngine({ onSealed, onRelayClick });
    // Start via title CTA pointer click
    const btn = HUD_LAYOUT.primaryActionButton;
    engine.handlePointerDown({ pointerId: 1, x: btn.x + 20, y: btn.y + 20 });
    expect(engine.state).toBe('PLAYING');

    // Bulkhead 01 targets: A1=ON (init OFF), A2=OFF (init ON), B1=ON (init OFF), B2=OFF (init OFF)
    engine.toggleSwitch(0);
    engine.toggleSwitch(1);
    engine.toggleSwitch(2);
    expect(engine.isPowerRoutingMatched()).toBe(true);
    expect(onRelayClick).toHaveBeenCalledTimes(3);

    // Drag steam valve into safe band [0.38, 0.72] -> center ~0.55
    const track = HUD_LAYOUT.valveTrack;
    const midX = track.x + track.w * 0.55;
    const midY = track.y + track.h * 0.5;
    engine.handlePointerDown({ pointerId: 2, x: midX, y: midY });
    expect(engine.isPressureInSafeBand()).toBe(true);

    // Charge primary capacitor
    stepSeconds(engine, 0.8);
    expect(engine.isReadyToSeal()).toBe(true);

    // Release valve and hold SEAL button for 1.0s
    engine.handlePointerUp(2);
    const seal = HUD_LAYOUT.sealButton;
    engine.handlePointerDown({ pointerId: 3, x: seal.cx, y: seal.cy });
    stepSeconds(engine, 1.15);

    expect(engine.state).toBe('SEALED');
    expect(onSealed).toHaveBeenCalledTimes(1);
    expect(engine.lastSealedTimeRemaining).toBeGreaterThan(7.0);
    expect(engine.getGhostRecording()).not.toBeNull();
    expect(engine.lastRecordedEventCount).toBeGreaterThanOrEqual(5);
  });

  it('replays Ghost Bus on Bulkhead 02+ to hold steam pressure and energize switches cooperatively', () => {
    const engine = new BulkheadEngine();
    engine.startGame(1); // Bulkhead 02 (dualCapacitor + ghostEnabled)

    // Preload a recorded Ghost Bus tape that holds the valve at 0.48 (inside BH-02 safe band [0.32, 0.62])
    // and toggles switch A1 ON at t=0.2s
    const recorder = new GhostRecorder();
    recorder.start();
    recorder.recordSwitchToggle(0.2, 0, 198, 585);
    recorder.recordValveEvent(0.1, 'valve_start', 0.48, 350, 900);
    recorder.recordValveEvent(9.5, 'valve_end', 0.48, 350, 900);
    engine.setGhostRecording(recorder.finalize(9.5, 2, 1));

    engine.startRound();
    expect(engine.ghostVisual.active).toBe(true);

    // Live player only toggles A2, B1 (to OFF), B2 — leaving A1 to the Ghost Bus and valve to Ghost Bus!
    engine.toggleSwitch(1); // A2 -> ON
    engine.toggleSwitch(2); // B1 -> OFF
    engine.toggleSwitch(3); // B2 -> ON

    stepSeconds(engine, 2.2);

    // Ghost Bus energized A1 and pulled/clamped the steam valve inside [0.32, 0.62]
    expect(engine.switches[0].ghostOn).toBe(true);
    expect(engine.isPowerRoutingMatched()).toBe(true);
    expect(engine.isPressureInSafeBand()).toBe(true);
    expect(engine.isCapAGreen()).toBe(true);
    expect(engine.isCapBGreen()).toBe(true);

    // Hold SEAL while Ghost Bus keeps pressure steady against boiler drain
    const seal = HUD_LAYOUT.sealButton;
    engine.handlePointerDown({ pointerId: 10, x: seal.cx, y: seal.cy });
    stepSeconds(engine, 1.3);

    expect(engine.state).toBe('SEALED');
  });

  it('supports spring breakers and drift reversal on Bulkhead 04 and allows clearing ghost on retry', () => {
    const engine = new BulkheadEngine();
    engine.startGame(3); // Bulkhead 04

    // Switch B1 (index 2) is a spring breaker (3.4s auto-trip)
    engine.toggleSwitch(2);
    expect(engine.switches[2].liveOn).toBe(true);
    stepSeconds(engine, 3.6);
    expect(engine.switches[2].liveOn).toBe(false);

    // Verify retryLevel(true) clears ghost recording
    const recorder = new GhostRecorder();
    recorder.start();
    recorder.recordSwitchToggle(0.1, 0, 198, 585);
    engine.setGhostRecording(recorder.finalize(1.0, 4, 1));
    expect(engine.getGhostRecording()).not.toBeNull();

    engine.retryLevel(true);
    expect(engine.getGhostRecording()).toBeNull();
    expect(engine.ghostVisual.active).toBe(false);
  });
});

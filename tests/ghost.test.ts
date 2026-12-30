import { describe, expect, it } from 'vitest';
import { GhostPlayer, GhostRecorder } from '../src/game/ghost';
import { ROUND_DURATION } from '../src/game/types';

describe('GhostRecorder & GhostPlayer', () => {
  it('records, clamps timestamps, and sorts events chronologically on finalize', () => {
    const recorder = new GhostRecorder();
    recorder.start();

    recorder.recordSwitchToggle(2.5, 1, 520, 580);
    recorder.recordValveEvent(-0.5, 'valve_start', 1.4, 600, 900);
    recorder.recordSealEvent(12.2, 'seal_start', 360, 1106);

    const tape = recorder.finalize(11.0, 1, 1);

    expect(tape.duration).toBe(ROUND_DURATION);
    expect(tape.events).toHaveLength(3);
    expect(tape.events[0].type).toBe('valve_start');
    expect(tape.events[0].time).toBe(0);
    expect(tape.events[0].valveValue).toBe(1);

    expect(tape.events[1].type).toBe('switch_toggle');
    expect(tape.events[1].time).toBe(2.5);
    expect(tape.events[1].switchIndex).toBe(1);

    expect(tape.events[2].type).toBe('seal_start');
    expect(tape.events[2].time).toBe(ROUND_DURATION);
  });

  it('throttles micro valve_move jitter while keeping start and end events', () => {
    const recorder = new GhostRecorder();
    recorder.start();

    recorder.recordValveEvent(1.0, 'valve_start', 0.2, 200, 900);
    recorder.recordValveEvent(1.005, 'valve_move', 0.202, 201, 900); // dropped
    recorder.recordValveEvent(1.05, 'valve_move', 0.5, 360, 900); // kept
    recorder.recordValveEvent(1.06, 'valve_end', 0.5, 360, 900); // kept

    const tape = recorder.finalize(5.0, 1, 1);
    expect(tape.events.map((e) => e.type)).toEqual(['valve_start', 'valve_move', 'valve_end']);
  });

  it('replays events deterministically once per timestamp and resets cleanly', () => {
    const recorder = new GhostRecorder();
    recorder.start();
    recorder.recordSwitchToggle(0.5, 0, 200, 580);
    recorder.recordSwitchToggle(1.2, 2, 200, 700);
    recorder.recordSealEvent(3.0, 'seal_start', 360, 1106);

    const tape = recorder.finalize(4.0, 1, 1);
    const player = new GhostPlayer();
    player.load(tape);

    expect(player.hasRecording()).toBe(true);
    expect(player.collectEventsUpTo(0.4)).toHaveLength(0);
    expect(player.collectEventsUpTo(0.5)).toHaveLength(1);
    expect(player.collectEventsUpTo(0.8)).toHaveLength(0);
    expect(player.collectEventsUpTo(1.5)).toHaveLength(1);
    expect(player.isFinished(1.5)).toBe(false);

    expect(player.collectEventsUpTo(3.2)).toHaveLength(1);
    expect(player.isFinished(4.5)).toBe(true);

    player.reset();
    expect(player.collectEventsUpTo(10.0)).toHaveLength(3);
  });
});

import { clamp } from './levels';
import { ROUND_DURATION, type GhostEvent, type GhostEventType, type GhostRecording } from './types';

const VALVE_RECORD_MIN_DELTA = 0.012;
const VALVE_RECORD_MIN_INTERVAL = 0.03;

/**
 * Records timestamped player pointer actions across a 10-second loop.
 */
export class GhostRecorder {
  private events: GhostEvent[] = [];
  private lastValveTime = -1;
  private lastValveValue = -1;
  private recording = false;

  public start(): void {
    this.events = [];
    this.lastValveTime = -1;
    this.lastValveValue = -1;
    this.recording = true;
  }

  public stop(): void {
    this.recording = false;
  }

  public isRecording(): boolean {
    return this.recording;
  }

  public recordSwitchToggle(time: number, switchIndex: number, x: number, y: number): void {
    if (!this.recording) return;
    this.events.push({
      time: clamp(time, 0, ROUND_DURATION),
      type: 'switch_toggle',
      switchIndex,
      x,
      y,
    });
  }

  public recordValveEvent(
    time: number,
    type: 'valve_start' | 'valve_move' | 'valve_end',
    valveValue: number,
    x: number,
    y: number,
  ): void {
    if (!this.recording) return;
    const clampedTime = clamp(time, 0, ROUND_DURATION);
    const clampedValue = clamp(valveValue, 0, 1);

    if (type === 'valve_move') {
      const dt = clampedTime - this.lastValveTime;
      const dv = Math.abs(clampedValue - this.lastValveValue);
      if (dt < VALVE_RECORD_MIN_INTERVAL && dv < VALVE_RECORD_MIN_DELTA) {
        return;
      }
    }

    this.lastValveTime = clampedTime;
    this.lastValveValue = clampedValue;

    this.events.push({
      time: clampedTime,
      type,
      valveValue: clampedValue,
      x,
      y,
    });
  }

  public recordSealEvent(time: number, type: 'seal_start' | 'seal_end', x: number, y: number): void {
    if (!this.recording) return;
    this.events.push({
      time: clamp(time, 0, ROUND_DURATION),
      type,
      x,
      y,
    });
  }

  public recordRaw(event: GhostEvent): void {
    if (!this.recording) return;
    this.events.push({
      ...event,
      time: clamp(event.time, 0, ROUND_DURATION),
    });
  }

  public finalize(duration: number, sourceBulkheadId: number, loopNumber: number): GhostRecording {
    this.recording = false;
    const sorted = [...this.events].sort((a, b) => a.time - b.time);
    return {
      events: sorted,
      duration: clamp(duration, 0, ROUND_DURATION),
      sourceBulkheadId,
      loopNumber,
    };
  }

  public getEventCount(): number {
    return this.events.length;
  }
}

/**
 * Deterministic playback cursor over a recorded GhostRecording.
 */
export class GhostPlayer {
  private recording: GhostRecording | null = null;
  private cursor = 0;

  public load(recording: GhostRecording | null): void {
    this.recording = recording;
    this.cursor = 0;
  }

  public reset(): void {
    this.cursor = 0;
  }

  public hasRecording(): boolean {
    return this.recording !== null && this.recording.events.length > 0;
  }

  public getRecording(): GhostRecording | null {
    return this.recording;
  }

  /**
   * Returns all events whose timestamp <= elapsedTime that have not yet been emitted.
   */
  public collectEventsUpTo(elapsedTime: number): GhostEvent[] {
    if (!this.recording) return [];
    const due: GhostEvent[] = [];
    while (this.cursor < this.recording.events.length) {
      const ev = this.recording.events[this.cursor];
      if (ev.time <= elapsedTime) {
        due.push(ev);
        this.cursor += 1;
      } else {
        break;
      }
    }
    return due;
  }

  public isFinished(elapsedTime: number): boolean {
    if (!this.recording) return true;
    return this.cursor >= this.recording.events.length && elapsedTime > this.recording.duration;
  }

  public getProgress(elapsedTime: number): number {
    if (!this.recording || this.recording.duration <= 0) return 0;
    return clamp(elapsedTime / this.recording.duration, 0, 1);
  }
}

export function isValveEventType(type: GhostEventType): boolean {
  return type === 'valve_start' || type === 'valve_move' || type === 'valve_end';
}

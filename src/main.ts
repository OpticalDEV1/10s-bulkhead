import { SoundEngine } from './game/audio';
import { BulkheadEngine } from './game/engine';
import { HUD_LAYOUT, pointInRect } from './game/levels';
import { BulkheadRenderer } from './game/renderer';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from './game/types';

function bootstrap(): void {
  const canvasEl = document.getElementById('game-canvas');
  if (!(canvasEl instanceof HTMLCanvasElement)) {
    return;
  }
  const canvas: HTMLCanvasElement = canvasEl;

  const ctxOrNull = canvas.getContext('2d');
  if (!ctxOrNull) {
    return;
  }
  const ctx: CanvasRenderingContext2D = ctxOrNull;

  const sound = new SoundEngine();
  const renderer = new BulkheadRenderer();
  const engine = new BulkheadEngine({
    onRelayClick: (isGhost, energized) => sound.playRelayClick(isGhost, energized),
    onValveMove: (intensity) => sound.playSteamHiss(intensity),
    onHeartbeatTick: (timeRemaining) => sound.playHeartbeatTick(timeRemaining),
    onSealHoldTick: (progress) => sound.playSealHoldTick(progress),
    onSealDenied: () => sound.playSealDenied(),
    onSealed: () => sound.playSealClang(),
    onBlowout: () => sound.playBlowoutThud(),
    onButtonClick: () => sound.playButtonClick(),
  });

  // Maintain 720x1280 logical resolution with crisp DPR backing store
  let dpr = 1;
  let lastViewportW = 0;
  let lastViewportH = 0;

  function resizeCanvas(): void {
    const padding = 12;
    const rawW = window.innerWidth || document.documentElement.clientWidth || LOGICAL_WIDTH;
    const rawH = window.innerHeight || document.documentElement.clientHeight || LOGICAL_HEIGHT;
    lastViewportW = rawW;
    lastViewportH = rawH;

    const availW = Math.max(180, rawW - padding);
    const availH = Math.max(240, rawH - padding);
    const aspect = LOGICAL_WIDTH / LOGICAL_HEIGHT;

    let displayW = availW;
    let displayH = displayW / aspect;
    if (displayH > availH) {
      displayH = availH;
      displayW = displayH * aspect;
    }

    canvas.style.width = `${Math.floor(displayW)}px`;
    canvas.style.height = `${Math.floor(displayH)}px`;

    dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
    const targetW = Math.round(LOGICAL_WIDTH * dpr);
    const targetH = Math.round(LOGICAL_HEIGHT * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }

  function toLogicalCoords(event: PointerEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const scaleX = LOGICAL_WIDTH / width;
    const scaleY = LOGICAL_HEIGHT / height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  canvas.addEventListener('pointerdown', (event: PointerEvent) => {
    event.preventDefault();
    sound.unlock();

    const { x, y } = toLogicalCoords(event);

    // Mute button works in every game state
    if (pointInRect(x, y, HUD_LAYOUT.muteButton)) {
      sound.toggleMute();
      return;
    }

    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }

    engine.handlePointerDown({ pointerId: event.pointerId, x, y });
  });

  canvas.addEventListener('pointermove', (event: PointerEvent) => {
    if (!engine.liveDraggingValve) return;
    event.preventDefault();
    const { x, y } = toLogicalCoords(event);
    engine.handlePointerMove({ pointerId: event.pointerId, x, y });
  });

  function onPointerRelease(event: PointerEvent): void {
    event.preventDefault();
    engine.handlePointerUp(event.pointerId);
    try {
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore if already released
    }
  }

  canvas.addEventListener('pointerup', onPointerRelease);
  canvas.addEventListener('pointercancel', onPointerRelease);

  window.addEventListener('resize', resizeCanvas);
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => resizeCanvas());
    ro.observe(document.documentElement);
  }
  resizeCanvas();

  function renderFrame(): void {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderer.render(ctx, engine, sound.isMuted());
  }

  // Paint frame 0 immediately so the bulkhead UI is visible on first tick
  renderFrame();

  let lastTimestamp = typeof performance !== 'undefined' ? performance.now() : Date.now();
  function frame(now: number): void {
    if (window.innerWidth !== lastViewportW || window.innerHeight !== lastViewportH) {
      resizeCanvas();
    }

    const dt = (now - lastTimestamp) / 1000;
    lastTimestamp = now;

    engine.advanceFrame(dt);
    renderFrame();

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}

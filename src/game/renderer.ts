import type { BulkheadEngine } from './engine';
import { HUD_LAYOUT, clamp } from './levels';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  ROUND_DURATION,
  VERSION_STAMP,
  type Rect,
  type SwitchRuntime,
} from './types';

const FONT_MONO = '"Courier New", Courier, ui-monospace, monospace';
const FONT_SANS = 'Impact, "Arial Black", "Trebuchet MS", sans-serif';

const PALETTE = {
  bgIron: '#1b1613',
  plateDark: '#26201b',
  plateMid: '#362d26',
  plateLight: '#4b3f35',
  steelEdge: '#665647',
  rustDark: '#5b2b1a',
  rustMid: '#7d3e24',
  brassDark: '#6b5028',
  brassMid: '#9f7b40',
  brassLight: '#c8a35f',
  cream: '#e5d8c3',
  mutedText: '#a89880',
  ledOff: '#382a1e',
  ledAmber: '#df8a27',
  ledAmberBright: '#f0b14b',
  safeGreenDark: '#35542d',
  safeGreen: '#548245',
  safeGreenBright: '#8ab872',
  dangerRedDark: '#5e1a15',
  dangerRed: '#a83024',
  dangerRedBright: '#cc483a',
  ghostStroke: 'rgba(232, 162, 58, 0.85)',
  ghostFill: 'rgba(222, 146, 44, 0.16)',
  ghostLine: 'rgba(232, 162, 58, 0.62)',
};

export class BulkheadRenderer {
  public render(ctx: CanvasRenderingContext2D, engine: BulkheadEngine, muted: boolean): void {
    ctx.save();

    // Subtle mechanical screen shake on clang/blowout/seal hold
    if (engine.screenShake > 0.1) {
      const sx = Math.sin(engine.totalRuntime * 57) * engine.screenShake * 0.45;
      const sy = Math.cos(engine.totalRuntime * 63) * engine.screenShake * 0.45;
      ctx.translate(sx, sy);
    }

    this.drawBulkheadBackground(ctx);
    this.drawTopHeader(ctx, engine, muted);
    this.drawCountdownGauge(ctx, engine);
    this.drawCapacitorPanel(ctx, engine);
    this.drawSwitchboard(ctx, engine);
    this.drawPressureManifold(ctx, engine);
    this.drawSealHatchControl(ctx, engine);
    this.drawGhostCursor(ctx, engine);
    this.drawSteamParticles(ctx, engine);

    if (engine.state === 'TITLE') {
      this.drawTitleOverlay(ctx);
    } else if (engine.state === 'SEALED') {
      this.drawSealedOverlay(ctx, engine);
    } else if (engine.state === 'BLOWOUT') {
      this.drawBlowoutOverlay(ctx, engine);
    }

    this.drawFooterVersionStamp(ctx);
    ctx.restore();
  }

  private drawBulkheadBackground(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = PALETTE.bgIron;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle vertical riveted steel plate seams
    ctx.fillStyle = '#201a16';
    ctx.fillRect(18, 84, LOGICAL_WIDTH - 36, LOGICAL_HEIGHT - 122);
    ctx.strokeStyle = '#3b3129';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 84, LOGICAL_WIDTH - 36, LOGICAL_HEIGHT - 122);

    // Horizontal steel weld seams
    ctx.strokeStyle = '#2d251f';
    ctx.lineWidth = 2;
    const seams = [476, 792, 984];
    for (const sy of seams) {
      ctx.beginPath();
      ctx.moveTo(20, sy);
      ctx.lineTo(LOGICAL_WIDTH - 20, sy);
      ctx.stroke();
    }

    // Subtle rust weathering patches (matte, no bloom)
    ctx.fillStyle = 'rgba(116, 52, 26, 0.14)';
    ctx.fillRect(20, 86, 130, 62);
    ctx.fillRect(LOGICAL_WIDTH - 150, 740, 128, 50);
    ctx.fillRect(24, 986, 94, 180);
    ctx.fillRect(LOGICAL_WIDTH - 118, 1080, 96, 120);

    // Perimeter hull rivets
    for (let y = 104; y <= LOGICAL_HEIGHT - 56; y += 92) {
      this.drawRivet(ctx, 30, y, 4.5);
      this.drawRivet(ctx, LOGICAL_WIDTH - 30, y, 4.5);
    }
  }

  private drawTopHeader(ctx: CanvasRenderingContext2D, engine: BulkheadEngine, muted: boolean): void {
    // Riveted steel top bar
    ctx.fillStyle = PALETTE.plateMid;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, 78);
    ctx.fillStyle = '#15110e';
    ctx.fillRect(0, 76, LOGICAL_WIDTH, 4);

    // Brass accent trim
    ctx.fillStyle = PALETTE.brassDark;
    ctx.fillRect(0, 72, LOGICAL_WIDTH, 4);

    const level = engine.currentLevel;
    ctx.fillStyle = PALETTE.cream;
    ctx.font = `bold 24px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `BULKHEAD 0${level.id}/0${engine.totalLevels}  ${level.title}`,
      24,
      28,
    );

    // Sub-status line: Loop # & Ghost Bus status
    const ghostActive = engine.ghostVisual.active;
    ctx.font = `bold 16px ${FONT_MONO}`;
    ctx.fillStyle = ghostActive ? PALETTE.ledAmberBright : PALETTE.mutedText;
    const ghostTag = ghostActive
      ? engine.ghostVisual.finished
        ? 'GHOST BUS: TAPE END'
        : 'GHOST BUS: REPLAYING'
      : level.ghostEnabled
        ? 'GHOST BUS: RECORDING TAPE'
        : 'SOLO CALIBRATION';
    ctx.fillText(`LOOP #${Math.max(1, engine.loopCount)}  |  ${ghostTag}`, 24, 56);

    // Mute toggle plate (top-right)
    const mb = HUD_LAYOUT.muteButton;
    this.drawRivetedPlate(ctx, mb, muted ? '#3f241f' : '#2d2620', muted ? PALETTE.dangerRed : PALETTE.brassMid);

    // Mechanical speaker icon
    const sx = mb.x + 18;
    const sy = mb.y + mb.h * 0.5;
    ctx.fillStyle = muted ? PALETTE.dangerRedBright : PALETTE.cream;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 6);
    ctx.lineTo(sx + 8, sy - 6);
    ctx.lineTo(sx + 16, sy - 13);
    ctx.lineTo(sx + 16, sy + 13);
    ctx.lineTo(sx + 8, sy + 6);
    ctx.lineTo(sx, sy + 6);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = muted ? PALETTE.dangerRedBright : PALETTE.cream;
    ctx.lineWidth = 2.5;
    if (muted) {
      ctx.beginPath();
      ctx.moveTo(sx + 21, sy - 8);
      ctx.lineTo(sx + 33, sy + 8);
      ctx.moveTo(sx + 33, sy - 8);
      ctx.lineTo(sx + 21, sy + 8);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(sx + 18, sy, 8, -0.7, 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx + 18, sy, 14, -0.75, 0.75);
      ctx.stroke();
    }

    ctx.font = `bold 13px ${FONT_MONO}`;
    ctx.fillStyle = muted ? PALETTE.dangerRedBright : PALETTE.brassLight;
    ctx.textAlign = 'right';
    ctx.fillText(muted ? 'MUTE' : 'SFX', mb.x + mb.w - 10, sy + 1);
  }

  private drawCountdownGauge(ctx: CanvasRenderingContext2D, engine: BulkheadEngine): void {
    const { cx, cy, r } = HUD_LAYOUT.gaugeCenter;
    const time = engine.timeRemaining;
    const ratio = clamp(time / ROUND_DURATION, 0, 1);
    const critical = time <= 3.0 && engine.state === 'PLAYING';

    // Side relief steam pipes flanking the gauge
    this.drawReliefPipe(ctx, 62, cy - 18, 128, 36);
    this.drawReliefPipe(ctx, LOGICAL_WIDTH - 190, cy - 18, 128, 36);

    // Flanking bolted amber warning LEDs
    const blinkRate = critical ? 10 : 2.5;
    const blinkOn = engine.state === 'PLAYING' && Math.sin(engine.totalRuntime * blinkRate * Math.PI) > 0;
    this.drawWarningLamp(ctx, 112, cy - 78, critical ? PALETTE.dangerRedBright : PALETTE.ledAmber, blinkOn || critical, 'VENT');
    this.drawWarningLamp(ctx, LOGICAL_WIDTH - 112, cy - 78, engine.ghostVisual.active ? PALETTE.ledAmberBright : PALETTE.ledAmber, engine.ghostVisual.active || blinkOn, 'BUS');

    // Outer cast-iron bezel ring
    ctx.beginPath();
    ctx.arc(cx, cy, r + 18, 0, Math.PI * 2);
    ctx.fillStyle = '#2d251f';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = PALETTE.brassMid;
    ctx.stroke();

    // Inner brass rim
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.fillStyle = '#181310';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.stroke();

    // Gauge dial face
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#1d1814';
    ctx.fill();

    // Bezel rivets (8 around clock)
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4 + Math.PI / 8;
      this.drawRivet(ctx, cx + Math.cos(ang) * (r + 12), cy + Math.sin(ang) * (r + 12), 4);
    }

    // Arc sweep: 10.0s starts at 135deg (bottom-left) and sweeps 270deg clockwise to 45deg (bottom-right)
    const startAngle = Math.PI * 0.75;
    const totalSweep = Math.PI * 1.5;
    const endAngle = startAngle + totalSweep;

    // Background track arc
    ctx.beginPath();
    ctx.arc(cx, cy, r - 20, startAngle, endAngle);
    ctx.strokeStyle = '#332a23';
    ctx.lineWidth = 18;
    ctx.lineCap = 'butt';
    ctx.stroke();

    // Crimson 3.0s danger zone arc (last 30% of sweep -> remaining <= 3.0s at the left/zero end)
    // Remaining goes from 10 (right/endAngle) down to 0 (left/startAngle)
    const dangerEnd = startAngle + totalSweep * 0.3;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 20, startAngle, dangerEnd);
    ctx.strokeStyle = PALETTE.dangerRedDark;
    ctx.lineWidth = 18;
    ctx.stroke();

    // Active remaining time arc
    const currentAngle = startAngle + totalSweep * ratio;
    if (ratio > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, r - 20, startAngle, currentAngle);
      ctx.strokeStyle = critical ? PALETTE.dangerRedBright : PALETTE.brassLight;
      ctx.lineWidth = 12;
      ctx.stroke();
    }

    // Tick marks (0 to 10 seconds, half-second sub-ticks)
    for (let step = 0; step <= 20; step++) {
      const frac = step / 20;
      const ang = startAngle + frac * totalSweep;
      const isMajor = step % 2 === 0;
      const innerR = isMajor ? r - 38 : r - 30;
      const outerR = r - 10;

      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
      ctx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
      ctx.strokeStyle = step <= 6 ? PALETTE.dangerRedBright : PALETTE.cream;
      ctx.lineWidth = isMajor ? 3 : 1.5;
      ctx.stroke();

      if (isMajor && (step % 4 === 0 || step === 6 || step === 20)) {
        const secVal = step / 2;
        const labelR = r - 54;
        ctx.fillStyle = secVal <= 3 ? PALETTE.dangerRedBright : PALETTE.mutedText;
        ctx.font = `bold 16px ${FONT_MONO}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(secVal), cx + Math.cos(ang) * labelR, cy + Math.sin(ang) * labelR);
      }
    }

    // Mechanical analog needle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(currentAngle);
    ctx.beginPath();
    ctx.moveTo(-22, -5);
    ctx.lineTo(r - 24, -1.5);
    ctx.lineTo(r - 24, 1.5);
    ctx.lineTo(-22, 5);
    ctx.closePath();
    ctx.fillStyle = critical ? PALETTE.dangerRedBright : PALETTE.ledAmberBright;
    ctx.fill();
    ctx.strokeStyle = '#120e0c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Brass center cap
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.brassMid;
    ctx.fill();
    ctx.strokeStyle = '#1a1410';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Recessed numeric readout plate at bottom of dial
    const plateRect: Rect = { x: cx - 78, y: cy + 44, w: 156, h: 58 };
    ctx.fillStyle = '#110d0b';
    ctx.fillRect(plateRect.x, plateRect.y, plateRect.w, plateRect.h);
    ctx.strokeStyle = critical ? PALETTE.dangerRedBright : PALETTE.brassMid;
    ctx.lineWidth = 3;
    ctx.strokeRect(plateRect.x, plateRect.y, plateRect.w, plateRect.h);

    ctx.fillStyle = critical ? PALETTE.dangerRedBright : PALETTE.cream;
    ctx.font = `bold 40px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${time.toFixed(1)}s`, cx, plateRect.y + 30);

    // Top dial caption
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `bold 13px ${FONT_MONO}`;
    ctx.fillText('REACTOR VENT', cx, cy - 66);
  }

  private drawCapacitorPanel(ctx: CanvasRenderingContext2D, engine: BulkheadEngine): void {
    const level = engine.currentLevel;

    if (!level.dualCapacitor) {
      this.drawSingleCapacitorMeter(
        ctx,
        { x: 46, y: 416, w: 628, h: 48 },
        'PRIMARY CAPACITOR',
        engine.capA,
        level.capGreenThreshold,
        engine.isCapAGreen(),
      );
    } else {
      this.drawSingleCapacitorMeter(
        ctx,
        { x: 42, y: 416, w: 308, h: 48 },
        'CAP-A: ROUTING',
        engine.capA,
        level.capGreenThreshold,
        engine.isCapAGreen(),
      );
      this.drawSingleCapacitorMeter(
        ctx,
        { x: 370, y: 416, w: 308, h: 48 },
        'CAP-B: STEAM VENT',
        engine.capB,
        level.capGreenThreshold,
        engine.isCapBGreen(),
      );
    }
  }

  private drawSingleCapacitorMeter(
    ctx: CanvasRenderingContext2D,
    rect: Rect,
    label: string,
    value: number,
    threshold: number,
    isGreen: boolean,
  ): void {
    ctx.fillStyle = '#171310';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = isGreen ? PALETTE.safeGreenBright : PALETTE.steelEdge;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

    // Header label + LED
    ctx.fillStyle = isGreen ? PALETTE.safeGreenBright : PALETTE.cream;
    ctx.font = `bold 14px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rect.x + 12, rect.y + 15);

    ctx.textAlign = 'right';
    ctx.fillStyle = isGreen ? PALETTE.safeGreenBright : PALETTE.ledAmberBright;
    ctx.fillText(isGreen ? 'LOCKED' : `${Math.round(value * 100)}%`, rect.x + rect.w - 12, rect.y + 15);

    // Bar track
    const barX = rect.x + 12;
    const barY = rect.y + 27;
    const barW = rect.w - 24;
    const barH = 13;

    ctx.fillStyle = '#26201a';
    ctx.fillRect(barX, barY, barW, barH);

    // Green target zone background
    const greenStart = barX + barW * threshold;
    ctx.fillStyle = 'rgba(84, 130, 69, 0.35)';
    ctx.fillRect(greenStart, barY, barW * (1 - threshold), barH);

    // Current fill
    ctx.fillStyle = isGreen ? PALETTE.safeGreenBright : PALETTE.ledAmber;
    ctx.fillRect(barX, barY, barW * clamp(value, 0, 1), barH);

    // Threshold tick marker
    ctx.strokeStyle = PALETTE.cream;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(greenStart, barY - 2);
    ctx.lineTo(greenStart, barY + barH + 2);
    ctx.stroke();
  }

  private drawSwitchboard(ctx: CanvasRenderingContext2D, engine: BulkheadEngine): void {
    const panel: Rect = { x: 40, y: 492, w: 640, h: 288 };
    this.drawRivetedPlate(ctx, panel, PALETTE.plateDark, PALETTE.steelEdge);

    // Header bar
    const powerMatched = engine.isPowerRoutingMatched();
    ctx.fillStyle = PALETTE.cream;
    ctx.font = `bold 18px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('POWER ROUTING RAILS', panel.x + 18, panel.y + 22);

    // Status pill
    ctx.fillStyle = powerMatched ? PALETTE.safeGreenDark : '#3b2419';
    ctx.fillRect(panel.x + panel.w - 156, panel.y + 10, 138, 24);
    ctx.strokeStyle = powerMatched ? PALETTE.safeGreenBright : PALETTE.ledAmber;
    ctx.lineWidth = 2;
    ctx.strokeRect(panel.x + panel.w - 156, panel.y + 10, 138, 24);

    ctx.fillStyle = powerMatched ? PALETTE.safeGreenBright : PALETTE.ledAmberBright;
    ctx.font = `bold 14px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(powerMatched ? 'BUS ALIGNED' : 'TAP SWITCHES', panel.x + panel.w - 87, panel.y + 23);

    // Copper busbar lines connecting upper and mid rails
    ctx.strokeStyle = powerMatched ? PALETTE.safeGreen : PALETTE.brassDark;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(64, 585);
    ctx.lineTo(656, 585);
    ctx.moveTo(64, 709);
    ctx.lineTo(656, 709);
    ctx.moveTo(360, 585);
    ctx.lineTo(360, 709);
    ctx.stroke();

    // Amber dashed Ghost Bus conduit lines when ghost is active
    if (engine.ghostVisual.active) {
      ctx.save();
      ctx.setLineDash([10, 6]);
      ctx.strokeStyle = PALETTE.ghostLine;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(64, 577);
      ctx.lineTo(656, 577);
      ctx.moveTo(64, 701);
      ctx.lineTo(656, 701);
      ctx.stroke();
      ctx.restore();
    }

    // Individual power switches
    for (let i = 0; i < engine.switches.length; i++) {
      const sw = engine.switches[i];
      const rect = HUD_LAYOUT.switches[i];
      const satisfied = engine.isSwitchSatisfied(sw);
      this.drawSwitchUnit(ctx, sw, rect, satisfied, engine.ghostVisual.active);
    }
  }

  private drawSwitchUnit(
    ctx: CanvasRenderingContext2D,
    sw: SwitchRuntime,
    rect: Rect,
    satisfied: boolean,
    ghostActive: boolean,
  ): void {
    const bg = sw.liveOn ? '#392e23' : '#231d18';
    const border = satisfied ? PALETTE.safeGreenBright : PALETTE.steelEdge;
    this.drawRivetedPlate(ctx, rect, bg, border);

    // Flash highlight on manual toggle
    if (sw.flashTimer > 0) {
      ctx.fillStyle = `rgba(229, 216, 195, ${sw.flashTimer * 0.16})`;
      ctx.fillRect(rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6);
    }

    // Semi-transparent amber dashed Ghost Bus overlay when ghost energizes this switch
    if (ghostActive && (sw.ghostOn || sw.ghostFlashTimer > 0)) {
      ctx.save();
      ctx.fillStyle = PALETTE.ghostFill;
      ctx.fillRect(rect.x + 4, rect.y + 4, rect.w - 8, rect.h - 8);
      ctx.setLineDash([9, 5]);
      ctx.strokeStyle = PALETTE.ghostStroke;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6);
      ctx.restore();
    }

    // Switch ID & Target requirement tag
    ctx.fillStyle = PALETTE.cream;
    ctx.font = `bold 24px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(sw.config.label, rect.x + 16, rect.y + 28);

    // Requirement badge
    const reqText =
      sw.config.requirement === 'DUAL'
        ? 'REQ: DUAL'
        : sw.config.requirement === 'ON'
          ? 'REQ: ON'
          : 'REQ: OFF';
    const badgeColor = satisfied ? PALETTE.safeGreenDark : '#3f2a18';
    const badgeBorder = satisfied ? PALETTE.safeGreenBright : PALETTE.brassMid;
    ctx.fillStyle = badgeColor;
    ctx.fillRect(rect.x + 14, rect.y + 50, 114, 28);
    ctx.strokeStyle = badgeBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(rect.x + 14, rect.y + 50, 114, 28);

    ctx.fillStyle = satisfied ? PALETTE.safeGreenBright : PALETTE.ledAmberBright;
    ctx.font = `bold 15px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(reqText, rect.x + 71, rect.y + 65);

    // Ghost tag if active on this switch
    if (ghostActive && sw.ghostOn) {
      ctx.fillStyle = PALETTE.ledAmberBright;
      ctx.font = `bold 12px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.fillText('GHOST ON', rect.x + 16, rect.y + 90);
    } else if (sw.config.autoTripSeconds > 0) {
      // Spring breaker countdown bar
      const barX = rect.x + 14;
      const barY = rect.y + 84;
      const barW = 114;
      ctx.fillStyle = '#181310';
      ctx.fillRect(barX, barY, barW, 8);
      if (sw.liveOn && sw.tripTimer > 0) {
        const pct = clamp(sw.tripTimer / sw.config.autoTripSeconds, 0, 1);
        ctx.fillStyle = pct < 0.35 ? PALETTE.dangerRedBright : PALETTE.ledAmber;
        ctx.fillRect(barX, barY, barW * pct, 8);
      } else {
        ctx.fillStyle = PALETTE.mutedText;
        ctx.font = `bold 10px ${FONT_MONO}`;
        ctx.textAlign = 'left';
        ctx.fillText('SPRING BREAKER', barX, barY + 5);
      }
    }

    // Chunky mechanical toggle lever (right half of switch bay)
    const leverX = rect.x + rect.w - 96;
    const leverY = rect.y + 14;
    const leverW = 78;
    const leverH = 74;

    // Recessed lever slot
    ctx.fillStyle = '#14100d';
    ctx.fillRect(leverX, leverY, leverW, leverH);
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.lineWidth = 2;
    ctx.strokeRect(leverX, leverY, leverW, leverH);

    // Lever paddle (UP = ON, DOWN = OFF)
    const paddleH = 34;
    const paddleY = sw.liveOn ? leverY + 4 : leverY + leverH - paddleH - 4;
    ctx.fillStyle = sw.liveOn ? PALETTE.ledAmber : '#4d4137';
    ctx.fillRect(leverX + 5, paddleY, leverW - 10, paddleH);
    ctx.strokeStyle = sw.liveOn ? PALETTE.cream : '#2b231d';
    ctx.lineWidth = 2;
    ctx.strokeRect(leverX + 5, paddleY, leverW - 10, paddleH);

    // Lever grip ridges
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 2;
    for (let r = 0; r < 3; r++) {
      const ry = paddleY + 9 + r * 8;
      ctx.beginPath();
      ctx.moveTo(leverX + 14, ry);
      ctx.lineTo(leverX + leverW - 14, ry);
      ctx.stroke();
    }

    ctx.fillStyle = sw.liveOn ? '#19120c' : PALETTE.cream;
    ctx.font = `bold 15px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sw.liveOn ? 'ON' : 'OFF', leverX + leverW * 0.5, paddleY + paddleH * 0.5 + 1);
  }

  private drawPressureManifold(ctx: CanvasRenderingContext2D, engine: BulkheadEngine): void {
    const panel: Rect = { x: 40, y: 804, w: 640, h: 168 };
    const inSafe = engine.isPressureInSafeBand();
    this.drawRivetedPlate(ctx, panel, PALETTE.plateDark, inSafe ? PALETTE.safeGreenBright : PALETTE.steelEdge);

    const level = engine.currentLevel;
    const psi = Math.round(engine.valvePosition * 100);

    // Header row
    ctx.fillStyle = PALETTE.cream;
    ctx.font = `bold 18px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('STEAM VENT VALVE', panel.x + 18, panel.y + 24);

    // PSI analog badge & safe band LED
    ctx.textAlign = 'right';
    ctx.fillStyle = inSafe ? PALETTE.safeGreenBright : PALETTE.ledAmberBright;
    ctx.font = `bold 17px ${FONT_MONO}`;
    ctx.fillText(`${psi} PSI  |  ${inSafe ? 'SAFE BAND' : 'DRAG VALVE'}`, panel.x + panel.w - 18, panel.y + 24);

    // Drift direction indicator
    const driftDir =
      level.driftFlipAt !== null && engine.elapsedTime >= level.driftFlipAt ? -1 : 1;
    const effDrift = level.pressureDrift * driftDir;
    const driftLabel =
      engine.ghostVisual.active && engine.ghostVisual.valveActive
        ? 'GHOST CLAMP ASSIST'
        : effDrift > 0.01
          ? 'BOILER SURGE >>>'
          : effDrift < -0.01
            ? '<<< BOILER DRAIN'
            : 'STEADY PRESSURE';
    ctx.fillStyle =
      engine.ghostVisual.active && engine.ghostVisual.valveActive
        ? PALETTE.ledAmberBright
        : PALETTE.mutedText;
    ctx.font = `bold 13px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(driftLabel, LOGICAL_WIDTH * 0.5, panel.y + 54);

    // Horizontal pressure rail slot
    const track = HUD_LAYOUT.valveTrack;
    ctx.fillStyle = '#14100d';
    ctx.fillRect(track.x, track.y, track.w, track.h);
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.lineWidth = 3;
    ctx.strokeRect(track.x, track.y, track.w, track.h);

    // Danger end zones
    ctx.fillStyle = 'rgba(168, 48, 36, 0.35)';
    ctx.fillRect(track.x + 2, track.y + 2, track.w * 0.14, track.h - 4);
    ctx.fillRect(track.x + track.w * 0.86 - 2, track.y + 2, track.w * 0.14, track.h - 4);

    // Green safe band painted onto brass scale
    const safeX = track.x + track.w * level.safeMin;
    const safeW = track.w * (level.safeMax - level.safeMin);
    ctx.fillStyle = inSafe ? PALETTE.safeGreen : PALETTE.safeGreenDark;
    ctx.fillRect(safeX, track.y + 3, safeW, track.h - 6);
    ctx.strokeStyle = PALETTE.safeGreenBright;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(safeX, track.y + 3, safeW, track.h - 6);

    // Scale graduation ticks below track
    for (let i = 0; i <= 10; i++) {
      const tx = track.x + (track.w * i) / 10;
      const tall = i % 5 === 0;
      ctx.strokeStyle = PALETTE.mutedText;
      ctx.lineWidth = tall ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(tx, track.y + track.h + 4);
      ctx.lineTo(tx, track.y + track.h + (tall ? 14 : 9));
      ctx.stroke();
    }

    // Ghost Bus amber dashed valve silhouette
    if (engine.ghostVisual.active && engine.ghostVisual.valveActive) {
      const gx = track.x + track.w * engine.ghostVisual.valveValue;
      const gy = track.y + track.h * 0.5;
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.fillStyle = PALETTE.ghostFill;
      ctx.fillRect(gx - 26, gy - 34, 52, 68);
      ctx.strokeStyle = PALETTE.ghostStroke;
      ctx.lineWidth = 3;
      ctx.strokeRect(gx - 26, gy - 34, 52, 68);

      ctx.fillStyle = PALETTE.ledAmberBright;
      ctx.font = `bold 11px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText('GHOST', gx, gy - 41);
      ctx.restore();
    }

    // Live brass knurled valve slider handle
    const handleX = track.x + track.w * engine.valvePosition;
    const handleY = track.y + track.h * 0.5;
    const hw = 54;
    const hh = 72;

    // Drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fillRect(handleX - hw * 0.5 + 4, handleY - hh * 0.5 + 5, hw, hh);

    // Handle body
    ctx.fillStyle = engine.liveDraggingValve
      ? PALETTE.brassLight
      : inSafe
        ? '#738c5b'
        : PALETTE.brassMid;
    ctx.fillRect(handleX - hw * 0.5, handleY - hh * 0.5, hw, hh);
    ctx.strokeStyle = '#1b140f';
    ctx.lineWidth = 3;
    ctx.strokeRect(handleX - hw * 0.5, handleY - hh * 0.5, hw, hh);

    // Knurled grip lines
    ctx.strokeStyle = '#2e2217';
    ctx.lineWidth = 2.5;
    for (let dx = -12; dx <= 12; dx += 8) {
      ctx.beginPath();
      ctx.moveTo(handleX + dx, handleY - 22);
      ctx.lineTo(handleX + dx, handleY + 22);
      ctx.stroke();
    }
  }

  private drawSealHatchControl(ctx: CanvasRenderingContext2D, engine: BulkheadEngine): void {
    const { cx, cy, r } = HUD_LAYOUT.sealButton;
    const ready = engine.isReadyToSeal();
    const holding = engine.liveHoldingSeal;
    const progress = engine.sealProgress;

    // Heavy bolted steel mount collar
    ctx.beginPath();
    ctx.arc(cx, cy, r + 24, 0, Math.PI * 2);
    ctx.fillStyle = '#28211b';
    ctx.fill();
    ctx.strokeStyle = ready ? PALETTE.safeGreenBright : PALETTE.brassDark;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Mechanical lock-progress ring around SEAL button
    ctx.beginPath();
    ctx.arc(cx, cy, r + 14, 0, Math.PI * 2);
    ctx.strokeStyle = '#16110e';
    ctx.lineWidth = 10;
    ctx.stroke();

    if (progress > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, r + 14, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * progress);
      ctx.strokeStyle = PALETTE.safeGreenBright;
      ctx.lineWidth = 10;
      ctx.stroke();
    }

    // Ghost Bus dashed indicator ring when ghost held SEAL
    if (engine.ghostVisual.active && engine.ghostVisual.sealHolding) {
      ctx.save();
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy, r + 28, 0, Math.PI * 2);
      ctx.strokeStyle = PALETTE.ghostStroke;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
    }

    // Physical red SEAL plunger cap
    const pressOffset = holding ? 4 : 0;
    // Shadow base
    ctx.beginPath();
    ctx.arc(cx, cy + 5, r - 2, 0, Math.PI * 2);
    ctx.fillStyle = '#120b09';
    ctx.fill();

    // Button dome
    ctx.beginPath();
    ctx.arc(cx, cy + pressOffset, r - 4, 0, Math.PI * 2);
    ctx.fillStyle = ready
      ? holding
        ? PALETTE.dangerRedBright
        : PALETTE.dangerRed
      : PALETTE.dangerRedDark;
    ctx.fill();

    // Bevel ring
    ctx.lineWidth = 5;
    ctx.strokeStyle = ready ? '#d97a6c' : '#4a221c';
    ctx.stroke();

    // Inner recessed ring
    ctx.beginPath();
    ctx.arc(cx, cy + pressOffset, r - 18, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Label text
    ctx.fillStyle = ready ? PALETTE.cream : '#9b7e76';
    ctx.font = `bold 36px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SEAL', cx, cy - 8 + pressOffset);

    ctx.font = `bold 15px ${FONT_MONO}`;
    ctx.fillStyle = ready ? '#f6e7d4' : '#8a6b63';
    const subLabel = ready
      ? holding
        ? `LOCKING ${Math.round(progress * 100)}%`
        : 'HOLD TO LOCK'
      : 'CAPACITORS LOW';
    ctx.fillText(subLabel, cx, cy + 28 + pressOffset);

    // Side status lamps flanking SEAL button
    this.drawSmallStatusBox(ctx, 56, cy - 28, 160, 56, 'POWER', engine.isPowerRoutingMatched());
    this.drawSmallStatusBox(ctx, LOGICAL_WIDTH - 216, cy - 28, 160, 56, 'PRESSURE', engine.isPressureInSafeBand());
  }

  private drawSmallStatusBox(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    ok: boolean,
  ): void {
    this.drawRivetedPlate(ctx, { x, y, w, h }, '#201a16', ok ? PALETTE.safeGreenBright : PALETTE.steelEdge);

    // Indicator LED
    ctx.beginPath();
    ctx.arc(x + 24, y + h * 0.5, 9, 0, Math.PI * 2);
    ctx.fillStyle = ok ? PALETTE.safeGreenBright : PALETTE.ledAmber;
    ctx.fill();
    ctx.strokeStyle = '#14100d';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = PALETTE.cream;
    ctx.font = `bold 15px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 44, y + 20);

    ctx.fillStyle = ok ? PALETTE.safeGreenBright : PALETTE.ledAmberBright;
    ctx.font = `bold 13px ${FONT_MONO}`;
    ctx.fillText(ok ? 'GREEN' : 'ALIGN', x + 44, y + 40);
  }

  private drawGhostCursor(ctx: CanvasRenderingContext2D, engine: BulkheadEngine): void {
    const gv = engine.ghostVisual;
    if (!gv.active || !gv.cursorVisible || engine.state !== 'PLAYING') return;

    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = PALETTE.ghostStroke;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(gv.cursorX, gv.cursorY, 24 + gv.pulseAlpha * 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(232, 162, 58, 0.25)';
    ctx.beginPath();
    ctx.arc(gv.cursorX, gv.cursorY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSteamParticles(ctx: CanvasRenderingContext2D, engine: BulkheadEngine): void {
    for (const p of engine.steamParticles) {
      const life = 1 - p.age / p.maxAge;
      ctx.fillStyle = `rgba(220, 212, 198, ${p.alpha * life})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawTitleOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(14, 11, 9, 0.86)';
    ctx.fillRect(0, 78, LOGICAL_WIDTH, LOGICAL_HEIGHT - 114);

    const card: Rect = { x: 56, y: 170, w: 608, h: 740 };
    this.drawRivetedPlate(ctx, card, '#241e19', PALETTE.brassMid);

    // Hazard banner stripe
    ctx.fillStyle = PALETTE.rustDark;
    ctx.fillRect(card.x + 12, card.y + 12, card.w - 24, 42);
    ctx.fillStyle = PALETTE.ledAmberBright;
    ctx.font = `bold 18px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EMERGENCY BULKHEAD PROTOCOL', LOGICAL_WIDTH * 0.5, card.y + 33);

    // Game title
    ctx.fillStyle = PALETTE.cream;
    ctx.font = `bold 64px ${FONT_SANS}`;
    ctx.fillText('10s BULKHEAD', LOGICAL_WIDTH * 0.5, card.y + 128);

    ctx.fillStyle = PALETTE.brassLight;
    ctx.font = `bold 20px ${FONT_MONO}`;
    ctx.fillText('REACTOR VENTS AT 0.0 SECONDS', LOGICAL_WIDTH * 0.5, card.y + 178);

    // Divider
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(card.x + 40, card.y + 216);
    ctx.lineTo(card.x + card.w - 40, card.y + 216);
    ctx.stroke();

    // Concise 3-step manual
    const steps = [
      ['1. TAP SWITCHES', 'Match upper & mid rail power targets.'],
      ['2. DRAG VALVE', 'Hold steam pressure inside green band.'],
      ['3. HOLD SEAL', 'Lock hatch before 0.0s expires.'],
      ['GHOST BUS (LOOP 2+)', 'Your previous 10s replays in dashed amber!'],
    ];

    let sy = card.y + 266;
    for (const [heading, desc] of steps) {
      ctx.fillStyle = heading.startsWith('GHOST') ? PALETTE.ledAmberBright : PALETTE.cream;
      ctx.font = `bold 21px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.fillText(heading, card.x + 48, sy);

      ctx.fillStyle = PALETTE.mutedText;
      ctx.font = `17px ${FONT_MONO}`;
      ctx.fillText(desc, card.x + 48, sy + 28);
      sy += 78;
    }

    // Start CTA button
    this.drawActionButton(ctx, HUD_LAYOUT.primaryActionButton, 'ENGAGE BULKHEAD 01', PALETTE.dangerRed, PALETTE.cream);
  }

  private drawSealedOverlay(ctx: CanvasRenderingContext2D, engine: BulkheadEngine): void {
    // Closing mechanical blast doors
    const doorOffset = (1 - engine.doorCloseAnim) * (LOGICAL_WIDTH * 0.5);
    ctx.fillStyle = '#2b241e';
    ctx.fillRect(-doorOffset, 78, LOGICAL_WIDTH * 0.5, LOGICAL_HEIGHT - 114);
    ctx.fillRect(LOGICAL_WIDTH * 0.5 + doorOffset, 78, LOGICAL_WIDTH * 0.5, LOGICAL_HEIGHT - 114);

    // Center seam bolt bar
    if (engine.doorCloseAnim > 0.9) {
      ctx.fillStyle = '#14100d';
      ctx.fillRect(LOGICAL_WIDTH * 0.5 - 5, 78, 10, LOGICAL_HEIGHT - 114);
    }

    const card: Rect = { x: 64, y: 230, w: 592, h: 760 };
    this.drawRivetedPlate(ctx, card, '#221d18', PALETTE.safeGreenBright);

    ctx.fillStyle = PALETTE.safeGreenDark;
    ctx.fillRect(card.x + 12, card.y + 12, card.w - 24, 44);
    ctx.fillStyle = PALETTE.safeGreenBright;
    ctx.font = `bold 20px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PRESSURE CONTAINED', LOGICAL_WIDTH * 0.5, card.y + 34);

    const level = engine.currentLevel;
    ctx.fillStyle = PALETTE.cream;
    ctx.font = `bold 52px ${FONT_SANS}`;
    ctx.fillText(`${level.code} SEALED`, LOGICAL_WIDTH * 0.5, card.y + 124);

    ctx.fillStyle = PALETTE.brassLight;
    ctx.font = `bold 24px ${FONT_MONO}`;
    ctx.fillText(
      `TIME REMAINING: ${engine.lastSealedTimeRemaining.toFixed(2)}s`,
      LOGICAL_WIDTH * 0.5,
      card.y + 190,
    );

    ctx.fillStyle = PALETTE.ledAmberBright;
    ctx.font = `bold 19px ${FONT_MONO}`;
    ctx.fillText(
      `GHOST TAPE SAVED (${engine.lastRecordedEventCount} EVENTS)`,
      LOGICAL_WIDTH * 0.5,
      card.y + 240,
    );

    const nextBrief = engine.isFinalLevel()
      ? 'ALL 4 SECTOR BULKHEADS SECURED!'
      : 'Your run will replay on the amber Ghost Bus.';
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `18px ${FONT_MONO}`;
    ctx.fillText(nextBrief, LOGICAL_WIDTH * 0.5, card.y + 292);

    // Next sector briefing plate
    const infoBox: Rect = { x: card.x + 42, y: card.y + 334, w: card.w - 84, h: 174 };
    this.drawRivetedPlate(ctx, infoBox, '#191512', PALETTE.brassDark);
    ctx.fillStyle = PALETTE.brassLight;
    ctx.font = `bold 16px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      engine.isFinalLevel() ? 'SHIFT COMPLETE — REACTOR STABLE' : 'NEXT SECTOR BRIEFING',
      LOGICAL_WIDTH * 0.5,
      infoBox.y + 34,
    );

    ctx.fillStyle = PALETTE.cream;
    ctx.font = `bold 20px ${FONT_MONO}`;
    ctx.fillText(
      engine.isFinalLevel()
        ? 'REPLAY ANY TIME TO BEAT YOUR TIME'
        : `LOOP #${engine.loopCount + 1} — GHOST BUS ARMED`,
      LOGICAL_WIDTH * 0.5,
      infoBox.y + 78,
    );

    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `16px ${FONT_MONO}`;
    ctx.fillText(
      engine.isFinalLevel()
        ? 'All dual-capacitor locks engaged.'
        : 'Amber dashed Ghost Bus replays your switches & valve.',
      LOGICAL_WIDTH * 0.5,
      infoBox.y + 124,
    );

    const primaryLabel = engine.isFinalLevel() ? 'START NEW SHIFT' : `NEXT: BULKHEAD 0${level.id + 1}`;
    this.drawActionButton(ctx, HUD_LAYOUT.primaryActionButton, primaryLabel, PALETTE.safeGreen, PALETTE.cream);
    this.drawActionButton(ctx, HUD_LAYOUT.secondaryActionButton, 'REPLAY SECTOR', '#3b322a', PALETTE.cream);
  }

  private drawBlowoutOverlay(ctx: CanvasRenderingContext2D, engine: BulkheadEngine): void {
    ctx.fillStyle = 'rgba(24, 11, 8, 0.84)';
    ctx.fillRect(0, 78, LOGICAL_WIDTH, LOGICAL_HEIGHT - 114);

    const card: Rect = { x: 64, y: 230, w: 592, h: 760 };
    this.drawRivetedPlate(ctx, card, '#261814', PALETTE.dangerRedBright);

    ctx.fillStyle = PALETTE.dangerRedDark;
    ctx.fillRect(card.x + 12, card.y + 12, card.w - 24, 44);
    ctx.fillStyle = PALETTE.dangerRedBright;
    ctx.font = `bold 20px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('0.0s — REACTOR VENTED', LOGICAL_WIDTH * 0.5, card.y + 34);

    ctx.fillStyle = PALETTE.cream;
    ctx.font = `bold 52px ${FONT_SANS}`;
    ctx.fillText('BLOWOUT', LOGICAL_WIDTH * 0.5, card.y + 122);

    ctx.fillStyle = PALETTE.dangerRedBright;
    ctx.font = `bold 20px ${FONT_MONO}`;
    ctx.fillText(engine.blowoutReason || 'HATCH FAILED TO LOCK', LOGICAL_WIDTH * 0.5, card.y + 188);

    // Ghost Bus helpful note
    const ghostNote = engine.currentLevel.ghostEnabled
      ? `GHOST BUS UPDATED (${engine.lastRecordedEventCount} EVENTS)`
      : 'RETRY TO SEAL BEFORE 0.0 SECONDS';
    ctx.fillStyle = PALETTE.ledAmberBright;
    ctx.font = `bold 18px ${FONT_MONO}`;
    ctx.fillText(ghostNote, LOGICAL_WIDTH * 0.5, card.y + 246);

    // Tactical field note box
    const tipBox: Rect = { x: card.x + 42, y: card.y + 306, w: card.w - 84, h: 196 };
    this.drawRivetedPlate(ctx, tipBox, '#1a1210', PALETTE.rustMid);

    ctx.fillStyle = PALETTE.brassLight;
    ctx.font = `bold 16px ${FONT_MONO}`;
    ctx.fillText('ENGINEER FIELD NOTE', LOGICAL_WIDTH * 0.5, tipBox.y + 34);

    ctx.fillStyle = PALETTE.cream;
    ctx.font = `16px ${FONT_MONO}`;
    this.drawWrappedCenteredText(ctx, engine.currentLevel.briefing, LOGICAL_WIDTH * 0.5, tipBox.y + 72, tipBox.w - 36, 22);

    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `15px ${FONT_MONO}`;
    this.drawWrappedCenteredText(
      ctx,
      engine.currentLevel.ghostEnabled
        ? 'TIP: Hold the valve in green during one loop so your Ghost Bus clamps it while you hold SEAL next loop.'
        : 'TIP: Align all 4 switches and center the steam valve, then hold the red SEAL hatch until locked.',
      LOGICAL_WIDTH * 0.5,
      tipBox.y + 132,
      tipBox.w - 36,
      21,
    );

    const primaryLabel = engine.currentLevel.ghostEnabled ? 'RETRY WITH GHOST' : 'RETRY BULKHEAD';
    this.drawActionButton(ctx, HUD_LAYOUT.primaryActionButton, primaryLabel, PALETTE.dangerRed, PALETTE.cream);
    this.drawActionButton(ctx, HUD_LAYOUT.secondaryActionButton, 'RETRY (CLEAR GHOST)', '#3b322a', PALETTE.cream);
  }

  private drawActionButton(
    ctx: CanvasRenderingContext2D,
    rect: Rect,
    label: string,
    fill: string,
    textColor: string,
  ): void {
    // Drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fillRect(rect.x + 4, rect.y + 5, rect.w, rect.h);

    this.drawRivetedPlate(ctx, rect, fill, PALETTE.brassLight);

    ctx.fillStyle = textColor;
    ctx.font = `bold 24px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5 + 1);
  }

  private drawFooterVersionStamp(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#15110e';
    ctx.fillRect(0, LOGICAL_HEIGHT - 36, LOGICAL_WIDTH, 36);
    ctx.fillStyle = '#332a23';
    ctx.fillRect(0, LOGICAL_HEIGHT - 36, LOGICAL_WIDTH, 2);

    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `bold 15px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(VERSION_STAMP, LOGICAL_WIDTH - 20, LOGICAL_HEIGHT - 17);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#6f6152';
    ctx.fillText('SLAPJAM #4', 20, LOGICAL_HEIGHT - 17);
  }

  private drawRivetedPlate(
    ctx: CanvasRenderingContext2D,
    rect: Rect,
    fill: string,
    stroke: string,
  ): void {
    ctx.fillStyle = fill;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 3;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

    // Subtle top edge catchlight
    ctx.fillStyle = 'rgba(255, 240, 214, 0.06)';
    ctx.fillRect(rect.x + 2, rect.y + 2, rect.w - 4, 4);

    // Corner rivets
    const inset = 10;
    this.drawRivet(ctx, rect.x + inset, rect.y + inset, 3);
    this.drawRivet(ctx, rect.x + rect.w - inset, rect.y + inset, 3);
    this.drawRivet(ctx, rect.x + inset, rect.y + rect.h - inset, 3);
    this.drawRivet(ctx, rect.x + rect.w - inset, rect.y + rect.h - inset, 3);
  }

  private drawRivet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#5c4d40';
    ctx.fill();
    ctx.strokeStyle = '#17120e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  private drawReliefPipe(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    ctx.fillStyle = '#3d3229';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#57483b';
    ctx.fillRect(x, y + 5, w, 7);
    ctx.strokeStyle = '#1c1612';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);

    // Pipe flange collars
    ctx.fillStyle = PALETTE.brassDark;
    ctx.fillRect(x + 12, y - 5, 14, h + 10);
    ctx.fillRect(x + w - 26, y - 5, 14, h + 10);
  }

  private drawWarningLamp(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    color: string,
    lit: boolean,
    label: string,
  ): void {
    // Iron housing
    ctx.beginPath();
    ctx.arc(cx, cy, 20, 0, Math.PI * 2);
    ctx.fillStyle = '#2d251e';
    ctx.fill();
    ctx.strokeStyle = PALETTE.brassDark;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Glass dome (matte crisp highlight, no heavy bloom)
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fillStyle = lit ? color : PALETTE.ledOff;
    ctx.fill();

    if (lit) {
      ctx.beginPath();
      ctx.arc(cx - 4, cy - 4, 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 245, 224, 0.55)';
      ctx.fill();
    }

    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `bold 12px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 32);
  }

  private drawWrappedCenteredText(
    ctx: CanvasRenderingContext2D,
    text: string,
    centerX: number,
    startY: number,
    maxWidth: number,
    lineHeight: number,
  ): void {
    const words = text.split(' ');
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], centerX, startY + i * lineHeight);
    }
  }
}

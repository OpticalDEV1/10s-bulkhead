# 10s Bulkhead — Agent Guidelines

Project built for **Slapjam #4** (theme: **10 Seconds**).

## 1. Workflow & Deployment Rules
- **Language:** All code, UI copy, comments, and documentation must be written in **English**.
- **Version Stamp:** Keep the on-screen footer/corner version stamp visible as `Version : 0.1.0 | OpticalDEV` (update version number on releases).
- **Devlogs:** Generate devlogs **only** when explicitly requested by the user.
- **Deployment Gate:**
  - Committing and pushing to GitHub (`origin main`) is permitted after `npm test` and `npm run build` pass.
  - Local verification should use a bounded preview server (e.g., auto-stopping after 30 minutes).
  - **NEVER** push to itch.io or trigger `.github/workflows/deploy-itch.yml` without explicit user approval.
- **Zero External Runtime Dependencies:** No CDN fonts, external scripts, or runtime network fetches so the game runs reliably inside sandboxed itch.io iframes.

## 2. Stack & Architecture
- **Stack:** Vite, TypeScript (strict), HTML5 Canvas 2D, Web Audio API (procedural SFX), Vitest.
- **Relative Assets:** `vite.config.ts` must keep `base: './'` so `dist/index.html` works in itch.io `.zip` uploads.
- **Core Modules:**
  - `src/main.ts` — boot, responsive 720×1280 scaling, Pointer Events binding, animation loop.
  - `src/game/types.ts` — shared immutable/runtime types and constants.
  - `src/game/levels.ts` — bulkhead sector definitions (Loop 1 through dual-capacitor Ghost Bus puzzles).
  - `src/game/engine.ts` — fixed-timestep simulation (`TITLE`, `PLAYING`, `SEALED`, `BLOWOUT`) with clamped `dt`.
  - `src/game/ghost.ts` — 10-second timestamped input recorder and deterministic replay bus.
  - `src/game/audio.ts` — procedural Web Audio SFX and mute state.
  - `src/game/renderer.ts` — steampunk industrial canvas renderer.

## 3. Visual & Control Standards
- **Aesthetic:** Rusty steampunk/industrial steel, riveted bulkheads, analog pressure gauges, amber/orange warning LEDs, subtle steam puffs. **No neon, no heavy bloom, no flashy glow.** Maintain crisp silhouettes and strong figure-ground contrast for mobile screens.
- **Viewport:** Logical `720 × 1280` (9:16 portrait), aspect-ratio preserved on all viewports.
- **Input:** `touch-action: none` on the canvas; Pointer Events (`pointerdown`, `pointermove`, `pointerup`, `pointercancel`) for identical touch and mouse behavior; comfortable one-handed layout.

## 4. Verification Before Push
Always run both commands from the repository root and confirm they succeed:
```bash
npm test
npm run build
```

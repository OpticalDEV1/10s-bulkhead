# 10s Bulkhead

Built for **Slapjam #4** (Theme: **10 Seconds**).

Every round lasts **10.0 seconds** before the failing ship reactor vents. Route the power relays, balance the steam pressure valve inside the green safe band, and hold **SEAL** to lock the bulkhead hatch before `0.0s`.

From **Bulkhead 02** onward, your previous 10-second loop replays as an amber dashed **Ghost Bus**, letting your past self hold switches or stabilize pressure while your live hands complete dual-capacitor locks.

## Controls (One-Handed Touch / Mouse)
- **Tap** power switches on the upper/mid rails to toggle routing (`ON` / `OFF`).
- **Drag** left/right on the lower pressure rail to slide the steam vent valve into the green safe band.
- **Hold** the red **SEAL** button (bottom center) once power and pressure are green to lock the hatch.
- **Tap** the top-right speaker plate to mute/unmute procedural Web Audio SFX.

## Development
```bash
npm install
npm run dev
npm test
npm run build
```

## itch.io Deployment
`vite.config.ts` uses `base: './'` with zero external runtime dependencies or CDN fonts. Deployment via `.github/workflows/deploy-itch.yml` is strictly manual (`workflow_dispatch`).

# BLOODCHAOS ORDER

A separate dark open-city 3D action prototype built with Three.js and Vite.

> **Project boundary:** this root-level Vite/Capacitor project is **BLOODCHAOS ORDER**, not the production BLOODCHAOS Android app. Its Android workflow produces a separate debug artifact and must never be treated as the production BLOODCHAOS update.

## Run locally
```bash
npm install
npm run dev
```

## Controls
- WASD / arrow keys: move
- Mouse: look around (click the game to lock pointer)
- Shift: sprint
- E: enter / leave the nearby car
- Space: handbrake while driving
- Mobile: left joystick to move, right-side buttons to sprint / interact

## Deploy
GitHub Actions builds the Vite site and publishes it to GitHub Pages. Enable Pages in **Settings → Pages → Build and deployment → GitHub Actions** if it is not already enabled.

This is the first playable vertical slice: a procedural night district, third-person character, drivable car, mission marker, minimap and responsive mobile controls. It is a foundation, not a finished GTA-scale game.

For the production Android application, see [`bloodchaos-ban/`](bloodchaos-ban/README.md) and [`BLOODCHAOS_PROJECT_MAP.md`](BLOODCHAOS_PROJECT_MAP.md).

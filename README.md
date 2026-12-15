# BLOODCHAOS ORDER

A dark open-city 3D action prototype built with Three.js and Vite.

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


## 3D character asset credit

The animated player character is `Soldier.glb` from the Three.js examples repository (Mixamo Y-Bot), distributed under the MIT License: https://github.com/mrdoob/three.js/blob/r182/LICENSE. The model is downloaded during the Pages build from the pinned Three.js `r182` release.

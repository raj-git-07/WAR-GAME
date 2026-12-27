# OPERATION BATTLESTORM X — India vs Pakistan (Fictional 3D Arcade)

A playable 3D browser-based military Battle Royale, CID Campaign, GTA-style Open World, and WebSocket Multiplayer game built with **Three.js + TypeScript + Vite**.

> **Disclaimer**: Fictional arcade-style military rivalry using fictionalized scenarios, units, and locations. Does not depict real-world political events.

## Quick Start
```bash
npm install
npm run dev      # Starts Vite + built-in /ws Multiplayer Relay on http://localhost:5175
npm run build    # Type-checks (tsc --noEmit) and builds dist/
```

## Sharing With Friends (Same Wi-Fi / LAN)
Run `npm run dev` (starts with `--host`), open `http://<YOUR-LAN-IP>:5175`, click **MULTIPLAYER → CREATE ROOM**, and share the 4-letter code or **COPY LINK** (`?room=XXXX`).

## Controls
- **Move**: `WASD` · `Shift` Sprint / Turbo · `Space` Jump · `C` Crouch · `Shift+C` Slide · `Z` Prone
- **Combat**: `LMB` Fire · `RMB` Scope/ADS · `1`–`5` / `Q` Switch Weapons · `R` Reload · `X` Grenade · `H` Medkit · `F` Zip-Line / Airstrike
- **Vehicles / Gadgets**: `G` Enter/Exit Vehicle · **`O` Recon Drone** · `B` FPS/TPP · `V` Shoulder Cam
- **HUD / Comms**: `M` Fullscreen Map · `N` Day/Night · `U` Mute · `T` Squad Chat (MP) · `Esc` Pause

See [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md), [GAME_FEATURES.md](./GAME_FEATURES.md), and [PERFORMANCE_REPORT.md](./PERFORMANCE_REPORT.md) for details.

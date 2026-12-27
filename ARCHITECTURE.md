# OPERATION BATTLESTORM X — Architecture & Systems

## Project Overview
Browser-based 3D Battle Royale + Military Warfare + CID Campaign + Multiplayer game built with **Three.js + TypeScript + Vite + Node.js WebSocket Relay**.

## Module Structure (`src/game/`)

| Module | Responsibility |
| --- | --- |
| `world.ts` | Procedural `840m × 840m` multi-biome heightfield (Monsoon Valley, Iron Desert, Urban Crossroads, Midnight Outpost), multi-lane highways, dirt paths, narrow gullies, 14-shop East Bazaar, West Village homes, water tower, fuel station, spinning wind turbines, rusty fuel tanks, railway line with automatic level crossing gates, traffic lights, zip-lines, airfield runway, bridges, and grass tufts. |
| `models.ts` | 19 procedural 3D models: Arjun-X MBT, Enemy MBT, Attack Helicopter, Transport Helicopter, Fighter Jet, 8×8 APC, 6×6 Truck, Military Dirt Bike, Diesel Locomotive + 4 Coaches, Police Patrol Van, Civilian Sedans/Taxis/Vans/Buses, Realistic Proportioned Soldiers, Pedestrians/Shoppers, Cargo Plane, Red-Smoke Airdrop, Parachute, Intel Briefcase, and Informant NPC. |
| `weapons.ts` | 5-category weapon catalog (`AK-47 ASSAULT`, `M24 SNIPER`, `MP5 SMG`, `M870 SHOTGUN`, `RPG-7 LAUNCHER`) with rarity tiers (`common`, `rare`, `epic`, `legendary`), pellet spreads, recoil, ballistics, and blast radii. |
| `ai.ts` | Clean finite-state machine (`patrol`, `chase`, `combat`, `retreat`) with wall line-of-sight awareness, tactical strafing/flanking, low-HP retreat, and melee zombie chasing. |
| `engine.ts` | Main simulation loop, player state machine (walk, sprint, jump, crouch, prone, tactical slide, river swimming, parachute glide, zip-line riding), GTA-style vehicle entry/exit (`G`), wall-cover & explosion LOS protection, Battle Royale safe zone, rain/lightning weather, graphics presets (`LOW`/`MEDIUM`/`HIGH`/`ULTRA`), FPS counter, and 20Hz multiplayer sync. |
| `effects.ts` | Pooled/capped particle engine with shared `SpriteMaterial` caching: muzzle flashes, smoke trails, blood hits & ground decals, metallic sparks, explosions, shockwave rings, scorch marks, and red-smoke airdrop flares. |
| `audio.ts` | Procedural Web Audio synthesizer: cannons, rifles, shotguns, rockets, explosions, rotor thump, jet flybys, hitmarkers, reloads, pickups, and terrain-aware footsteps (`road`, `dirt`, `water`). |
| `levels.ts` | 5-level CID Special Ops campaign with live challenge checklists and persistent unlock progression. |
| `multiplayer.ts` | WebSocket client connecting to `/ws` (Vite dev middleware plugin or standalone `node server/mp-server.mjs`) with 4-letter room codes, invite links (`?room=ABCD`), ping, 20Hz state sync, PvP damage/kills, and squad chat. |
| `ui.ts` | Battle Royale tactical HUD: heading compass, squad panel, `ALIVE`/`KILL`/`FPS` counters, top-right minimap & fullscreen map (`M`), dual weapon slots, Armor/HP bars, circular action buttons, ADS scope overlay, and MP lobby. |

## Controls
- **Movement**: `WASD` move · `Shift` sprint · `Space` jump · `C` crouch · `Shift+C` tactical slide · `Z` prone
- **Combat**: `LMB` fire · `RMB` ADS/scope · `1`–`5` or `Q` switch weapons · `R` reload · `X` frag grenade · `H` medkit heal · `F` zip-line / airstrike
- **World / Camera**: `G` enter/exit vehicle · `B` FPS/TPP toggle · `V` shoulder switch · `M` fullscreen map · `N` day/night · `U` mute · `T` squad chat (MP) · `Esc` pause

## Running Locally
```bash
npm install
npm run dev      # Starts Vite + built-in /ws Multiplayer Relay on http://localhost:5175
npm run build    # Type-checks (tsc --noEmit) & bundles dist/
node server/mp-server.mjs  # Optional standalone production WS relay on port 5176
```

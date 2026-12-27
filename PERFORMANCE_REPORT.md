# PERFORMANCE_REPORT.md — Operation Battlestorm X

## Optimizations Implemented
1. **PointLight Elimination**: Removed per-streetlamp, per-watchtower, per-AI-vehicle, and locomotive `PointLight`s (which caused 25+ dynamic lights per fragment shader). Replaced with emissive bulbs and zero-cost ground light pools. Capped simultaneous explosion flash lights at `2`.
2. **Shadow Map Tuning**: Reduced directional shadow map from `2048×2048 PCFSoftShadowMap` to `1024×1024 PCFShadowMap` with disabled `castShadow` on small/distant props (tree trunks, shop awnings, signs, streetlamps, grass).
3. **Pixel Ratio & Presets**: Default DPR capped at `1.25`. Live presets (`LOW`: 0.75 DPR + shadows off, `MEDIUM`: 1.0 DPR, `HIGH`: 1.25 DPR, `ULTRA`: up to 1.8 DPR).
4. **Material Caching & Instancing**: Shared materials across all 14 bazaar/village shops and houses (`cachedWallMats`, `cachedSignMats`, `sharedAwningMat`, `sharedCrateMat`). Trees, rocks, grass tufts, and railway sleepers use `THREE.InstancedMesh`.
5. **Particle Engine**: Active particle cap tuned to `110`, base `SpriteMaterial` caching map (`matCache`), and throttled ambient smoke emission intervals.
6. **UI Redraw Throttling**: HUD, radar minimap, and projected nametags update at ~9 Hz (`0.11s`) instead of every frame.

## Production Bundle (`vite build`)
- `tsc --noEmit`: 0 errors
- `dist/index.html`: ~22 kB
- `dist/assets/*.css`: ~29 kB
- `dist/assets/*.js`: ~712 kB (~187 kB gzipped)

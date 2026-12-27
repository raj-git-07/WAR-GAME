/**
 * Viewport & coordinate helpers for true horizontal mobile play.
 * When `body.force-landscape` is active while the physical screen is portrait,
 * `#app` is rotated 90deg clockwise via CSS so players can play horizontally
 * even on iOS Safari or when device auto-rotate is locked.
 */

export function isForceLandscape(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.body.classList.contains('force-landscape') &&
    window.innerHeight > window.innerWidth
  );
}

export function getGameViewport(): { w: number; h: number } {
  if (isForceLandscape()) {
    return { w: window.innerHeight, h: window.innerWidth };
  }
  return { w: window.innerWidth, h: window.innerHeight };
}

/**
 * Maps physical screen pointer/touch deltas (dx, dy) into horizontal game-space deltas.
 * For `#app { transform: rotate(90deg); transform-origin: top left; left: 100%; }`:
 *   gameX = screenY, gameY = -screenX
 */
export function toGameDelta(dx: number, dy: number): { dx: number; dy: number } {
  if (isForceLandscape()) {
    return { dx: dy, dy: -dx };
  }
  return { dx, dy };
}

export type AiState = 'idle' | 'patrol' | 'chase' | 'combat' | 'retreat';

export interface AiDecision {
  state: AiState;
  moveX: number;
  moveZ: number;
  shouldFire: boolean;
}

/**
 * Clean finite-state machine for intelligent enemy & ally bots.
 * Supports perception distance, wall line-of-sight awareness, low-HP retreat,
 * and tactical flanking/strafing during firefights.
 */
export function evaluateBotAi(params: {
  hpRatio: number;
  distToTarget: number;
  hasLos: boolean;
  dx: number;
  dz: number;
  engageRange: number;
  preferredRange: number;
  strafeSign: number;
  isZombie?: boolean;
}): AiDecision {
  const { hpRatio, distToTarget, hasLos, dx, dz, engageRange, preferredRange, strafeSign, isZombie } = params;
  const invLen = 1 / Math.max(0.001, Math.hypot(dx, dz));
  const nx = dx * invLen;
  const nz = dz * invLen;

  // Aggressive melee zombie always chases directly
  if (isZombie) {
    return {
      state: 'chase',
      moveX: nx,
      moveZ: nz,
      shouldFire: false,
    };
  }

  // Low health tactical retreat when exposed
  if (hpRatio < 0.25 && distToTarget < engageRange * 0.9 && hasLos) {
    return {
      state: 'retreat',
      moveX: -nx * 0.85 - nz * 0.35 * strafeSign,
      moveZ: -nz * 0.85 + nx * 0.35 * strafeSign,
      shouldFire: true,
    };
  }

  // Target far away -> patrol/approach
  if (distToTarget > engageRange * 1.15) {
    return {
      state: 'patrol',
      moveX: nx * 0.72,
      moveZ: nz * 0.72,
      shouldFire: false,
    };
  }

  // Blocked by wall -> flank around obstacle to regain line-of-sight
  if (!hasLos) {
    return {
      state: 'chase',
      moveX: nx * 0.65 - nz * 0.72 * strafeSign,
      moveZ: nz * 0.65 + nx * 0.72 * strafeSign,
      shouldFire: false,
    };
  }

  // Active combat with clear LOS -> maintain preferred range & strafe!
  let moveX = -nz * 0.55 * strafeSign;
  let moveZ = nx * 0.55 * strafeSign;
  if (distToTarget > preferredRange * 1.2) {
    moveX += nx * 0.6;
    moveZ += nz * 0.6;
  } else if (distToTarget < preferredRange * 0.55) {
    moveX -= nx * 0.55;
    moveZ -= nz * 0.55;
  }

  return {
    state: 'combat',
    moveX,
    moveZ,
    shouldFire: true,
  };
}

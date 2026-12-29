// All distances are in world units (a character is about 2 units tall), times in seconds.
export const ARENA = { w: 48, h: 36 };

export const PLAYER = {
  radius: 0.6,
  maxHp: 100,
  speed: 6.5,
  attackDamage: 20,
  attackCooldown: 0.45,
  attackHitDelay: 0.12,
  attackLock: 0.3,
  attackMoveFactor: 0.35,
  attackRange: 2.6,
  attackHalfArc: Math.PI * 0.33,
  dodgeSpeed: 17,
  dodgeDuration: 0.22,
  dodgeCooldown: 0.8,
  hurtInvuln: 0.4,
};

export const SKELETON = {
  radius: 0.6,
  baseHp: 40,
  hpPerWave: 5,
  speed: 3.4,
  wanderSpeed: 1.4,
  damage: 10,
  aggroRange: 13,
  attackRange: 1.9,
  strikeRange: 2.4,
  windup: 0.55,
  recover: 0.6,
  spawnTime: 1.0,
  stun: 0.2,
  knockback: 9,
};

export const OBSTACLE_RADIUS = { pillar: 0.85, barrel: 0.95, crate: 0.9 } as const;
export type ObstacleKind = keyof typeof OBSTACLE_RADIUS;

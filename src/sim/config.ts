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

/** Knight skills. Times in seconds, distances in world units. */
export const SKILLS = {
  /** Shield bash: hits a short cone toward the cursor and stuns. */
  bash: { cooldown: 6, damage: 15, range: 2.4, halfArc: Math.PI * 0.3, stun: 1.5, knockback: 4, hitDelay: 0.15, lock: 0.4 },
  /** Spin slash: hits everything around the player and pushes it away. */
  spin: { cooldown: 8, damage: 30, radius: 3.2, knockback: 14, hitDelay: 0.2, lock: 0.5 },
  /** Charge: rushes toward the cursor, hitting whatever is in the way. No invulnerability. */
  charge: { cooldown: 10, damage: 20, speed: 20, duration: 0.4, hitRadius: 1.3, knockback: 12 },
  /** War cry: stuns everything in a wide area and halves damage taken for a while. */
  shout: { cooldown: 30, radius: 9, stun: 2, guardDuration: 5, damageFactor: 0.5, hitDelay: 0.25, lock: 0.6 },
};
export type SkillId = keyof typeof SKILLS;
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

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

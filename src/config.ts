export const VIEW_W = 320;
export const VIEW_H = 180;
export const TILE = 16;
export const MAP_W = 40;
export const MAP_H = 30;

export const PLAYER = {
  maxHp: 100,
  speed: 80,
  attackDamage: 20,
  attackCooldown: 350,
  attackRange: 26,
  attackHalfArc: Math.PI * 0.3,
  dodgeSpeed: 240,
  dodgeDuration: 180,
  dodgeCooldown: 800,
  hurtInvuln: 400,
};

export const SLIME = {
  baseHp: 40,
  hpPerWave: 5,
  speed: 42,
  damage: 10,
  aggroRange: 110,
  attackRange: 16,
  strikeRange: 22,
  windup: 450,
  recover: 500,
};

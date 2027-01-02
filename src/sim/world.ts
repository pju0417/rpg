// Game rules only: no rendering or browser APIs here, so this can later run on the server unchanged.
import { ARENA, OBSTACLE_RADIUS, PLAYER, SKELETON, SKILLS, type ObstacleKind, type SkillId } from './config';

export interface Input {
  /** World point under the cursor. Attacks and dodges go toward it. */
  aimX: number;
  aimY: number;
  /** True while the move button is held: the player walks to the aim point. */
  moveTo: boolean;
  attack: boolean;
  /** True only on the step the dodge key was pressed. */
  dodge: boolean;
  /** Skill whose key was pressed on this step, if any. */
  skill: SkillId | null;
}

export interface PlayerState {
  x: number;
  y: number;
  /** Position before the latest step, so the view can draw smoothly between steps. */
  px: number;
  py: number;
  vx: number;
  vy: number;
  /** Where the player was told to walk, while `hasTarget` is true. */
  tx: number;
  ty: number;
  hasTarget: boolean;
  stuckFor: number;
  facing: number;
  hp: number;
  dead: boolean;
  dodgeUntil: number;
  dodgeReadyAt: number;
  attackReadyAt: number;
  attackLockUntil: number;
  attackHitAt: number;
  invulnUntil: number;
  skillReadyAt: Record<SkillId, number>;
  /** A skill that has been started and lands its hit at `at`. */
  pendingSkill: { id: SkillId; at: number } | null;
  chargeUntil: number;
  /** Monsters already hit by the current charge, so each is hit once. */
  chargeHit: number[];
  guardUntil: number;
}

export type MonsterMode = 'spawn' | 'idle' | 'chase' | 'windup' | 'recover' | 'stunned';

export interface MonsterState {
  id: number;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  kx: number;
  ky: number;
  facing: number;
  hp: number;
  mode: MonsterMode;
  modeUntil: number;
  aggro: boolean;
}

export interface Obstacle {
  kind: ObstacleKind;
  x: number;
  y: number;
  r: number;
}

export type SimEvent =
  | { type: 'attack' }
  | { type: 'dodge' }
  | { type: 'skill'; id: SkillId }
  | { type: 'monsterStun'; id: number; duration: number }
  | { type: 'monsterSpawn'; id: number }
  | { type: 'monsterWindup'; id: number }
  | { type: 'monsterStrike'; id: number }
  | { type: 'monsterHit'; id: number; damage: number }
  | { type: 'monsterDead'; id: number }
  | { type: 'playerHit'; damage: number }
  | { type: 'playerDead' }
  | { type: 'wave'; wave: number };

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function angleDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class World {
  time = 0;
  wave = 0;
  kills = 0;
  player: PlayerState;
  monsters: MonsterState[] = [];
  obstacles: Obstacle[] = [];
  private events: SimEvent[] = [];
  private nextWaveAt = 0.8;
  private nextId = 1;
  private rng: () => number;

  constructor(seed = 1) {
    this.rng = mulberry32(seed);
    this.player = {
      x: ARENA.w / 2,
      y: ARENA.h / 2,
      px: ARENA.w / 2,
      py: ARENA.h / 2,
      vx: 0,
      vy: 0,
      tx: 0,
      ty: 0,
      hasTarget: false,
      stuckFor: 0,
      facing: Math.PI / 2,
      hp: PLAYER.maxHp,
      dead: false,
      dodgeUntil: 0,
      dodgeReadyAt: 0,
      attackReadyAt: 0,
      attackLockUntil: 0,
      attackHitAt: -1,
      invulnUntil: 0,
      skillReadyAt: { bash: 0, spin: 0, charge: 0, shout: 0 },
      pendingSkill: null,
      chargeUntil: 0,
      chargeHit: [],
      guardUntil: 0,
    };
    this.placeObstacles();
  }

  step(dt: number, input: Input) {
    this.time += dt;
    this.player.px = this.player.x;
    this.player.py = this.player.y;
    for (const m of this.monsters) {
      m.px = m.x;
      m.py = m.y;
    }
    this.stepPlayer(dt, input);
    for (const m of this.monsters) this.stepMonster(dt, m);
    this.separate();
    this.monsters = this.monsters.filter((m) => m.hp > 0);

    if (!this.player.dead && this.monsters.length === 0) {
      if (this.nextWaveAt < 0) this.nextWaveAt = this.time + 1.5;
      else if (this.time >= this.nextWaveAt) this.startWave();
    }
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  skillCooldownLeft(id: SkillId) {
    return Math.max(0, this.player.skillReadyAt[id] - this.time);
  }

  dodgeReadyFraction() {
    return 1 - (this.player.dodgeReadyAt - this.time) / PLAYER.dodgeCooldown;
  }

  private stepPlayer(dt: number, inp: Input) {
    const p = this.player;
    if (p.dead) return;
    const t = this.time;

    if (inp.moveTo) {
      p.tx = Math.min(ARENA.w - PLAYER.radius, Math.max(PLAYER.radius, inp.aimX));
      p.ty = Math.min(ARENA.h - PLAYER.radius, Math.max(PLAYER.radius, inp.aimY));
      p.hasTarget = true;
      p.stuckFor = 0;
    }
    let mx = 0;
    let my = 0;
    let remaining = 0;
    if (p.hasTarget) {
      remaining = Math.hypot(p.tx - p.x, p.ty - p.y);
      if (remaining < 0.1) p.hasTarget = false;
      else {
        mx = (p.tx - p.x) / remaining;
        my = (p.ty - p.y) / remaining;
        const a = this.steerAround(p, mx, my, remaining);
        mx = Math.cos(a);
        my = Math.sin(a);
      }
    }
    const moving = p.hasTarget;

    if (inp.dodge && t >= p.dodgeReadyAt && t >= p.chargeUntil) {
      const ax = inp.aimX - p.x;
      const ay = inp.aimY - p.y;
      const a = ax !== 0 || ay !== 0 ? Math.atan2(ay, ax) : p.facing;
      p.hasTarget = false;
      p.dodgeUntil = t + PLAYER.dodgeDuration;
      p.dodgeReadyAt = t + PLAYER.dodgeCooldown;
      p.invulnUntil = Math.max(p.invulnUntil, p.dodgeUntil);
      p.vx = Math.cos(a) * PLAYER.dodgeSpeed;
      p.vy = Math.sin(a) * PLAYER.dodgeSpeed;
      p.facing = a;
      p.attackHitAt = -1;
      p.attackLockUntil = 0;
      p.pendingSkill = null;
      this.events.push({ type: 'dodge' });
    }

    const busy = t < p.dodgeUntil || t < p.chargeUntil;
    if (inp.skill && !busy && t >= p.skillReadyAt[inp.skill]) this.startSkill(inp.skill, inp);

    if (t < p.chargeUntil) {
      this.chargeHits();
    } else if (t >= p.dodgeUntil) {
      if (inp.attack && t >= p.attackReadyAt) {
        const ax = inp.aimX - p.x;
        const ay = inp.aimY - p.y;
        if (ax !== 0 || ay !== 0) p.facing = Math.atan2(ay, ax);
        p.attackReadyAt = t + PLAYER.attackCooldown;
        p.attackLockUntil = t + PLAYER.attackLock;
        p.attackHitAt = t + PLAYER.attackHitDelay;
        this.events.push({ type: 'attack' });
      }
      const attacking = t < p.attackLockUntil;
      // Never overshoot the spot the player was sent to.
      const s = moving ? Math.min(PLAYER.speed * (attacking ? PLAYER.attackMoveFactor : 1), remaining / dt) : 0;
      p.vx = mx * s;
      p.vy = my * s;
      if (moving && !attacking) p.facing = Math.atan2(my, mx);
    }

    if (p.attackHitAt >= 0 && t >= p.attackHitAt) {
      p.attackHitAt = -1;
      this.resolveAttack();
    }
    if (p.pendingSkill && t >= p.pendingSkill.at) {
      const id = p.pendingSkill.id;
      p.pendingSkill = null;
      this.resolveSkill(id);
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    this.collideStatic(p, PLAYER.radius);

    // Give up on a spot that cannot be reached (inside or straight behind an obstacle).
    if (p.hasTarget && t >= p.dodgeUntil && t >= p.chargeUntil) {
      const moved = Math.hypot(p.x - p.px, p.y - p.py);
      p.stuckFor = moved < Math.hypot(p.vx, p.vy) * dt * 0.3 ? p.stuckFor + dt : 0;
      if (p.stuckFor > 0.35) {
        p.hasTarget = false;
        p.vx = p.vy = 0;
      }
    }
  }

  /**
   * Walking in a straight line toward the target, returns the heading to take: straight ahead,
   * or along the edge of an obstacle that is in the way.
   */
  private steerAround(p: PlayerState, dx: number, dy: number, remaining: number) {
    let heading = Math.atan2(dy, dx);
    let nearest = Infinity;
    for (const o of this.obstacles) {
      const r = o.r + PLAYER.radius + 0.05;
      // A target inside the obstacle cannot be walked around.
      if (Math.hypot(p.tx - o.x, p.ty - o.y) < r) continue;
      const cx = o.x - p.x;
      const cy = o.y - p.y;
      const along = cx * dx + cy * dy;
      const side = dx * cy - dy * cx;
      if (along <= 0 || along >= remaining || along > r + 1.5 || Math.abs(side) >= r || along >= nearest) continue;
      nearest = along;
      const dist = Math.hypot(cx, cy);
      const offset = Math.asin(Math.min(1, r / dist));
      heading = Math.atan2(cy, cx) + (side > 0 ? -offset : offset);
    }
    return heading;
  }

  private resolveAttack() {
    const p = this.player;
    for (const m of this.monstersInCone(PLAYER.attackRange, PLAYER.attackHalfArc)) {
      this.hitMonster(m, PLAYER.attackDamage, SKELETON.knockback, SKELETON.stun, p.x, p.y);
    }
  }

  private startSkill(id: SkillId, inp: Input) {
    const p = this.player;
    const t = this.time;
    const ax = inp.aimX - p.x;
    const ay = inp.aimY - p.y;
    if (ax !== 0 || ay !== 0) p.facing = Math.atan2(ay, ax);
    p.skillReadyAt[id] = t + SKILLS[id].cooldown;
    p.attackHitAt = -1;
    p.pendingSkill = null;

    if (id === 'charge') {
      const c = SKILLS.charge;
      p.chargeUntil = t + c.duration;
      p.chargeHit = [];
      p.hasTarget = false;
      p.vx = Math.cos(p.facing) * c.speed;
      p.vy = Math.sin(p.facing) * c.speed;
      p.attackReadyAt = Math.max(p.attackReadyAt, p.chargeUntil);
    } else {
      const k = SKILLS[id];
      p.pendingSkill = { id, at: t + k.hitDelay };
      // The lock slows movement and holds back basic attacks while the skill plays out.
      p.attackLockUntil = t + k.lock;
      p.attackReadyAt = Math.max(p.attackReadyAt, t + k.lock);
      if (id === 'shout') p.guardUntil = t + SKILLS.shout.guardDuration;
    }
    this.events.push({ type: 'skill', id });
  }

  private resolveSkill(id: SkillId) {
    const p = this.player;
    if (id === 'bash') {
      const k = SKILLS.bash;
      for (const m of this.monstersInCone(k.range, k.halfArc)) this.hitMonster(m, k.damage, k.knockback, k.stun, p.x, p.y);
    } else if (id === 'spin') {
      const k = SKILLS.spin;
      for (const m of this.monstersInCone(k.radius, Math.PI)) this.hitMonster(m, k.damage, k.knockback, SKELETON.stun, p.x, p.y);
    } else if (id === 'shout') {
      const k = SKILLS.shout;
      for (const m of this.monstersInCone(k.radius, Math.PI)) this.hitMonster(m, 0, 0, k.stun, p.x, p.y);
    }
  }

  private chargeHits() {
    const p = this.player;
    const k = SKILLS.charge;
    for (const m of this.monstersInCone(k.hitRadius, Math.PI)) {
      if (p.chargeHit.includes(m.id)) continue;
      p.chargeHit.push(m.id);
      this.hitMonster(m, k.damage, k.knockback, SKELETON.stun, p.x, p.y);
    }
  }

  /** Monsters that can be hit within `range` of the player and within `halfArc` of where the player faces. */
  private monstersInCone(range: number, halfArc: number) {
    const p = this.player;
    return this.monsters.filter((m) => {
      if (m.hp <= 0 || m.mode === 'spawn') return false;
      const dist = Math.hypot(m.x - p.x, m.y - p.y);
      if (dist > range + SKELETON.radius) return false;
      const diff = angleDiff(Math.atan2(m.y - p.y, m.x - p.x), p.facing);
      return dist <= 1 || Math.abs(diff) <= halfArc;
    });
  }

  /** Applies a hit: damage, a push away from (fromX, fromY) and a stun. Damage 0 only stuns. */
  private hitMonster(m: MonsterState, damage: number, knockback: number, stun: number, fromX: number, fromY: number) {
    m.hp -= damage;
    m.aggro = true;
    const a = Math.atan2(m.y - fromY, m.x - fromX);
    m.kx = Math.cos(a) * knockback;
    m.ky = Math.sin(a) * knockback;
    m.vx = m.vy = 0;
    // A weaker hit never shortens a longer stun that is already running.
    const until = this.time + stun;
    m.modeUntil = m.mode === 'stunned' ? Math.max(m.modeUntil, until) : until;
    m.mode = 'stunned';
    if (damage > 0) this.events.push({ type: 'monsterHit', id: m.id, damage });
    if (stun > SKELETON.stun) this.events.push({ type: 'monsterStun', id: m.id, duration: stun });
    if (m.hp <= 0) {
      this.kills++;
      this.events.push({ type: 'monsterDead', id: m.id });
    }
  }

  private stepMonster(dt: number, m: MonsterState) {
    if (m.hp <= 0) return;
    const p = this.player;
    const t = this.time;
    const dx = p.x - m.x;
    const dy = p.y - m.y;
    const dist = Math.hypot(dx, dy);
    if (p.dead) m.aggro = false;
    else if (dist < SKELETON.aggroRange) m.aggro = true;

    switch (m.mode) {
      case 'spawn':
      case 'stunned':
      case 'recover':
        if (t >= m.modeUntil) {
          m.mode = 'idle';
          m.modeUntil = 0;
        }
        break;
      case 'windup':
        if (t >= m.modeUntil) {
          this.events.push({ type: 'monsterStrike', id: m.id });
          if (dist <= SKELETON.strikeRange) this.damagePlayer(SKELETON.damage);
          m.mode = 'recover';
          m.modeUntil = t + SKELETON.recover;
        }
        break;
      case 'idle':
      case 'chase':
        if (m.aggro) {
          m.facing = Math.atan2(dy, dx);
          if (dist < SKELETON.attackRange) {
            m.vx = m.vy = 0;
            m.mode = 'windup';
            m.modeUntil = t + SKELETON.windup;
            this.events.push({ type: 'monsterWindup', id: m.id });
          } else {
            m.mode = 'chase';
            m.vx = (dx / dist) * SKELETON.speed;
            m.vy = (dy / dist) * SKELETON.speed;
          }
        } else if (t >= m.modeUntil) {
          m.mode = 'idle';
          m.modeUntil = t + 0.8 + this.rng() * 1.2;
          if (this.rng() < 0.5) m.vx = m.vy = 0;
          else {
            m.facing = this.rng() * Math.PI * 2;
            m.vx = Math.cos(m.facing) * SKELETON.wanderSpeed;
            m.vy = Math.sin(m.facing) * SKELETON.wanderSpeed;
          }
        }
        break;
    }

    m.x += (m.vx + m.kx) * dt;
    m.y += (m.vy + m.ky) * dt;
    const decay = Math.exp(-12 * dt);
    m.kx *= decay;
    m.ky *= decay;
    this.collideStatic(m, SKELETON.radius);
  }

  private damagePlayer(amount: number) {
    const p = this.player;
    if (p.dead || this.time < p.invulnUntil) return;
    if (this.time < p.guardUntil) amount = Math.ceil(amount * SKILLS.shout.damageFactor);
    p.hp = Math.max(0, p.hp - amount);
    p.invulnUntil = this.time + PLAYER.hurtInvuln;
    this.events.push({ type: 'playerHit', damage: amount });
    if (p.hp === 0) {
      p.dead = true;
      p.vx = p.vy = 0;
      this.events.push({ type: 'playerDead' });
    }
  }

  /** Keeps monsters from stacking on each other or on the player. */
  private separate() {
    const ms = this.monsters;
    const min = SKELETON.radius * 2;
    for (let i = 0; i < ms.length; i++) {
      for (let j = i + 1; j < ms.length; j++) {
        const a = ms[i];
        const b = ms[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= min || d === 0) continue;
        const push = (min - d) / 2;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    }
    const p = this.player;
    const minP = SKELETON.radius + PLAYER.radius;
    for (const m of ms) {
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d >= minP || d === 0) continue;
      m.x = p.x + (dx / d) * minP;
      m.y = p.y + (dy / d) * minP;
    }
  }

  private collideStatic(e: { x: number; y: number }, r: number) {
    for (const o of this.obstacles) {
      const dx = e.x - o.x;
      const dy = e.y - o.y;
      const d = Math.hypot(dx, dy);
      const min = o.r + r;
      if (d >= min) continue;
      if (d === 0) e.x += min;
      else {
        e.x = o.x + (dx / d) * min;
        e.y = o.y + (dy / d) * min;
      }
    }
    e.x = Math.min(ARENA.w - r, Math.max(r, e.x));
    e.y = Math.min(ARENA.h - r, Math.max(r, e.y));
  }

  private startWave() {
    this.wave++;
    this.nextWaveAt = -1;
    const p = this.player;
    if (this.wave > 1) p.hp = Math.min(PLAYER.maxHp, p.hp + PLAYER.maxHp * 0.2);
    this.events.push({ type: 'wave', wave: this.wave });

    const count = 2 + this.wave * 2;
    const hp = SKELETON.baseHp + SKELETON.hpPerWave * (this.wave - 1);
    for (let i = 0; i < count; i++) {
      const pos = this.freeSpot(10);
      const m: MonsterState = {
        id: this.nextId++,
        x: pos.x,
        y: pos.y,
        px: pos.x,
        py: pos.y,
        vx: 0,
        vy: 0,
        kx: 0,
        ky: 0,
        facing: Math.atan2(p.y - pos.y, p.x - pos.x),
        hp,
        mode: 'spawn',
        modeUntil: this.time + SKELETON.spawnTime,
        aggro: false,
      };
      this.monsters.push(m);
      this.events.push({ type: 'monsterSpawn', id: m.id });
    }
  }

  private freeSpot(minDistFromPlayer: number) {
    for (;;) {
      const x = 2 + this.rng() * (ARENA.w - 4);
      const y = 2 + this.rng() * (ARENA.h - 4);
      if (Math.hypot(x - this.player.x, y - this.player.y) < minDistFromPlayer) continue;
      if (this.obstacles.some((o) => Math.hypot(x - o.x, y - o.y) < o.r + 1.5)) continue;
      return { x, y };
    }
  }

  private placeObstacles() {
    const kinds = Object.keys(OBSTACLE_RADIUS) as ObstacleKind[];
    for (let tries = 0; tries < 200 && this.obstacles.length < 16; tries++) {
      const x = 4 + this.rng() * (ARENA.w - 8);
      const y = 4 + this.rng() * (ARENA.h - 8);
      if (Math.hypot(x - ARENA.w / 2, y - ARENA.h / 2) < 7) continue;
      if (this.obstacles.some((o) => Math.hypot(x - o.x, y - o.y) < 5)) continue;
      const kind = kinds[Math.floor(this.rng() * kinds.length)];
      this.obstacles.push({ kind, x, y, r: OBSTACLE_RADIUS[kind] });
    }
  }
}

import Phaser from 'phaser';
import { MAP_H, MAP_W, PLAYER, SLIME, TILE } from '../config';
import { Monster } from '../entities/Monster';
import { Player } from '../entities/Player';
import { createTextures } from '../gfx/textures';
import { hud } from '../ui/hud';

const WALL = 3;

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private monsters!: Phaser.Physics.Arcade.Group;
  private layer!: Phaser.Tilemaps.TilemapLayer;
  private keys!: Record<'W' | 'A' | 'S' | 'D', Phaser.Input.Keyboard.Key>;
  private wave = 0;
  private kills = 0;
  private nextWaveAt = 0;
  private aim = new Phaser.Math.Vector2(1, 0);
  private moveDir = new Phaser.Math.Vector2();
  private dodgeQueued = false;

  constructor() {
    super('game');
  }

  create() {
    createTextures(this);
    this.wave = 0;
    this.kills = 0;
    this.nextWaveAt = 0;

    const map = this.make.tilemap({ data: this.buildMap(), tileWidth: TILE, tileHeight: TILE });
    const tiles = map.addTilesetImage('tiles', 'tiles', TILE, TILE)!;
    this.layer = map.createLayer(0, tiles, 0, 0)!;
    this.layer.setCollision(WALL);

    this.player = new Player(this, (MAP_W * TILE) / 2, (MAP_H * TILE) / 2);
    this.monsters = this.physics.add.group();
    this.physics.add.collider(this.player, this.layer);
    this.physics.add.collider(this.monsters, this.layer);
    this.physics.add.collider(this.monsters, this.monsters);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    cam.setRoundPixels(true);
    cam.startFollow(this.player, true, 0.15, 0.15);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D') as GameScene['keys'];
    // Event-driven so that a tap shorter than one frame is never missed.
    this.dodgeQueued = false;
    kb.addCapture('SPACE');
    kb.on('keydown-SPACE', () => (this.dodgeQueued = true));
    kb.on('keydown-R', () => this.player.dead && this.scene.restart());
    this.input.mouse?.disableContextMenu();

    hud.setMessage(null);
    hud.setHp(this.player.hp, PLAYER.maxHp);
    hud.setStats(1, 0);
  }

  update(now: number) {
    const p = this.player;

    if (!p.dead) this.handleInput(now);
    this.dodgeQueued = false;
    p.syncVisuals(now, this.aim.angle());

    for (const m of this.monsters.getChildren() as Monster[]) m.tick(now, p);

    if (!p.dead && this.monsters.countActive() === 0) {
      if (this.nextWaveAt === 0) this.nextWaveAt = now + (this.wave === 0 ? 600 : 1500);
      else if (now >= this.nextWaveAt) this.startWave();
    }
    hud.setDodge(p.dodgeReadyFraction(now));
  }

  private handleInput(now: number) {
    const p = this.player;
    const k = this.keys;
    this.moveDir
      .set(Number(k.D.isDown) - Number(k.A.isDown), Number(k.S.isDown) - Number(k.W.isDown))
      .normalize();
    p.move(this.moveDir, now);

    const pointer = this.input.activePointer;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    if (world.x !== p.x || world.y !== p.y) this.aim.set(world.x - p.x, world.y - p.y).normalize();

    if (this.dodgeQueued) {
      p.tryDodge(this.moveDir.lengthSq() > 0 ? this.moveDir : this.aim, now);
    }
    if (pointer.isDown && p.tryAttack(now)) this.playerAttack(now);
  }

  private playerAttack(now: number) {
    const p = this.player;
    const angle = this.aim.angle();

    const slash = this.add.image(p.x, p.y, 'slash').setRotation(angle).setDepth(10000);
    this.tweens.add({ targets: slash, alpha: 0, scale: 1.25, duration: 130, onComplete: () => slash.destroy() });

    for (const m of this.monsters.getChildren() as Monster[]) {
      if (!m.alive) continue;
      const dist = Phaser.Math.Distance.Between(p.x, p.y, m.x, m.y);
      if (dist > PLAYER.attackRange + 6) continue;
      const diff = Phaser.Math.Angle.Wrap(Phaser.Math.Angle.Between(p.x, p.y, m.x, m.y) - angle);
      if (dist > 8 && Math.abs(diff) > PLAYER.attackHalfArc) continue;

      const killed = m.takeDamage(PLAYER.attackDamage, p.x, p.y, now);
      this.floatText(m.x, m.y - 10, String(PLAYER.attackDamage), '#ffffff');
      if (killed) {
        this.kills++;
        this.burst(m.x, m.y, 0x58c46a);
        hud.setStats(this.wave, this.kills);
      }
    }
  }

  private monsterStrike(m: Monster) {
    const p = this.player;
    const now = this.time.now;
    if (Phaser.Math.Distance.Between(m.x, m.y, p.x, p.y) > SLIME.strikeRange) return;
    if (!p.takeDamage(SLIME.damage, now)) return;
    this.floatText(p.x, p.y - 12, String(SLIME.damage), '#ff6b6b');
    this.cameras.main.shake(90, 0.006);
    hud.setHp(p.hp, PLAYER.maxHp);
    if (p.dead) hud.setMessage('쓰러졌습니다', `웨이브 ${this.wave} · 처치 ${this.kills} — R 키로 다시 시작`);
  }

  private startWave() {
    this.wave++;
    this.nextWaveAt = 0;
    const p = this.player;
    if (this.wave > 1) {
      p.hp = Math.min(PLAYER.maxHp, p.hp + PLAYER.maxHp * 0.2);
      hud.setHp(p.hp, PLAYER.maxHp);
    }
    hud.setStats(this.wave, this.kills);

    const count = 2 + this.wave * 2;
    const hp = SLIME.baseHp + SLIME.hpPerWave * (this.wave - 1);
    for (let i = 0; i < count; i++) {
      const pos = this.randomFloor(90);
      this.monsters.add(new Monster(this, pos.x, pos.y, hp, (m) => this.monsterStrike(m)));
    }
  }

  private randomFloor(minDistFromPlayer: number) {
    for (;;) {
      const tx = Phaser.Math.Between(1, MAP_W - 2);
      const ty = Phaser.Math.Between(1, MAP_H - 2);
      if (this.layer.getTileAt(tx, ty)?.index === WALL) continue;
      const x = tx * TILE + TILE / 2;
      const y = ty * TILE + TILE / 2;
      if (Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) >= minDistFromPlayer) return { x, y };
    }
  }

  private buildMap() {
    const rng = new Phaser.Math.RandomDataGenerator(['arena-1']);
    const cx = MAP_W / 2;
    const cy = MAP_H / 2;
    const data: number[][] = [];
    for (let y = 0; y < MAP_H; y++) {
      const row: number[] = [];
      for (let x = 0; x < MAP_W; x++) {
        const border = x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1;
        const nearSpawn = Math.abs(x - cx) < 4 && Math.abs(y - cy) < 4;
        if (border || (!nearSpawn && rng.frac() < 0.05)) row.push(WALL);
        else row.push(rng.pick([0, 0, 0, 1, 1, 2]));
      }
      data.push(row);
    }
    return data;
  }

  private floatText(x: number, y: number, text: string, color: string) {
    const t = this.add
      .text(x, y, text, { fontFamily: 'monospace', fontSize: '8px', color, stroke: '#000000', strokeThickness: 2 })
      .setOrigin(0.5)
      .setDepth(10001);
    this.tweens.add({ targets: t, y: y - 12, alpha: 0, duration: 500, onComplete: () => t.destroy() });
  }

  private burst(x: number, y: number, tint: number) {
    const e = this.add.particles(x, y, 'px', {
      speed: { min: 20, max: 70 },
      lifespan: 350,
      tint,
      emitting: false,
    });
    e.setDepth(10000);
    e.explode(10);
    this.time.delayedCall(500, () => e.destroy());
  }
}

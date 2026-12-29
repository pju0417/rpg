import Phaser from 'phaser';
import { SLIME } from '../config';
import type { Player } from './Player';

type Mode = 'idle' | 'chase' | 'windup' | 'recover' | 'stunned';

export class Monster extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  private mode: Mode = 'idle';
  private modeUntil = 0;
  private aggro = false;
  private telegraph: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Image;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    hp: number,
    private onStrike: (m: Monster) => void,
  ) {
    super(scene, x, y, 'slime');
    this.hp = hp;
    this.telegraph = scene.add.image(x, y, 'telegraph').setVisible(false).setDepth(1);
    this.shadow = scene.add.image(x, y + 7, 'shadow');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(12, 8).setOffset(2, 8);
  }

  get alive() {
    return this.hp > 0;
  }

  tick(now: number, player: Player) {
    if (!this.alive) return;
    const dist = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
    if (!player.dead && dist < SLIME.aggroRange) this.aggro = true;
    if (player.dead) this.aggro = false;

    switch (this.mode) {
      case 'stunned':
      case 'recover':
        if (now >= this.modeUntil) this.setMode('idle', now);
        break;
      case 'windup': {
        const t = 1 - (this.modeUntil - now) / SLIME.windup;
        this.telegraph.setScale(0.3 + 0.7 * Math.min(1, t));
        if (now >= this.modeUntil) {
          this.onStrike(this);
          this.setMode('recover', now + SLIME.recover);
        }
        break;
      }
      case 'idle':
      case 'chase':
        if (this.aggro) {
          if (dist < SLIME.attackRange) {
            this.setVelocity(0, 0);
            this.setMode('windup', now + SLIME.windup);
          } else {
            this.mode = 'chase';
            this.scene.physics.moveToObject(this, player, SLIME.speed);
          }
        } else if (now >= this.modeUntil) {
          // wander
          this.mode = 'idle';
          this.modeUntil = now + Phaser.Math.Between(800, 2000);
          if (Math.random() < 0.5) this.setVelocity(0, 0);
          else {
            const a = Math.random() * Math.PI * 2;
            this.setVelocity(Math.cos(a) * SLIME.speed * 0.4, Math.sin(a) * SLIME.speed * 0.4);
          }
        }
        break;
    }

    // squash and stretch while moving
    const hop = this.mode === 'chase' ? Math.sin(now / 90) * 0.12 : 0;
    this.setScale(1 + hop, 1 - hop);
    this.telegraph.setPosition(this.x, this.y + 4);
    this.shadow.setPosition(this.x, this.y + 7);
    this.setDepth(this.y);
  }

  private setMode(mode: Mode, until: number) {
    this.mode = mode;
    this.modeUntil = until;
    this.telegraph.setVisible(mode === 'windup');
    if (mode === 'windup') this.setTint(0xffb0b0);
    else if (mode !== 'stunned') this.clearTint();
  }

  /** Returns true if this hit killed the monster. */
  takeDamage(amount: number, fromX: number, fromY: number, now: number) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.aggro = true;
    const a = Phaser.Math.Angle.Between(fromX, fromY, this.x, this.y);
    this.setVelocity(Math.cos(a) * 140, Math.sin(a) * 140);
    this.setMode('stunned', now + 160);
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(80, () => this.active && this.clearTint());
    if (this.hp > 0) return false;

    this.telegraph.destroy();
    this.shadow.destroy();
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    this.scene.tweens.add({
      targets: this,
      scaleX: 0,
      scaleY: 0,
      alpha: 0,
      duration: 180,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}

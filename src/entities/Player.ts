import Phaser from 'phaser';
import { PLAYER } from '../config';

export class Player extends Phaser.Physics.Arcade.Sprite {
  hp = PLAYER.maxHp;
  dead = false;
  private dodgeUntil = 0;
  private dodgeReadyAt = 0;
  private attackReadyAt = 0;
  private invulnUntil = 0;
  private shadow: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'player');
    this.shadow = scene.add.image(x, y + 7, 'shadow');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(8, 8).setOffset(4, 8);
  }

  isDodging(now: number) {
    return now < this.dodgeUntil;
  }

  isInvulnerable(now: number) {
    return this.dead || now < this.invulnUntil;
  }

  dodgeReadyFraction(now: number) {
    return 1 - (this.dodgeReadyAt - now) / PLAYER.dodgeCooldown;
  }

  /** dir must be normalized or zero. */
  move(dir: Phaser.Math.Vector2, now: number) {
    if (this.dead || this.isDodging(now)) return;
    this.setVelocity(dir.x * PLAYER.speed, dir.y * PLAYER.speed);
  }

  tryDodge(dir: Phaser.Math.Vector2, now: number) {
    if (this.dead || now < this.dodgeReadyAt) return false;
    this.dodgeUntil = now + PLAYER.dodgeDuration;
    this.dodgeReadyAt = now + PLAYER.dodgeCooldown;
    this.invulnUntil = Math.max(this.invulnUntil, this.dodgeUntil);
    this.setVelocity(dir.x * PLAYER.dodgeSpeed, dir.y * PLAYER.dodgeSpeed);
    return true;
  }

  tryAttack(now: number) {
    if (this.dead || this.isDodging(now) || now < this.attackReadyAt) return false;
    this.attackReadyAt = now + PLAYER.attackCooldown;
    return true;
  }

  takeDamage(amount: number, now: number) {
    if (this.isInvulnerable(now)) return false;
    this.hp -= amount;
    this.invulnUntil = now + PLAYER.hurtInvuln;
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.setVelocity(0, 0);
      this.setTint(0x666666);
      this.setAngle(90);
    }
    return true;
  }

  syncVisuals(now: number, aimAngle: number) {
    this.shadow.setPosition(this.x, this.y + 7);
    this.setDepth(this.y);
    if (this.dead) return;
    this.setFlipX(Math.cos(aimAngle) < 0);
    if (this.isDodging(now)) this.setAlpha(0.5);
    else if (now < this.invulnUntil) this.setAlpha(Math.floor(now / 60) % 2 ? 0.4 : 1);
    else this.setAlpha(1);
  }
}

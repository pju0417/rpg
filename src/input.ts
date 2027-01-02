import type { SkillId } from './sim/config';

const SKILL_KEYS: Record<string, SkillId> = { KeyQ: 'bash', KeyW: 'spin', KeyE: 'charge', KeyR: 'shout' };

/** Raw keyboard and mouse state. The game loop turns this into a sim Input each frame. */
export class InputState {
  mouseX = 0;
  mouseY = 0;
  /** Left button held: basic attack. */
  attack = false;
  /** Right button held: walk to the cursor. */
  move = false;
  /** Set on press, cleared by the game loop once consumed, so short taps are never missed. */
  moveClicked = false;
  attackClicked = false;
  dodgeQueued = false;
  skillQueued: SkillId | null = null;
  restartQueued = false;
  qualityQueued = false;

  constructor(target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'Space') {
        e.preventDefault();
        this.dodgeQueued = true;
      }
      if (e.code in SKILL_KEYS) this.skillQueued = SKILL_KEYS[e.code];
      if (e.code === 'Enter') this.restartQueued = true;
      if (e.code === 'KeyG') this.qualityQueued = true;
    });
    window.addEventListener('blur', () => {
      this.attack = false;
      this.move = false;
    });
    window.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    target.addEventListener('mousedown', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      if (e.button === 0) this.attack = this.attackClicked = true;
      if (e.button === 2) this.move = this.moveClicked = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.attack = false;
      if (e.button === 2) this.move = false;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

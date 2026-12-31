/** Raw keyboard and mouse state. The game loop turns this into a sim Input each frame. */
export class InputState {
  private down = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  attack = false;
  /** Set on key press, cleared by the game loop once consumed, so short taps are never missed. */
  dodgeQueued = false;
  restartQueued = false;
  qualityQueued = false;

  constructor(target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.dodgeQueued = true;
      }
      if (e.code === 'KeyR') this.restartQueued = true;
      if (e.code === 'KeyG' && !e.repeat) this.qualityQueued = true;
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => {
      this.down.clear();
      this.attack = false;
    });
    window.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    target.addEventListener('mousedown', (e) => e.button === 0 && (this.attack = true));
    window.addEventListener('mouseup', (e) => e.button === 0 && (this.attack = false));
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get moveX() {
    return Number(this.down.has('KeyD')) - Number(this.down.has('KeyA'));
  }

  /** Positive is toward the camera (south). */
  get moveY() {
    return Number(this.down.has('KeyS')) - Number(this.down.has('KeyW'));
  }
}

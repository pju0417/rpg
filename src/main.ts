import { InputState } from './input';
import { loadAssets } from './render/assets';
import { GameView } from './render/view';
import { PLAYER } from './sim/config';
import { World, type Input } from './sim/world';
import { hud } from './ui/hud';

const STEP = 1 / 60;

async function main() {
  const container = document.getElementById('game')!;
  hud.setMessage('불러오는 중…');
  const assets = await loadAssets();
  hud.setMessage(null);

  const view = new GameView(container, assets);
  const keys = new InputState(container);
  const input: Input = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, attack: false, dodge: false };
  let world!: World;

  const start = () => {
    world = new World((Math.random() * 2 ** 31) | 0);
    view.reset(world);
    hud.setMessage(null);
    hud.setHp(world.player.hp, PLAYER.maxHp);
    hud.setStats(1, 0);
    if (import.meta.env.DEV) Object.assign(window, { __game: { world, view, keys } });
  };
  start();

  let last = performance.now();
  let acc = 0;
  let frames = 0;
  let fpsAt = last;
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    if (keys.restartQueued && world.player.dead) start();
    keys.restartQueued = false;

    input.moveX = keys.moveX;
    input.moveY = keys.moveY;
    input.attack = keys.attack;
    const aim = view.aimPoint(keys.mouseX, keys.mouseY);
    if (aim) {
      input.aimX = aim.x;
      input.aimY = aim.y;
    }

    acc += dt;
    while (acc >= STEP) {
      input.dodge = keys.dodgeQueued;
      keys.dodgeQueued = false;
      world.step(STEP, input);
      acc -= STEP;
    }

    for (const e of world.drainEvents()) {
      view.handleEvent(e, world);
      if (e.type === 'playerHit' || e.type === 'wave') hud.setHp(world.player.hp, PLAYER.maxHp);
      if (e.type === 'wave' || e.type === 'monsterDead') hud.setStats(world.wave, world.kills);
      if (e.type === 'playerDead') {
        hud.setMessage('쓰러졌습니다', `웨이브 ${world.wave} · 처치 ${world.kills} — R 키로 다시 시작`);
      }
    }
    hud.setDodge(world.dodgeReadyFraction());
    view.update(dt, world, acc / STEP);

    frames++;
    if (now - fpsAt >= 500) {
      hud.setFps((frames * 1000) / (now - fpsAt));
      frames = 0;
      fpsAt = now;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

main();

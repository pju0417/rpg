import { InputState } from './input';
import { loadAssets } from './render/assets';
import { GameView, type Quality } from './render/view';
import { PLAYER } from './sim/config';
import { World, type Input } from './sim/world';
import { hud } from './ui/hud';

const STEP = 1 / 60;
const QUALITIES: Quality[] = ['high', 'medium', 'low'];
const QUALITY_LABEL: Record<Quality, string> = { high: '높음', medium: '중간', low: '낮음' };

async function main() {
  const container = document.getElementById('game')!;
  hud.setMessage('불러오는 중…');
  const assets = await loadAssets();
  hud.setMessage(null);

  const saved = localStorage.getItem('quality') as Quality | null;
  let quality: Quality = saved && QUALITIES.includes(saved) ? saved : 'high';
  /** Auto-lowering stops once the player picks a quality by hand. */
  let autoQuality = localStorage.getItem('qualityManual') !== '1';
  const view = new GameView(container, assets, quality);
  const setQuality = (q: Quality) => {
    localStorage.setItem('quality', q);
    // Edge smoothing cannot be switched on a live renderer, so crossing that boundary reloads the page.
    if (GameView.antialias(q) !== GameView.antialias(quality)) return location.reload();
    quality = q;
    view.setQuality(q);
  };
  const gpuWarning = view.softwareRendering
    ? '⚠ 브라우저가 그래픽 카드를 쓰지 않고 있어 느립니다 (하드웨어 가속 확인 필요)'
    : '';
  if (import.meta.env.DEV) console.info('GPU:', view.gpuName || '(알 수 없음)');
  const keys = new InputState(container);
  const input: Input = { aimX: 0, aimY: 0, moveTo: false, attack: false, dodge: false, skill: null };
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
  let slowChecks = 0;
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    if (keys.restartQueued && world.player.dead) start();
    keys.restartQueued = false;

    input.attack = keys.attack || keys.attackClicked;
    keys.attackClicked = false;
    const aim = view.aimPoint(keys.mouseX, keys.mouseY);
    if (aim) {
      input.aimX = aim.x;
      input.aimY = aim.y;
    }
    // A quick click still counts as an order even if the button is already up by this frame.
    input.moveTo = keys.move || keys.moveClicked;
    if (keys.moveClicked && !world.player.dead) view.showMoveMarker(input.aimX, input.aimY);
    keys.moveClicked = false;

    acc += dt;
    while (acc >= STEP) {
      input.dodge = keys.dodgeQueued;
      input.skill = keys.skillQueued;
      keys.dodgeQueued = false;
      keys.skillQueued = null;
      world.step(STEP, input);
      input.moveTo = keys.move;
      input.attack = keys.attack;
      acc -= STEP;
    }

    for (const e of world.drainEvents()) {
      view.handleEvent(e, world);
      if (e.type === 'playerHit' || e.type === 'wave') hud.setHp(world.player.hp, PLAYER.maxHp);
      if (e.type === 'wave' || e.type === 'monsterDead') hud.setStats(world.wave, world.kills);
      if (e.type === 'playerDead') {
        hud.setMessage('쓰러졌습니다', `웨이브 ${world.wave} · 처치 ${world.kills} — Enter 키로 다시 시작`);
      }
    }
    hud.setDodge(world.dodgeReadyFraction());
    hud.setSkills(world);
    view.update(dt, world, acc / STEP);

    if (keys.qualityQueued) {
      keys.qualityQueued = false;
      autoQuality = false;
      localStorage.setItem('qualityManual', '1');
      setQuality(QUALITIES[(QUALITIES.indexOf(quality) + 1) % QUALITIES.length]);
    }

    frames++;
    if (now - fpsAt >= 1000) {
      const fps = (frames * 1000) / (now - fpsAt);
      frames = 0;
      fpsAt = now;
      // Two slow seconds in a row drop the quality one level; it never goes back up on its own.
      slowChecks = fps < 40 ? slowChecks + 1 : 0;
      if (autoQuality && slowChecks >= 2 && quality !== 'low') {
        slowChecks = 0;
        setQuality(QUALITIES[QUALITIES.indexOf(quality) + 1]);
      }
      hud.setFps(fps, QUALITY_LABEL[quality], gpuWarning);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

main();

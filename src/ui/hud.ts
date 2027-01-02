import { SKILL_IDS, SKILLS, type SkillId } from '../sim/config';
import type { World } from '../sim/world';

const el = (id: string) => document.getElementById(id)!;

const SKILL_LABEL: Record<SkillId, [key: string, name: string]> = {
  bash: ['Q', '방패 강타'],
  spin: ['W', '회전 베기'],
  charge: ['E', '돌진'],
  shout: ['R', '전장의 함성'],
};

const slots = SKILL_IDS.map((id) => {
  const slot = document.createElement('div');
  slot.className = 'skill';
  slot.innerHTML = `<div class="cd"></div><b>${SKILL_LABEL[id][0]}</b><span>${SKILL_LABEL[id][1]}</span><i></i>`;
  el('skills').appendChild(slot);
  return { id, slot, cd: slot.querySelector('.cd') as HTMLElement, secs: slot.querySelector('i') as HTMLElement };
});

export const hud = {
  setHp(hp: number, max: number) {
    el('hp-fill').style.width = `${Math.max(0, (hp / max) * 100)}%`;
    el('hp-text').textContent = `체력 ${Math.max(0, Math.ceil(hp))} / ${max}`;
  },
  setDodge(readyFraction: number) {
    el('dodge-fill').style.width = `${Math.min(1, Math.max(0, readyFraction)) * 100}%`;
  },
  setSkills(world: World) {
    for (const s of slots) {
      const left = world.skillCooldownLeft(s.id);
      s.cd.style.height = `${(left / SKILLS[s.id].cooldown) * 100}%`;
      s.secs.textContent = left > 0 ? String(Math.ceil(left)) : '';
      s.slot.classList.toggle('ready', left === 0);
    }
  },
  setStats(wave: number, kills: number) {
    el('stats').innerHTML = `웨이브 ${wave}<br>처치 ${kills}`;
  },
  setFps(fps: number, quality: string, warning: string) {
    el('fps').innerHTML = `${Math.round(fps)} FPS · 화질 ${quality} (G 키로 변경)` + (warning ? `<br>${warning}` : '');
  },
  setMessage(title: string | null, sub = '') {
    el('message').innerHTML = title ? `${title}<small>${sub}</small>` : '';
  },
  /** Shows a number that floats up from a screen position and fades out. */
  floatText(x: number, y: number, text: string, color: string) {
    const d = document.createElement('div');
    d.className = 'floater';
    d.textContent = text;
    d.style.left = `${x}px`;
    d.style.top = `${y}px`;
    d.style.color = color;
    el('hud').appendChild(d);
    setTimeout(() => d.remove(), 650);
  },
};

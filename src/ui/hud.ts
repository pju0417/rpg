const el = (id: string) => document.getElementById(id)!;

export const hud = {
  setHp(hp: number, max: number) {
    el('hp-fill').style.width = `${Math.max(0, (hp / max) * 100)}%`;
    el('hp-text').textContent = `체력 ${Math.max(0, Math.ceil(hp))} / ${max}`;
  },
  setDodge(readyFraction: number) {
    el('dodge-fill').style.width = `${Math.min(1, Math.max(0, readyFraction)) * 100}%`;
  },
  setStats(wave: number, kills: number) {
    el('stats').innerHTML = `웨이브 ${wave}<br>처치 ${kills}`;
  },
  setMessage(title: string | null, sub = '') {
    el('message').innerHTML = title ? `${title}<small>${sub}</small>` : '';
  },
};

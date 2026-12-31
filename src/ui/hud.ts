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

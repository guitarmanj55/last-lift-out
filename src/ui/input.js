// Two floating thumbsticks, plus keyboard and mouse for the computer. Distances are in ring widths.
const RING = 52, DEAD_ZONE = 0.2, FIRE = 0.35, SPRINT = 1.15, FOLLOW = 1.5;

export function stickToInput(left, right) {
  const l = Math.hypot(left.x, left.y), r = Math.hypot(right.x, right.y), moving = l > DEAD_ZONE, k = l > 1 ? 1 / l : 1;
  return {
    mx: moving ? left.x * k : 0, mz: moving ? left.y * k : 0,
    aim: r > DEAD_ZONE ? Math.atan2(right.x, right.y) : moving ? Math.atan2(left.x, left.y) : null,
    fire: r > FIRE, sprint: l > SPRINT, swap: false,
  };
}

export class Controls {
  constructor(pad, knobL, knobR) {
    this.pad = pad;
    this.sticks = [{ el: knobL, id: null, x: 0, y: 0 }, { el: knobR, id: null, x: 0, y: 0 }];
    this.keys = new Set(); this.mouse = { x: 0, y: 0, down: false, used: false }; this.swap = false;
    pad.addEventListener('pointerdown', e => this.down(e));
    pad.addEventListener('pointermove', e => this.move(e));
    for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, e => this.up(e));
    window.addEventListener('keydown', e => { this.keys.add(e.code); if (e.code === 'KeyQ') this.swap = true; });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
  }

  down(e) {
    if (e.pointerType === 'mouse') { this.mouse.down = this.mouse.used = true; return; }
    const s = this.sticks[e.clientX < innerWidth / 2 ? 0 : 1];
    if (s.id !== null) return;
    Object.assign(s, { id: e.pointerId, ox: e.clientX, oy: e.clientY });
    try { this.pad.setPointerCapture(e.pointerId); } catch { /* the finger has already lifted */ }
    this.drag(s, e);
  }

  move(e) {
    if (e.pointerType === 'mouse') { Object.assign(this.mouse, { x: e.clientX, y: e.clientY, used: true }); return; }
    for (const s of this.sticks) if (s.id === e.pointerId) this.drag(s, e);
  }

  drag(s, e) {
    let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
    const l = Math.hypot(dx, dy), max = RING * FOLLOW;
    // Pushed well past the ring, the stick follows the thumb
    if (l > max) { const k = 1 - max / l; s.ox += dx * k; s.oy += dy * k; dx -= dx * k; dy -= dy * k; }
    s.x = dx / RING; s.y = dy / RING;
    const shown = Math.min(1, RING * 1.2 / (Math.hypot(dx, dy) || 1));
    s.el.style.transform = `translate(${s.ox}px,${s.oy}px)`; s.el.style.opacity = 1;
    s.el.firstElementChild.style.transform = `translate(${dx * shown}px,${dy * shown}px)`;
  }

  up(e) {
    if (e.pointerType === 'mouse') this.mouse.down = false;
    for (const s of this.sticks) if (s.id === e.pointerId) this.drop(s);
  }
  drop(s) { Object.assign(s, { id: null, x: 0, y: 0 }); s.el.style.opacity = 0; }
  release() { for (const s of this.sticks) this.drop(s); this.keys.clear(); this.mouse.down = this.swap = false; }

  /** `aimAt(x, y)` turns a mouse position into an angle from the hero. */
  read(aimAt) {
    const [l, r] = this.sticks, k = this.keys, key = (a, b) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0);
    const kx = key('KeyD', 'KeyA'), ky = key('KeyS', 'KeyW'), far = k.has('ShiftLeft') ? 1.3 : 1, n = Math.hypot(kx, ky) || 1;
    const input = stickToInput(l.id === null ? { x: kx / n * far, y: ky / n * far } : l, r);
    if (this.mouse.used && r.id === null) { input.aim = aimAt(this.mouse.x, this.mouse.y); input.fire = this.mouse.down; input.assist = false; }
    input.swap = this.swap;
    l.el.classList.toggle('sprint', input.sprint);
    return input;
  }
}

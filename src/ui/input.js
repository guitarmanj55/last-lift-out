// Two floating thumbsticks, plus keyboard and mouse for the computer. Distances are in ring widths.
const RING = 52, DEAD_ZONE = 0.2, FIRE = 0.35, SPRINT = 1.15;
// How far each thumb may pull before its stick trails along: the left needs room to sprint, the right must reverse quickly
const FOLLOW = [1.25, 1];

/** For a thumb `length` pixels from the stick's centre: how far the centre trails after it, and the push that leaves. */
export function follow(length, max) {
  const shift = Math.max(0, length - RING * max);
  return { shift, push: (length - shift) / RING };
}

/** Which stick a touch here belongs to: 0 moves, 1 fires. */
export const roleAt = (x, width, swapped) => Number((x < width / 2) === swapped);

export function stickToInput(left, right) {
  const l = Math.hypot(left.x, left.y), r = Math.hypot(right.x, right.y), moving = l > DEAD_ZONE, k = l > 1 ? 1 / l : 1;
  return {
    mx: moving ? left.x * k : 0, mz: moving ? left.y * k : 0,
    aim: r > DEAD_ZONE ? Math.atan2(right.x, right.y) : moving ? Math.atan2(left.x, left.y) : null,
    fire: r > FIRE, sprint: l > SPRINT && r <= DEAD_ZONE,
  };
}

export class Controls {
  constructor(pad, knobL, knobR) {
    this.pad = pad;
    this.sticks = [{ el: knobL, max: FOLLOW[0], id: null, x: 0, y: 0 }, { el: knobR, max: FOLLOW[1], id: null, x: 0, y: 0 }];
    this.keys = new Set(); this.mouse = { x: 0, y: 0, down: false, used: false }; this.heal = false; this.active = false; this.swapped = false;
    pad.addEventListener('pointerdown', e => this.down(e));
    pad.addEventListener('pointermove', e => this.move(e));
    for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, e => this.up(e));
    window.addEventListener('keydown', e => { this.keys.add(e.code); if (e.code === 'KeyE') this.heal = true; });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
  }

  down(e) {
    if (e.pointerType === 'mouse') { this.mouse.down = this.mouse.used = true; return; }
    const s = this.sticks[roleAt(e.clientX, innerWidth, this.swapped)];
    if (s.id !== null) return;
    Object.assign(s, { id: e.pointerId, ox: e.clientX, oy: e.clientY });
    try { this.pad.setPointerCapture(e.pointerId); } catch { /* the finger has already lifted */ }
    this.drag(s, e);
  }

  move(e) {
    if (e.pointerType === 'mouse') { Object.assign(this.mouse, { x: e.clientX, y: e.clientY, used: true }); return; }
    // A thumb kept down through a card choice carries on where it is
    if (this.active && e.buttons && this.sticks.every(s => s.id !== e.pointerId)) this.down(e);
    for (const s of this.sticks) if (s.id === e.pointerId) this.drag(s, e);
  }

  drag(s, e) {
    let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
    const l = Math.hypot(dx, dy), { shift } = follow(l, s.max);
    if (shift) { const k = shift / l; s.ox += dx * k; s.oy += dy * k; dx -= dx * k; dy -= dy * k; }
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
  release() { for (const s of this.sticks) this.drop(s); this.keys.clear(); this.mouse.down = this.heal = false; }

  /** `aimAt(x, y)` turns a mouse position into an angle from the hero. */
  read(aimAt) {
    const [l, r] = this.sticks, k = this.keys, key = (a, b) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0);
    const kx = key('KeyD', 'KeyA'), ky = key('KeyS', 'KeyW'), far = k.has('ShiftLeft') ? 1.3 : 1, n = Math.hypot(kx, ky) || 1;
    const input = stickToInput(l.id === null ? { x: kx / n * far, y: ky / n * far } : l, r);
    if (this.mouse.used && r.id === null) { input.aim = aimAt(this.mouse.x, this.mouse.y); input.fire = this.mouse.down; input.assist = false; }
    input.heal = this.heal;
    l.el.classList.toggle('sprint', input.sprint);
    return input;
  }
}

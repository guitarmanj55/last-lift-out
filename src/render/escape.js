// Draws what gets you out: glowing hiding places, things to pick up, the roof and the chopper.
import * as THREE from '../../vendor/three.module.min.js';
import { ROOF } from '../data/roof.js';
import { makeRng } from '../rules/rng.js';
import { puddles } from './city.js';
import { Builder, flatMat, glow, pool } from './kit.js';

const ARRIVES = 14, { range: rand, next: chance } = makeRng(23);
const solid = b => { const m = new THREE.Mesh(b.build(), flatMat()); m.castShadow = m.receiveShadow = true; return m; };
const shine = b => new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));

const PICKUPS = {
  heart: { light: 0xff5a5a, build: b => b.box(0.3, 0.3, 0.16, -0.12, 0.72, 0, 0xe5484d, { rz: 0.78 }).box(0.3, 0.3, 0.16, 0.12, 0.72, 0, 0xe5484d, { rz: 0.78 }).box(0.3, 0.3, 0.16, 0, 0.6, 0, 0xe5484d, { rz: 0.78 }) },
  medkit: { light: 0x8dffb0, build: b => b.box(0.7, 0.46, 0.4, 0, 0.6, 0, 0xe9ece8).box(0.34, 0.1, 0.42, 0, 0.6, 0, 0x2f9a5c).box(0.1, 0.34, 0.42, 0, 0.6, 0, 0x2f9a5c) },
  part: { light: 0x7fd0ee, build: b => { for (let k = 0; k < 4; k++) b.box(0.95, 0.2, 0.26, 0, 0.7, 0, 0x9fc6d6, { rz: k * Math.PI / 4 }); b.box(0.36, 0.36, 0.32, 0, 0.7, 0, 0x33454f); } },
};

export class EscapeView {
  constructor(scene, city) {
    this.scene = scene; this.time = 0;
    this.marks = city.hides.map(h => { const g = glow(0x7fd0ee, 3, 0.5, h.x, 1.1, h.z), p = pool(0x7fd0ee, 5, 5, 0.3, h.x, h.z); scene.add(g, p); return [g, p]; });
    this.geo = Object.fromEntries(Object.entries(PICKUPS).map(([k, v]) => { const b = new Builder(); v.build(b); return [k, b.build()]; }));
    this.mat = flatMat(); this.mat.emissive = new THREE.Color(0x333333);
    this.drops = new Map();
    this.crates = Array.from({ length: city.daily.crates }, () => this.crate());
    this.roof(); this.chopper(); puddles(ROOF.puddles, scene);
  }

  /** A weapon crate: steel with pale bands, its lid off once it is empty. */
  crate() {
    const box = new Builder().box(1.5, 0.6, 0.8, 0, 0.3, 0, 0x56613f).box(0.14, 0.63, 0.83, -0.45, 0.31, 0, 0xcdd3c0).box(0.14, 0.63, 0.83, 0.45, 0.31, 0, 0xcdd3c0), group = new THREE.Group();
    const lid = solid(new Builder().box(1.54, 0.12, 0.84, 0, 0, 0, 0x6d7a50).box(0.3, 0.05, 0.3, 0, 0.08, 0, 0xcdd3c0)), light = glow(0xe8f2d8, 3.6, 0.3, 0, 1.3, 0), floor = pool(0xe8f2d8, 5, 5, 0.32, 0, 0);
    group.add(solid(box), lid, light, floor); this.scene.add(group);
    return { group, lid, light, floor };
  }

  roof() {
    const { bounds: b, units, pad, doors } = ROOF, g = new Builder(), lit = new Builder(), x = pad.x, w = b.x1 - b.x0 + 1, d = b.z1 - b.z0 + 1;
    g.box(w + 1, 30, d + 1, x, -15.02, 0, 0x3a4250);
    for (const s of [-1, 1]) g.box(w + 1, 0.7, 0.4, x, 0.35, s * (d / 2 + 0.2), 0x596270).box(0.4, 0.7, d, x + s * (w / 2 + 0.2), 0.35, 0, 0x596270);
    for (const u of units) { const ux = (u.x0 + u.x1) / 2, uz = (u.z0 + u.z1) / 2, uw = u.x1 - u.x0, ud = u.z1 - u.z0; g.box(uw, u.h, ud, ux, u.h / 2, uz, 0x7b858e); for (let n = 0; n < 4; n++) g.box(uw * 0.8, 0.05, 0.12, ux, u.h + 0.03, uz + (n - 1.5) * ud * 0.2, 0x2c3238); }
    for (const t of doors) g.box(1.6, 0.2, 0.5, t.x, 0.72, t.z + (t.z > 11 ? 0.9 : t.z < -11 ? -0.9 : 0), 0x8a5a3a);
    // The landing pad: a ring of lamps round an H
    for (let n = 0; n < 24; n++) { const a = n / 24 * Math.PI * 2; lit.box(0.8, 0.03, 0.16, pad.x + Math.sin(a) * pad.r, 0.02, pad.z + Math.cos(a) * pad.r, 0xd5dce2, { ry: a }); }
    lit.box(0.4, 0.03, 3, pad.x - 1, 0.02, pad.z, 0xd5dce2).box(0.4, 0.03, 3, pad.x + 1, 0.02, pad.z, 0xd5dce2).box(1.7, 0.03, 0.4, pad.x, 0.02, pad.z, 0xd5dce2);
    // The city far below and around
    for (let n = 0; n < 46; n++) {
      const a = rand(0, Math.PI * 2), r = rand(34, 62), bx = x + Math.sin(a) * r * 1.25, bz = Math.cos(a) * r, h = rand(7, 15), top = bz > 4 ? rand(-14, -7) : rand(-9, 5), bw = rand(6, 11);
      g.box(bw, h * 2, bw, bx, top - h, bz, 0x1b2029);
      for (let k = 0; k < 9; k++) if (chance() < 0.55) lit.box(0.8, 0.9, 0.06, bx + rand(-bw / 2 + 0.7, bw / 2 - 0.7), top - rand(1.2, 10), bz + bw / 2 + 0.03, chance() < 0.6 ? 0x8a6a35 : 0x4a7f8a);
    }
    this.scene.add(solid(g), shine(lit), pool(0xbfd6e6, 26, 22, 0.34, pad.x, pad.z), pool(0xff9440, 16, 14, 0.24, x - 11, 4), pool(0xff9440, 16, 14, 0.24, x + 11, 4));
    for (const sx of [-1, 1]) this.scene.add(glow(0xff4030, 2.4, 0.8, x + sx * 18.4, 1.1, -12.4), glow(0xff4030, 2.4, 0.8, x + sx * 18.4, 1.1, 12.4));
  }

  chopper() {
    const c = this.craft = new THREE.Group(), b = new Builder();
    b.box(3.4, 1.5, 1.7, 0, 0, 0, 0x4f6a57).box(1.3, 1.1, 1.5, -2.1, -0.15, 0, 0x1a262c, { top: 0.72 }).box(4.2, 0.45, 0.45, 3.4, 0.35, 0, 0x4f6a57).box(0.7, 1.4, 0.14, 5.3, 0.9, 0, 0x4f6a57).box(0.5, 0.5, 0.5, 0, 1, 0, 0x2a2f33).box(3.42, 0.3, 1.72, 0, -0.1, 0, 0xd8dcd6);
    for (const s of [-1, 1]) b.box(3.6, 0.1, 0.12, -0.2, -1.25, s * 0.95, 0x22272b).box(0.1, 0.5, 0.1, 0.9, -1, s * 0.85, 0x22272b).box(0.1, 0.5, 0.1, -1.1, -1, s * 0.85, 0x22272b);
    const body = solid(b), r = new Builder();
    for (const a of [0, Math.PI / 2]) r.box(9, 0.05, 0.3, 0, 1.35, 0, 0x15181b, { ry: a });
    this.blades = solid(r); this.blades.castShadow = false;
    const rope = new Builder().box(0.07, 3.6, 0.07, 0, -2.5, 0.9, 0xd9c9a3).box(0.5, 0.08, 0.3, 0, -4.3, 0.9, 0xc2502e);
    this.lamp = glow(0xeaf6ff, 3.5, 0.9, -2.4, -0.9, 0); this.spot = pool(0xeaf6ff, 13, 13, 0.6, 0, 0); this.spot.visible = false;
    c.add(body, this.blades, shine(rope), this.lamp); c.visible = false;
    this.scene.add(c, this.spot);
  }

  update(day, dt) {
    this.time += dt;
    const q = day.quest;
    if (!q) return;
    const beat = 0.5 + 0.5 * Math.sin(this.time * 3);
    q.hides.forEach((h, i) => { const [g, p] = this.marks[i]; g.visible = p.visible = !h.done; g.material.opacity = 0.22 + 0.3 * beat; });
    this.crates.forEach(({ group, lid, light, floor }, i) => {
      const c = day.crates[i];
      group.visible = Boolean(c);
      if (!c) return;
      group.position.set(c.x, 0, c.z); group.rotation.y = i * 1.3; light.visible = floor.visible = !c.open; light.material.opacity = 0.14 + 0.16 * beat;
      if (c.open) { lid.position.set(0, 0.34, 0.66); lid.rotation.x = 1.15; } else { lid.position.set(0, 0.66, 0); lid.rotation.x = 0; }
    });
    for (const [d, m] of this.drops) if (!q.drops.includes(d)) { this.scene.remove(m); m.userData.light.material.dispose(); this.drops.delete(d); }
    for (const d of q.drops) {
      let m = this.drops.get(d);
      if (!m) {
        m = new THREE.Group(); const body = new THREE.Mesh(this.geo[d.kind], this.mat), light = glow(PICKUPS[d.kind].light, 2.2, 0.5, 0, 0.7, 0);
        m.add(body, light); m.userData.light = light; m.position.set(d.x, 0, d.z); this.scene.add(m); this.drops.set(d, m);
      }
      m.position.y = 0.12 * Math.sin(this.time * 4 + d.x); m.children[0].rotation.y = this.time * 2;
      // A heart blinks before it goes
      m.visible = d.kind !== 'heart' || d.t < 24 || Math.sin(this.time * 18) > 0;
    }
    const near = day.roof && (q.roofClock < ARRIVES || day.escaped);
    this.craft.visible = this.spot.visible = Boolean(near);
    if (!near) return;
    const k = 1 - Math.max(0, q.roofClock) / ARRIVES, e = 1 - (1 - k) ** 2, { pad } = ROOF;
    this.craft.position.set(pad.x + 40 * (1 - e), 4.9 + 8 * (1 - e) + Math.sin(this.time * 1.7) * 0.15, pad.z - 0.6 - 9 * (1 - e));
    this.craft.rotation.set(0, 0, 0.16 * (1 - e)); this.blades.rotation.y = this.time * 31;
    this.spot.position.set(this.craft.position.x, 0.03, this.craft.position.z + 1); this.spot.material.opacity = 0.6 * e;
  }
}

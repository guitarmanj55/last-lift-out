// Draws the city: buildings, neon, wrecks, wet road and rain. What is solid is decided in src/data.
import * as THREE from '../../vendor/three.module.min.js';
import { makeRng } from '../rules/rng.js';
import { Builder, canvasTex, clamp, flatMat, glow, pool } from './kit.js';

// Fixed seed: the streets look the same every day
const { range: rand, pick, next: chance } = makeRng(11);

// Each hangs on the south face of a building, at that wall's z
const SIGNS = [
  ['HOTEL', 0xff2d6f, -62, -52], ['LAUNDRY', 0x3aa0ff, -48, -52], ['KARAOKE', 0x9b5cff, -18, -52], ['FISH', 0x21e6d0, 8, -52], ['KEYS', 0xff3b2f, 36, -52], ['BOOKS', 0x39ff88, 62, -52],
  ['NOODLES', 0x21e6d0, -40, -16], ['PAWN', 0xff7a1f, -20, -16], ['BAR', 0xff3b2f, 4, -16], ['ALL NITE', 0x3aa0ff, 12, -16], ['LUCKY 9', 0xff2d6f, 29, -16],
  ['TATTOO', 0x9b5cff, 19, 8], ['TEA', 0x39ff88, 4, 8], ['ARCADE', 0xff2d6f, 33.5, 22], ['CHEMIST', 0x39ff88, 4, 22], ['DENTIST', 0x21e6d0, 55, 22], ['CINEMA', 0xff3b2f, 73, 22], ['FUEL', 0x39ff88, 14, 45],
].map(([t, c, x, z]) => ({ t, c, x, z }));

const WALLS = [0x4a3230, 0x3c3f47, 0x54483a, 0x35434a, 0x4b3a45], LOW = 1.2;
const heroZ = { value: 0 };
/** Anything tagged with a height shrinks to knee height while the hero is behind it. aPart holds its north edge, aMat its height. */
function shrinks(mat) {
  mat.onBeforeCompile = s => {
    s.uniforms.uHeroZ = heroZ;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; attribute float aMat; uniform float uHeroZ;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; if (aMat > 0.) transformed.y *= mix(1., min(1., ${LOW.toFixed(1)} / aMat), smoothstep(-1.5, 1.5, aPart - uHeroZ));`);
  };
  return mat;
}
const wallMat = shrinks(flatMat()), litMat = shrinks(new THREE.MeshBasicMaterial({ vertexColors: true }));
/** Tags everything added since the last call. */
function tag(b, north, height) { for (let i = b.tagged ?? 0; i < b.part.length; i++) { b.part[i] = north; b.mat[i] = height; } b.tagged = b.part.length; }

/** Standing water: dark, still and shinier than the road, with a pale edge so you can find it. */
export function puddles(list, scene) {
  const tex = canvasTex(256, 256, g => {
    g.translate(128, 128); g.beginPath();
    for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = 98 + Math.sin(a * 3 + 1) * 11 + Math.sin(a * 5) * 7; g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.82); }
    g.fillStyle = 'rgba(58,86,116,.85)'; g.fill(); g.strokeStyle = 'rgba(150,180,205,.5)'; g.lineWidth = 3; g.stroke();
  });
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.12, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -1 }), geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  list.forEach((p, i) => { mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 0.011, p.z), q.setFromAxisAngle(up, i * 1.9), new THREE.Vector3(p.r * 1.25, 1, p.r * 1.25))); });
  mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
}

/** Flat patches lying on the road, joined into one mesh. */
class Flat {
  constructor() { this.b = new Builder(); this.uv = []; }
  quad(x0, x1, z0, z1, color, y) {
    const c = new THREE.Color(color);
    for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) { this.b.pos.push(x, y, z); this.b.col.push(c.r, c.g, c.b); this.b.part.push(0); this.b.mat.push(0); this.uv.push(x / 4, z / 4); }
    return this;
  }
  frame(x0, x1, z0, z1, w, color, y) { return this.quad(x0, x1, z0, z0 + w, color, y).quad(x0, x1, z1 - w, z1, color, y).quad(x0, x0 + w, z0, z1, color, y).quad(x1 - w, x1, z0, z1, color, y); }
  mesh(mat) { const g = this.b.build(); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; }
}

export class CityView {
  constructor(scene, city) {
    this.scene = scene; this.city = city; this.time = 0;
    this.daily = new THREE.Group(); scene.add(this.daily);
    this.ground(); this.buildings(); this.props(); this.neon(); this.rain(); puddles(city.puddles, scene);
  }

  ground() {
    const S = 1024, blobs = Array.from({ length: 17 }, () => [rand(0, S), rand(0, S), rand(30, 110), rand(14, 42)]);
    const paint = (g, rough) => {
      g.fillStyle = rough ? '#8f8f8f' : '#2b2f36'; g.fillRect(0, 0, S, S);
      for (let i = 0; i < 9000; i++) {
        const v = (rough ? 110 : 30) + chance() * (rough ? 60 : 32) | 0;
        g.fillStyle = `rgba(${v},${v},${v + (rough ? 0 : 5)},.5)`; g.fillRect(rand(0, S), rand(0, S), rand(1, 4), rand(1, 4));
      }
      if (!rough) {
        g.strokeStyle = '#17191d'; g.lineWidth = 2;
        for (let i = 0; i < 12; i++) { let x = rand(60, S - 60), y = rand(60, S - 60); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) g.lineTo(x += rand(-30, 30), y += rand(-24, 24)); g.stroke(); }
      }
      for (const [x, y, rx, ry] of blobs) for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        g.fillStyle = rough ? 'rgb(38,38,38)' : 'rgba(20,26,36,.42)';
        g.beginPath(); g.ellipse(x + ox, y + oy, rx, ry, 0, 0, 7); g.ellipse(x + ox + rx * 0.6, y + oy + ry * 0.5, rx * 0.6, ry * 0.7, 0, 0, 7); g.fill();
      }
    };
    const map = canvasTex(S, S, g => paint(g, false)), roughnessMap = canvasTex(S, S, g => paint(g, true), false);
    for (const t of [map, roughnessMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 8); }
    const road = new THREE.Mesh(new THREE.PlaneGeometry(200, 160).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughnessMap, metalness: 0.1 }));
    road.receiveShadow = true;

    const slabs = canvasTex(256, 256, g => {
      g.fillStyle = '#767c86'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 900; i++) { const v = 90 + chance() * 60 | 0; g.fillStyle = `rgba(${v},${v},${v + 6},.4)`; g.fillRect(rand(0, 256), rand(0, 256), 3, 3); }
      g.strokeStyle = '#3b4048'; g.lineWidth = 4; for (const x of [0, 128]) for (const y of [0, 128]) g.strokeRect(x, y, 128, 128);
    });
    slabs.wrapS = slabs.wrapT = THREE.RepeatWrapping;
    const paving = new Flat(), paint2 = new Flat(), K = 2.1;
    const block = (x0, x1, z0, z1) => { paving.quad(x0 - K, x1 + K, z0 - K, z1 + K, 0xffffff, 0.004); paint2.frame(x0 - K, x1 + K, z0 - K, z1 + K, 0.18, 0x6e747c, 0.008); };
    for (const [x0, x1] of [[-90, -58], [-47, -12], [-1, 38], [49, 90]]) { for (const [z0, z1] of [[-40, -16], [-2, 22], [34, 70]]) block(x0, x1, z0, z1); }
    block(-90, 90, -70, -52);
    // Six places you learn by their floor
    const lot = (x0, x1, z0, z1, c) => paint2.quad(x0, x1, z0, z1, c, 0.006);
    lot(-80, -59, -0.9, 21, 0x24272c); for (const z of [1.5, 15.5]) for (let x = -78; x < -60; x += 3.2) paint2.quad(x, x + 0.14, z, z + 5, 0x9aa0a8, 0.009); // car park
    // The lido, drained: pale paving, a tiled basin that darkens to the deep end, and lanes
    lot(-45, -15, 1, 20, 0x5d6664); paint2.frame(-42.4, -19.6, 3.6, 17.4, 0.5, 0xc4cbc6, 0.009);
    for (let i = 0; i < 6; i++) paint2.quad(-41.9 + i * 3.633, -38.267 + i * 3.633, 4.1, 16.9, [0x1d4a5e, 0x235568, 0x2a6173, 0x316d7e, 0x387988, 0x408592][i], 0.0085);
    for (let n = 0; n < 5; n++) { const z = 5.7 + n * 2.4; paint2.quad(-40, -21.6, z - 0.13, z + 0.13, 0x12303d, 0.0095).quad(-40.1, -39.9, z - 0.6, z + 0.6, 0x12303d, 0.0095).quad(-21.7, -21.5, z - 0.6, z + 0.6, 0x12303d, 0.0095); }
    lot(-1, 38, 46, 60, 0x34373c); for (const x of [10, 18, 26]) paint2.frame(x - 2.4, x + 2.4, 48.4, 53.6, 0.16, 0xa8553a, 0.009); // fuel
    lot(-1, 38, -2, 22, 0x3a3230); // market
    lot(-80, -59, -27, -16.8, 0x2f2820); // yard
    lot(49, 80, 35, 54, 0x2a2e33); for (let x = 51; x < 80; x += 5.4) paint2.quad(x, x + 0.2, 44, 53, 0xa08a3c, 0.009); // depot
    lot(50, 79, -20.9, -16.4, 0x4a4e55); // tower steps
    // Lane markings
    for (const z of [-46, -9, 28]) for (let x = -76; x < 78; x += 5) if (![-52.5, -6.5, 43.5].some(v => Math.abs(x + 1.4 - v) < 7)) paint2.quad(x, x + 2.7, z - 0.08, z + 0.08, 0x9c8645, 0.008);
    for (const x of [-52.5, -6.5, 43.5]) {
      for (let z = -38; z < 58; z += 5) if (![-9, 28].some(v => Math.abs(z + 1.4 - v) < 8)) paint2.quad(x - 0.08, x + 0.08, z, z + 2.7, 0x9c8645, 0.008);
      for (const z of [-17.5, -0.5, 20.5, 35.5]) for (let i = -4; i < 5; i++) paint2.quad(x + i - 0.3, x + i + 0.3, z - 1.3, z + 1.3, 0x7d828a, 0.008);
    }
    this.scene.add(road, paving.mesh(new THREE.MeshStandardMaterial({ map: slabs, roughness: 0.55, metalness: 0.05, color: 0x8a9099 })), paint2.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })));
  }

  add(b, lit, shadow = true) {
    const m = new THREE.Mesh(b.build(), wallMat); m.castShadow = shadow; m.receiveShadow = true; this.scene.add(m);
    if (lit?.pos.length) this.scene.add(new THREE.Mesh(lit.build(), litMat));
  }

  buildings() {
    // Dark neighbours past the edges, so the city doesn't end in nothing
    const beyond = [-1, 1].flatMap(s => [[-40, -16], [-2, 22], [34, 62]].map(([z0, z1], i) => ({ x0: s < 0 ? -96 : 80, x1: s < 0 ? -80 : 96, z0, z1, h: 7 + i * 2, style: 'plain' })));
    for (const p of [...this.city.buildings, ...beyond]) {
      const b = new Builder(), lit = new Builder();
      if (p.style === 'tower') this.tower(b, lit, p);
      else if (p.style === 'shops') for (let x = p.x0; x < p.x1 - 1;) { let w = rand(7, 11); if (p.x1 - x - w < 6) w = p.x1 - x; this.block(b, lit, x + w / 2, w, p, p.h + rand(-1, 1)); x += w; }
      else this.block(b, lit, (p.x0 + p.x1) / 2, p.x1 - p.x0, p, p.h, p.style);
      this.add(b, lit);
    }
    const b = new Builder();
    // Barricades close every street's end
    for (const s of [-1, 1]) for (const z of [-46, -9, 28]) for (let i = -2; i < 3; i++) b.box(0.9, 1.2, 2.5, s * 79.7, 0.6, z + i * 2.6, 0x5b5a55, { top: 0.55 });
    for (const x of [-52.5, -6.5, 43.5]) for (let i = -2; i < 3; i++) b.box(2.3, 1.1, 0.8, x + i * 2.4, 0.55, 60.3, 0x5b5a55, { top: 0.55 });
    this.add(b);
  }

  block(b, lit, x, w, { z0, z1 }, h, style = 'shops') {
    const wall = pick(WALLS), z = z1 - 0.06, deep = z1 - z0 - 0.1, mid = (z0 + z1) / 2, top = h + 2.4;
    b.box(w - 0.06, h, deep, x, h / 2, mid, wall).box(w, 0.35, deep + 0.1, x, h + 0.1, mid, 0x25272c).box(w - 0.1, 0.3, 0.35, x, 3.1, z + 0.12, 0x24262b);
    // Shopfront: lit glass or a shutter, with an awning
    const open = style === 'kiosk' || (style === 'shops' && chance() < 0.55), sw = w * (style === 'plain' ? 0.4 : 0.62);
    if (open) {
      lit.box(sw, 1.7, 0.06, x - w * 0.08, 1.35, z + 0.05, pick([0x6b4a1f, 0x1d5a58, 0x6a3a2a, 0x4e5a3a]));
      for (let i = -1; i <= 1; i++) b.box(0.09, 1.8, 0.14, x - w * 0.08 + i * sw / 3, 1.35, z + 0.1, 0x1a1b1e);
    } else for (let i = 0; i < 7; i++) b.box(sw, 0.2, 0.1, x - w * 0.08, 0.45 + i * 0.27, z + 0.06 + (i % 2) * 0.03, 0x5a5f66);
    if (style !== 'plain') b.box(sw + 0.4, 0.1, 1.2, x - w * 0.08, 2.6, z + 0.6, pick([0x7a2230, 0x1f5560, 0x6d5420, 0x3d3d44]), { rx: 0.35 });
    b.box(0.9, 2, 0.1, x + w * 0.38, 1, z + 0.05, 0x1c1d20);
    for (let fy = 4.2; fy < h - 0.9; fy += 2.1) {
      for (let fx = -w / 2 + 1.2; fx < w / 2 - 0.6; fx += 1.9) {
        if (chance() < 0.2) lit.box(0.95, 1.2, 0.05, x + fx, fy, z + 0.03, pick([0xc98a3c, 0x8a6a35, 0x4a7f8a]));
        else b.box(0.95, 1.2, 0.05, x + fx, fy, z + 0.03, 0x14171c);
        b.box(1.1, 0.1, 0.2, x + fx, fy - 0.65, z + 0.1, 0x2a2c31);
      }
      for (const s of [-1, 1]) for (let dz = 2; dz < deep - 1; dz += 3.4) (chance() < 0.14 ? lit : b).box(0.05, 1.1, 1, x + s * (w / 2 - 0.02), fy, z0 + dz, chance() < 0.5 ? 0x8a6a35 : 0x14171c);
    }
    // Roofs are what you see most from above
    for (let n = Math.max(1, w * deep / 70 | 0); n--;) b.box(rand(1, 1.8), 0.8, rand(0.9, 1.5), x + rand(-w / 3, w / 3), h + 0.6, mid + rand(-deep / 3, deep / 3), 0x596068);
    if (chance() < 0.4) b.box(1.7, 1.8, 1.7, x - w / 5, h + 1.1, mid - deep / 5, 0x5c4432, { top: 0.85 });
    b.box(w, 0.5, 0.25, x, h + 0.4, z0 + 0.2, 0x31343a).box(w, 0.5, 0.25, x, h + 0.4, z1 - 0.2, 0x31343a);
    tag(b, z0, top); tag(lit, z0, top);
  }

  /** The lift tower: the tallest thing in the city, with lit doors. */
  tower(b, lit, { x0, x1, z0, z1, h }) {
    const x = (x0 + x1) / 2, w = x1 - x0, mid = (z0 + z1) / 2, deep = z1 - z0;
    b.box(w, h, deep, x, h / 2, mid, 0x343b46).box(w + 0.6, 0.5, deep + 0.6, x, h, mid, 0x22262d).box(7, h + 1.5, 1.2, x, (h + 1.5) / 2, z1 + 0.1, 0x272c35).box(5.4, 0.35, 2.6, x, 3.5, z1 + 1, 0x596270);
    for (let y = 5; y < h; y += 1.7) for (let fx = -7.6; fx < 8; fx += 1.5) if (Math.abs(fx) > 3.8) (chance() < 0.28 ? lit : b).box(1.1, 1, 0.06, x + fx, y, z1 + 0.04, chance() < 0.6 ? 0x6f93a8 : 0x141a22);
    for (let y = 5; y < h; y += 2.4) lit.box(0.16, 1.3, 0.06, x - 2.9, y, z1 + 0.74, 0xbfe2f2).box(0.16, 1.3, 0.06, x + 2.9, y, z1 + 0.74, 0xbfe2f2);
    lit.box(3, 2.5, 0.06, x, 1.3, z1 + 0.74, 0xa9c4cf); b.box(0.07, 2.5, 0.08, x, 1.3, z1 + 0.78, 0x11151a).box(0.35, 3, 0.3, x - 1.75, 1.5, z1 + 0.85, 0x1a1e25).box(0.35, 3, 0.3, x + 1.75, 1.5, z1 + 0.85, 0x1a1e25);
    tag(b, z1 - 3, h + 2); tag(lit, z1 - 3, h + 2);
    this.scene.add(pool(0xbfe2f2, 9, 7, 0.34, x, z1 + 3.4)); this.beacon = glow(0xff4030, 5, 0.9, x, 9, z1 + 0.9); this.beaconNorth = z1 - 3; this.scene.add(this.beacon);
  }

  addCar({ x, z, turn: ry, color, police }, to = this.scene) {
    const b = new Builder();
    b.box(4.3, 0.55, 1.85, 0, 0.58, 0, color).box(2.3, 0.6, 1.65, -0.2, 1.12, 0, 0x11161c, { top: 0.78 }).box(1.7, 0.08, 1.25, -0.2, 1.45, 0, color);
    for (const sx of [-1.35, 1.35]) for (const sz of [-0.85, 0.85]) b.box(0.68, 0.68, 0.26, sx, 0.34, sz, 0x0c0c0e);
    b.box(0.1, 0.18, 1.6, 2.16, 0.62, 0, 0xc9c6b0).box(0.1, 0.16, 1.7, -2.16, 0.66, 0, 0x7a1010);
    b.box(0.9, 0.06, 1.5, 1.45, 0.92, 0.1, color, { rz: 0.28 });
    if (police) b.box(1.25, 0.57, 1.87, -0.2, 0.585, 0, 0xe8e8e8).box(0.3, 0.14, 1.2, -0.2, 1.56, 0, 0x222222);
    const m = new THREE.Mesh(b.build(), flatMat());
    m.position.set(x, 0, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true;
    to.add(m);
  }

  /** The lift engineer's: white and boxy, with an orange stripe, a ladder on top and a beacon that lights when it opens. */
  addVan({ x, z, turn }, to) {
    const b = new Builder();
    b.box(3, 1.65, 1.9, -0.65, 1.2, 0, 0xcfd3cf).box(1.15, 0.85, 1.85, 1.42, 0.8, 0, 0xcfd3cf).box(0.95, 0.75, 1.7, 1.2, 1.55, 0, 0x11161c, { top: 0.8 });
    b.box(3.04, 0.3, 1.94, -0.65, 1, 0, 0xd9762b).box(0.05, 1.3, 0.05, -2.17, 1.2, 0, 0x3a3f44).box(0.08, 0.2, 1.7, -2.17, 0.5, 0, 0x7a1010).box(0.08, 0.18, 1.6, 2, 0.75, 0, 0xc9c6b0);
    for (const s of [-0.28, 0.28]) b.box(2.8, 0.08, 0.08, -0.65, 2.16, s, 0x9aa1a6);
    for (let i = 0; i < 7; i++) b.box(0.07, 0.07, 0.56, -1.85 + i * 0.4, 2.16, 0, 0x9aa1a6);
    b.box(0.3, 0.22, 0.3, 0.55, 2.13, 0.68, 0xe08a1e);
    for (const sx of [-1.35, 1.35]) for (const sz of [-0.88, 0.88]) b.box(0.7, 0.7, 0.26, sx, 0.35, sz, 0x0c0c0e);
    const m = new THREE.Mesh(b.build(), flatMat());
    m.position.set(x, 0, z); m.rotation.y = turn; m.castShadow = m.receiveShadow = true;
    to.add(m);
  }

  props() {
    const { parked, walls, stalls, pumps, buses, lamps, trees, hides } = this.city, b = new Builder(), lit = new Builder();
    for (const c of parked) this.addCar(c);
    for (const r of walls) {
      const w = r.x1 - r.x0, d = r.z1 - r.z0, x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2, long = Math.max(w, d), flat = w > d;
      const lido = r.x0 >= -45 && r.x1 <= -15 && r.z0 >= 1 && r.z1 <= 20.2;
      // Round the lido, a low white wall with a blue tile band
      if (lido) { b.box(w, 0.95, d, x, 0.475, z, 0xa9b0ac).box(w + 0.08, 0.16, d + 0.08, x, 0.72, z, 0x2f7488).box(w + 0.14, 0.1, d + 0.14, x, 1, z, 0xc4cbc6); continue; }
      b.box(w, 0.75, d, x, 0.37, z, 0x46484c);
      for (let i = 0; i <= long; i += 2) b.box(0.07, 1.5, 0.07, flat ? r.x0 + i : x, 0.75, flat ? z : r.z0 + i, 0x6b747d);
      b.box(flat ? w : 0.05, 0.05, flat ? 0.05 : d, x, 1.45, z, 0x59626b);
    }
    // Starting blocks at the shallow end, a springboard over the deep end, and two lifebelts
    for (let n = 0; n < 5; n++) b.box(0.55, 0.28, 0.6, -19.3, 0.14, 5.7 + n * 2.4, 0xc4cbc6).box(0.5, 0.04, 0.5, -19.3, 0.3, 5.7 + n * 2.4, 0xb5482e);
    for (const s of [-0.34, 0.34]) b.box(0.08, 1.5, 0.08, -42.9, 0.75, 10.5 + s, 0x8b9197);
    b.box(3, 0.08, 0.5, -41.6, 1.05, 10.5, 0xd0d5d0);
    for (const x of [-39, -21]) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; b.box(0.3, 0.14, 0.12, x + Math.cos(a) * 0.32, 0.62 + Math.sin(a) * 0.32, 1.28, k % 2 ? 0xd8dcd6 : 0xc2502e, { rz: a + Math.PI / 2 }); }
    for (const r of stalls) {
      const w = r.x1 - r.x0, d = r.z1 - r.z0, x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2;
      b.box(w, 0.85, d, x, 0.42, z, 0x5a4230).box(w + 0.1, 0.08, d + 0.1, x, 0.88, z, 0x7a5a3c);
      for (let n = 0; n < 7; n++) b.box(0.34, 0.26, 0.34, x + rand(-w / 2 + 0.25, w / 2 - 0.25), 1.04, z + rand(-d / 2 + 0.25, d / 2 - 0.25), pick([0x8a3324, 0x4f7a35, 0xa9742c, 0x7f8a90]), { ry: rand(0, 2) });
      lit.box(0.2, 0.28, 0.2, x, 1.5, z, 0xffb070); this.scene.add(glow(0xff9a50, 2.4, 0.5, x, 1.5, z), pool(0xff8a40, 7, 7, 0.2, x, z));
    }
    for (const r of pumps) { const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2; b.box(0.8, 1.6, 1.5, x, 0.8, z, 0xb8bdc2).box(0.84, 0.3, 1.54, x, 1.5, z, 0xa03a2a).box(0.14, 4.6, 0.14, x, 2.3, z, 0x8b9197); lit.box(0.86, 0.3, 0.7, x, 1.1, z, 0x9fe0c0); this.scene.add(pool(0xbfe8d8, 9, 9, 0.26, x, z)); }
    // The canopy is only its frame, so it never hides you
    for (const z of [48.6, 53.4]) b.box(22, 0.3, 0.25, 18, 4.6, z, 0xa03a2a); for (const x of [7.1, 28.9]) b.box(0.25, 0.3, 4.8, x, 4.6, 51, 0xa03a2a);
    for (const { x, z } of trees) { b.box(1.5, 0.16, 1.5, x, 0.08, z, 0x2a2118).box(0.26, 2.6, 0.26, x, 1.3, z, 0x3a2c20, { top: 0.6 }); for (let n = 0; n < 5; n++) b.box(0.09, 1.3, 0.09, x + rand(-0.4, 0.4), 2.7, z + rand(-0.4, 0.4), 0x3a2c20, { rx: rand(-0.8, 0.8), rz: rand(-0.8, 0.8) }); }
    for (const { x, z, kind } of hides) this.hide(b, lit, x, z, kind);
    tag(b, 0, 0); tag(lit, 0, 0);
    for (const r of buses) {
      const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2;
      b.box(10, 2.3, 2.5, x, 1.65, z, 0x8a2f2a).box(9.8, 0.12, 2.3, x, 2.85, z, 0xb7b3a6).box(10.04, 0.7, 2.54, x, 2.05, z, 0x10151b);
      for (const sx of [-3.4, 3.2]) for (const sz of [-1.05, 1.05]) b.box(0.95, 0.95, 0.4, x + sx, 0.48, z + sz, 0x0c0c0e);
      tag(b, r.z0, 3);
    }
    this.lamps = lamps.map(({ x, z, faulty }) => {
      b.box(0.14, 5, 0.14, x, 2.5, z, 0x33383e).box(0.12, 0.12, 1.6, x, 5, z + 0.7, 0x33383e);
      const lamp = [glow(0xffa24a, 2.6, 0.8, x, 4.9, z + 1.4), pool(0xff9440, 15, 12, 0.42, x, z + 2)];
      this.scene.add(...lamp); return { lamp, dud: faulty };
    });
    for (let i = 0; i < 420; i++) b.box(rand(0.1, 0.45), 0.05, rand(0.1, 0.4), rand(-78, 78), 0.03, rand(-51, 59), pick([0x55534c, 0x33363a, 0x6d6a5e, 0x4a2d25]), { ry: rand(0, 3) });
    tag(b, 0, 0);
    this.add(b, lit);
    // Floodlights over the open ground
    for (const [x, z, w, d, c] of [[-37, 10.5, 24, 24, 0x9fc4d8], [-23, 10.5, 24, 24, 0x9fc4d8], [-69, 10, 24, 24, 0x8fa6c8], [-69, -21, 20, 12, 0xd8955a], [64, 42, 30, 18, 0xa9b4c8], [-70, 28, 22, 16, 0xff9440]]) this.scene.add(pool(c, w, d, 0.24, x, z));
    this.policeA = glow(0xff2222, 5, 0, 0, 1.9, 0); this.policeB = glow(0x2255ff, 5, 0, 0, 1.9, 0);
    this.police = new THREE.PointLight(0xff2222, 0, 17, 1.6);
    this.scene.add(this.policeA, this.policeB, this.police);
  }

  /** Somewhere a lift part may be: always marked with pale blue tape. */
  hide(b, lit, x, z, kind) {
    if (kind === 'locker') { for (const o of [-0.38, 0.38]) b.box(0.72, 1.7, 0.7, x + o, 0.85, z, 0x4d6470).box(0.5, 0.05, 0.05, x + o, 1.35, z + 0.37, 0x1a2026); }
    else if (kind === 'skip') b.box(1.5, 0.95, 1.2, x, 0.5, z, 0x36506a, { top: 1.12 }).box(1.3, 0.2, 1, x, 0.95, z, 0x23282c);
    else b.box(1.3, 0.55, 1, x, 0.28, z, 0x3d4a3a).box(0.95, 0.5, 0.8, x - 0.1, 0.8, z, 0x55604a, { ry: 0.25 }).box(0.5, 0.35, 0.5, x + 0.2, 1.2, z, 0x3d4a3a, { ry: -0.3 });
    lit.box(1.52, 0.09, 0.06, x, 0.62, z + 0.64, 0x7fd0ee);
  }

  /** Puts out this day's wrecks and barricades. */
  setDay({ city }) {
    for (const m of this.daily.children) m.geometry.dispose();
    this.daily.clear();
    if (!city.wrecks) return; // the roof has none
    for (const c of city.wrecks) if (c.van) this.addVan(c, this.daily); else this.addCar(c, this.daily);
    const b = new Builder();
    for (const r of city.barricades) {
      const flat = r.x1 - r.x0 > 1;
      for (let i = -1; i < 2; i++) b.box(flat ? 1.25 : 0.55, 0.95, flat ? 0.55 : 1.25, r.x + (flat ? i * 1.33 : 0), 0.47, r.z + (flat ? 0 : i * 1.33), i ? 0x8d8f8c : 0xa8482e, { top: 0.6 });
    }
    if (b.pos.length) { const m = new THREE.Mesh(b.build(), wallMat); m.castShadow = m.receiveShadow = true; this.daily.add(m); }
    const p = city.wrecks.find(c => c.police);
    this.hasPolice = Boolean(p);
    if (p) { this.policeA.position.set(p.x, 1.9, p.z - 0.5); this.policeB.position.set(p.x, 1.9, p.z + 0.5); this.police.position.set(p.x, 2.6, p.z); }
  }

  neon() {
    for (const s of SIGNS) {
      const css = `#${s.c.toString(16).padStart(6, '0')}`;
      const tex = canvasTex(512, 160, (g, w, h) => {
        g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
        g.font = '700 92px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = css; g.shadowBlur = 26; g.strokeStyle = css; g.lineWidth = 9;
        g.strokeRect(16, 16, w - 32, h - 32); g.strokeText(s.t, w / 2, h / 2 + 4, w - 70);
        g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.strokeText(s.t, w / 2, h / 2 + 4, w - 70);
      });
      s.mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.44), new THREE.MeshBasicMaterial({ map: tex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      s.mesh.position.set(s.x, 3.9, s.z + 0.8); s.mesh.rotation.x = -0.5;
      s.halo = glow(s.c, 9, 0.3, s.x, 3.9, s.z + 1);
      s.pool = pool(s.c, 9, 9, 0.3, s.x, s.z + 3.6);
      this.scene.add(s.mesh, s.halo, s.pool);
    }
    this.neonLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 15, 1.5); this.scene.add(l); return l; });
  }

  rain() {
    const n = 260, pos = [], end = [];
    for (let i = 0; i < n; i++) { const p = [rand(0, 34), rand(0, 12), rand(0, 24)]; pos.push(...p, ...p); end.push(0, 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 1));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Vector3() } },
      vertexShader: `attribute float aEnd; uniform float uT; uniform vec3 uC; varying float vA;
        void main(){ vec3 b = vec3(34.,12.,24.); vec3 p = position; p.y -= uT*11.; p.x += uT*1.;
          vec3 o = vec3(uC.x-17., 0., uC.z-12.); p = mod(p - o, b) + o; p.y += aEnd*.55; p.x -= aEnd*.05; vA = aEnd;
          gl_Position = projectionMatrix * viewMatrix * vec4(p,1.); }`,
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(vec3(.55,.68,.85)*.19*vA, 1.); }',
    });
    this.drops = new THREE.LineSegments(g, this.rainMat);
    this.drops.frustumCulled = false;
    this.scene.add(this.drops);
  }

  update(dt, px, pz) {
    this.time += dt; heroZ.value = pz;
    const t = this.time;
    this.rainMat.uniforms.uT.value = t % 600;
    this.rainMat.uniforms.uC.value.set(px, 0, pz);
    // Three real lights serve the three nearest signs, fading with distance so swaps don't pop
    const far = s => Math.hypot(s.x - px, s.z + 4 - pz), near = [...SIGNS].sort((a, b) => far(a) - far(b));
    this.neonLights.forEach((l, i) => {
      const s = near[i], cut = Math.min(20, far(near[3]));
      l.color.set(s.c); l.position.set(s.x, 3.2, s.z + 2.6);
      l.intensity = 46 * clamp((cut - far(s)) / 9, 0, 1) * (s.dim ?? 1);
    });
    for (const s of SIGNS) {
      s.dim = s.t === 'BAR' || s.t === 'PAWN' ? (Math.sin(t * 31 + s.x) + Math.sin(t * 7.3 + s.x) > 1.55 ? 0.15 : 1) : 1;
      // A sign goes with its wall when the hero walks behind it
      s.mesh.visible = s.halo.visible = pz > s.z - 4;
      s.mesh.material.opacity = s.dim; s.halo.material.opacity = 0.3 * s.dim; s.pool.material.opacity = 0.3 * s.dim;
    }
    for (const { lamp, dud } of this.lamps) if (dud) { const on = Math.sin(t * 23) + Math.sin(t * 3.1) > 0.2 ? 1 : 0.1; lamp[0].material.opacity = 0.8 * on; lamp[1].material.opacity = 0.42 * on; }
    this.beacon.visible = pz > this.beaconNorth; this.beacon.material.opacity = 0.35 + 0.55 * Math.max(0, Math.sin(t * 2.4));
    if (!this.hasPolice) { this.police.intensity = this.policeA.material.opacity = this.policeB.material.opacity = 0; return; }
    const ph = (t * 2.2) % 1, red = ph < 0.5, k = Math.abs(Math.sin(ph * Math.PI * 4)) ** 2;
    this.police.color.set(red ? 0xff2020 : 0x2450ff); this.police.intensity = 75 * k;
    this.policeA.material.opacity = red ? k : 0; this.policeB.material.opacity = red ? 0 : k;
  }
}


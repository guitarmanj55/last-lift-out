// Draws the city: buildings, neon, wrecks, wet road and rain. What is solid is decided in src/data.
import * as THREE from '../../vendor/three.module.min.js';
import { makeRng } from '../rules/rng.js';
import { Builder, canvasTex, clamp, flatMat, glow, pool } from './kit.js';

// Fixed seed: the streets look the same every day
const { range: rand, pick, next: chance } = makeRng(11);

const SIGNS = [
  { t: 'HOTEL', c: 0xff2d6f, x: -52 }, { t: 'NOODLES', c: 0x21e6d0, x: -34 }, { t: 'PAWN', c: 0xffb01f, x: -22 },
  { t: 'BAR', c: 0xff3b2f, x: -5 }, { t: 'ALL NITE', c: 0x3aa0ff, x: 6 }, { t: 'LUCKY 9', c: 0xff2d6f, x: 24 },
  { t: 'TATTOO', c: 0x9b5cff, x: 35 }, { t: 'CHEMIST', c: 0x39ff88, x: 52 },
];

export class CityView {
  constructor(scene, city) {
    this.scene = scene; this.plan = city.scene;
    this.time = 0;
    this.ground();
    this.buildings();
    this.props();
    this.neon();
    this.rain();
  }

  ground() {
    const S = 1024;
    const blobs = Array.from({ length: 15 }, () => [rand(0, S), rand(190, 860), rand(30, 110), rand(14, 42)]);
    const paint = (g, rough) => {
      g.fillStyle = rough ? '#8f8f8f' : '#2b2f36'; g.fillRect(0, 0, S, S);
      for (let i = 0; i < 9000; i++) {
        const v = (rough ? 110 : 30) + chance() * (rough ? 60 : 32) | 0;
        g.fillStyle = `rgba(${v},${v},${v + (rough ? 0 : 5)},.5)`; g.fillRect(rand(0, S), rand(0, S), rand(1, 4), rand(1, 4));
      }
      // Pavements top and bottom: the tile is 20 m square, centred on the road
      for (const [y, h] of [[0, 210], [815, 209]]) {
        g.fillStyle = rough ? '#a8a8a8' : '#454a52'; g.fillRect(0, y, S, h);
        g.strokeStyle = rough ? '#777' : '#2a2e34'; g.lineWidth = 3;
        for (let x = 0; x < S; x += 102.4) for (let r = 0; r < 2; r++) g.strokeRect(x, y + r * 105, 102.4, 105);
      }
      g.fillStyle = rough ? '#999' : '#6e747c'; g.fillRect(0, 205, S, 9); g.fillRect(0, 811, S, 9);
      if (!rough) {
        g.strokeStyle = '#17191d'; g.lineWidth = 2;
        for (let i = 0; i < 12; i++) { let x = rand(0, S), y = rand(220, 800); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) g.lineTo(x += rand(-30, 30), y += rand(-24, 24)); g.stroke(); }
      }
      g.fillStyle = rough ? '#777' : '#b79a48';
      for (let x = 40; x < S; x += 256) g.fillRect(x, 508, 140, 8);
      for (const [x, y, rx, ry] of blobs) for (const ox of [-S, 0, S]) {
        g.fillStyle = rough ? 'rgb(38,38,38)' : 'rgba(20,26,36,.42)';
        g.beginPath(); g.ellipse(x + ox, y, rx, ry, 0, 0, 7); g.ellipse(x + ox + rx * 0.6, y + ry * 0.5, rx * 0.6, ry * 0.7, 0, 0, 7); g.fill();
      }
    };
    const map = canvasTex(S, S, g => paint(g, false)), roughnessMap = canvasTex(S, S, g => paint(g, true), false);
    for (const t of [map, roughnessMap]) { t.wrapS = THREE.RepeatWrapping; t.repeat.set(8, 1); }
    const road = new THREE.Mesh(new THREE.PlaneGeometry(160, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughnessMap, metalness: 0.1 }));
    road.receiveShadow = true;
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(170, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x15181d }));
    lot.position.y = -0.03; lot.receiveShadow = true;
    this.scene.add(road, lot);
  }

  buildings() {
    const b = new Builder(), lit = new Builder();
    const edges = [-this.plan.end - 14, ...this.plan.alleys.flatMap(a => [a - this.plan.halfAlley, a + this.plan.halfAlley]), this.plan.end + 14];
    for (let i = 0; i < edges.length; i += 2) {
      let x = edges[i];
      const end = edges[i + 1];
      while (x < end - 1) {
        let w = rand(7, 11);
        if (end - x - w < 6) w = end - x;
        this.block(b, lit, x + w / 2, w, rand(5.5, 11));
        x += w;
      }
    }
    // Low wall and fence along the south edge, so nothing tall hides the player
    for (let x = -this.plan.end - 10; x < this.plan.end + 10; x += 4) {
      b.box(3.9, 0.7, 0.3, x, 0.35, 9.5, pick([0x3a3d42, 0x33363b, 0x40403e]));
      b.box(0.08, 1.5, 0.08, x - 1.9, 0.9, 9.5, 0x565c64);
    }
    // Barricades close both ends
    for (const s of [-1, 1]) for (let z = -8; z < 9; z += 2.6) b.box(0.8, 1.1, 2.3, s * (this.plan.end + 1.4), 0.55, z, 0x5b5a55, { top: 0.55 });
    const mesh = new THREE.Mesh(b.build(), flatMat());
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh, new THREE.Mesh(lit.build(), new THREE.MeshBasicMaterial({ vertexColors: true })));
  }

  block(b, lit, x, w, h) {
    const wall = pick([0x4a3230, 0x3c3f47, 0x54483a, 0x35434a, 0x4b3a45]), z = -9.2;
    b.box(w - 0.06, h, 9, x, h / 2, z - 4.5, wall);
    b.box(w, 0.35, 9.2, x, h + 0.1, z - 4.5, 0x25272c);
    b.box(w - 0.1, 0.3, 0.35, x, 3.1, z + 0.12, 0x24262b);
    // Shopfront: lit glass or a shutter, with an awning
    const open = chance() < 0.55, sw = w * 0.62;
    if (open) {
      lit.box(sw, 1.7, 0.06, x - w * 0.08, 1.35, z + 0.05, pick([0x6b4a1f, 0x1d5a58, 0x6a3a2a, 0x4e5a3a]));
      for (let i = -1; i <= 1; i++) b.box(0.09, 1.8, 0.14, x - w * 0.08 + i * sw / 3, 1.35, z + 0.1, 0x1a1b1e);
    } else for (let i = 0; i < 7; i++) b.box(sw, 0.2, 0.1, x - w * 0.08, 0.45 + i * 0.27, z + 0.06 + (i % 2) * 0.03, 0x5a5f66);
    b.box(sw + 0.4, 0.1, 1.2, x - w * 0.08, 2.6, z + 0.6, pick([0x7a2230, 0x1f5560, 0x6d5420, 0x3d3d44]), { rx: 0.35 });
    b.box(0.9, 2, 0.1, x + w * 0.38, 1, z + 0.05, 0x1c1d20);
    for (let fy = 4.2; fy < h - 0.9; fy += 2.1) for (let fx = -w / 2 + 1.2; fx < w / 2 - 0.6; fx += 1.9) {
      if (chance() < 0.2) lit.box(0.95, 1.2, 0.05, x + fx, fy, z + 0.03, pick([0xc98a3c, 0x8a6a35, 0x4a7f8a]));
      else b.box(0.95, 1.2, 0.05, x + fx, fy, z + 0.03, 0x14171c);
      b.box(1.1, 0.1, 0.2, x + fx, fy - 0.65, z + 0.1, 0x2a2c31);
    }
    b.box(1.3, 0.8, 1.1, x + rand(-w / 4, w / 4), h + 0.6, z - rand(2, 6), 0x596068);
    if (chance() < 0.4) b.box(1.7, 1.8, 1.7, x - w / 5, h + 1.5, z - 5, 0x5c4432, { top: 0.85 });
  }

  addCar({ x, z, turn: ry, color, police }) {
    const b = new Builder();
    b.box(4.3, 0.55, 1.85, 0, 0.58, 0, color).box(2.3, 0.6, 1.65, -0.2, 1.12, 0, 0x11161c, { top: 0.78 }).box(1.7, 0.08, 1.25, -0.2, 1.45, 0, color);
    for (const sx of [-1.35, 1.35]) for (const sz of [-0.85, 0.85]) b.box(0.68, 0.68, 0.26, sx, 0.34, sz, 0x0c0c0e);
    b.box(0.1, 0.18, 1.6, 2.16, 0.62, 0, 0xc9c6b0).box(0.1, 0.16, 1.7, -2.16, 0.66, 0, 0x7a1010);
    b.box(0.9, 0.06, 1.5, 1.45, 0.92, 0.1, color, { rz: 0.28 });
    if (police) b.box(1.25, 0.57, 1.87, -0.2, 0.585, 0, 0xe8e8e8).box(0.3, 0.14, 1.2, -0.2, 1.56, 0, 0x222222);
    const m = new THREE.Mesh(b.build(), flatMat());
    m.position.set(x, 0, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
  }

  props() {
    for (const car of this.plan.cars) this.addCar(car);
    this.policeA = glow(0xff2222, 5, 0, 10, 1.9, -3.7); this.policeB = glow(0x2255ff, 5, 0, 10, 1.9, -2.7);
    this.police = new THREE.PointLight(0xff2222, 0, 17, 1.6); this.police.position.set(10, 2.6, -3.2);
    this.scene.add(this.policeA, this.policeB, this.police);

    const b = new Builder();
    for (const { x } of this.plan.bins) {
      b.box(2, 1.15, 1.1, x, 0.6, -7.8, pick([0x2f5140, 0x36506a])).box(2.1, 0.12, 1.2, x, 1.2, -7.8, 0x1d2024, { rx: 0.08 });
      for (let i = 0; i < 3; i++) b.box(0.45, 0.4, 0.45, x + rand(-1.8, 1.8), 0.2, -7 + rand(-0.4, 0.4), 0x17181b, { top: 0.6, ry: rand(0, 3) });
    }
    this.lamps = [];
    for (const { x, faulty } of this.plan.lamps) {
      b.box(0.14, 5, 0.14, x, 2.5, 8.9, 0x33383e).box(0.12, 0.12, 1.6, x, 5, 8.2, 0x33383e);
      const lamp = [glow(0xffa24a, 2.6, 0.8, x, 4.9, 7.5), pool(0xff9440, 11, 9, 0.24, x, 6.4)];
      this.scene.add(...lamp); this.lamps.push({ lamp, dud: faulty });
    }
    for (let i = 0; i < 90; i++) b.box(rand(0.1, 0.45), 0.05, rand(0.1, 0.4), rand(-this.plan.end, this.plan.end), 0.03, rand(-8, 8.5), pick([0x55534c, 0x33363a, 0x6d6a5e, 0x4a2d25]), { ry: rand(0, 3) });
    const m = new THREE.Mesh(b.build(), flatMat());
    m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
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
      s.mesh.position.set(s.x, 3.9, -8.2); s.mesh.rotation.x = -0.5;
      s.halo = glow(s.c, 9, 0.3, s.x, 3.9, -8);
      s.pool = pool(s.c, 9, 9, 0.3, s.x, -5.2);
      this.scene.add(s.mesh, s.halo, s.pool);
    }
    this.neonLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 15, 1.5); this.scene.add(l); return l; });
  }

  rain() {
    const n = 420, pos = [], end = [];
    for (let i = 0; i < n; i++) { const p = [rand(0, 34), rand(0, 12), rand(0, 24)]; pos.push(...p, ...p); end.push(0, 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new THREE.Float32BufferAttribute(end, 1));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Vector3() } },
      vertexShader: `attribute float aEnd; uniform float uT; uniform vec3 uC; varying float vA;
        void main(){ vec3 b = vec3(34.,12.,24.); vec3 p = position; p.y -= uT*17.; p.x += uT*1.6;
          vec3 o = vec3(uC.x-17., 0., uC.z-12.); p = mod(p - o, b) + o; p.y += aEnd*.55; p.x -= aEnd*.05; vA = aEnd;
          gl_Position = projectionMatrix * viewMatrix * vec4(p,1.); }`,
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(vec3(.55,.68,.85)*.24*vA, 1.); }',
    });
    this.drops = new THREE.LineSegments(g, this.rainMat);
    this.drops.frustumCulled = false;
    this.scene.add(this.drops);
  }

  update(dt, px, pz) {
    this.time += dt;
    const t = this.time;
    this.rainMat.uniforms.uT.value = t % 600;
    this.rainMat.uniforms.uC.value.set(px, 0, pz);
    // Three real lights serve the three nearest signs, fading with distance so swaps don't pop
    const near = [...SIGNS].sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px));
    this.neonLights.forEach((l, i) => {
      const s = near[i], cut = Math.abs(near[3].x - px);
      l.color.set(s.c); l.position.set(s.x, 3.2, -6.4);
      l.intensity = 46 * clamp((cut - Math.abs(s.x - px)) / 9, 0, 1) * (s.dim ?? 1);
    });
    for (const s of SIGNS) {
      s.dim = s.t === 'BAR' || s.t === 'PAWN' ? (Math.sin(t * 31 + s.x) + Math.sin(t * 7.3 + s.x) > 1.55 ? 0.15 : 1) : 1;
      s.mesh.material.opacity = s.dim; s.halo.material.opacity = 0.3 * s.dim; s.pool.material.opacity = 0.3 * s.dim;
    }
    for (const { lamp, dud } of this.lamps) if (dud) { const on = Math.sin(t * 23) + Math.sin(t * 3.1) > 0.2 ? 1 : 0.1; lamp[0].material.opacity = 0.8 * on; lamp[1].material.opacity = 0.24 * on; }
    const ph = (t * 2.2) % 1, red = ph < 0.5, k = Math.abs(Math.sin(ph * Math.PI * 4)) ** 2;
    this.police.color.set(red ? 0xff2020 : 0x2450ff); this.police.intensity = 75 * k;
    this.policeA.material.opacity = red ? k : 0; this.policeB.material.opacity = red ? 0 : k;
  }
}


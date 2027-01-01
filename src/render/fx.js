// Effects: blood, casings, tracers, muzzle flash and explosions, all driven by the day's events.
import * as THREE from '../../vendor/three.module.min.js';
import { canvasTex, glow, haloTex, rand } from './kit.js';

const BITS = 420, STAINS = 240, TRACERS = 96, FLAMES = 170, OILS = 48, WARM = 0xffd9a0;

export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
    const inst = (geo, mat, n) => {
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      this.m.makeScale(0, 0, 0);
      for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, this.m); mesh.setColorAt(i, this.c.set(0xffffff)); }
      mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(mesh);
      return mesh;
    };
    this.bitMesh = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), BITS);
    this.bits = Array.from({ length: BITS }, () => ({ life: 0 })); this.bi = 0;

    const splat = canvasTex(128, 128, g => {
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(64, 64, 26, 0, 7); g.fill();
      for (let i = 0; i < 26; i++) { const a = rand(0, 7), d = rand(18, 54); g.beginPath(); g.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rand(1.5, 12 - d / 6), 0, 7); g.fill(); }
    });
    this.stainMesh = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: splat, transparent: true, depthWrite: false, roughness: 0.22, polygonOffset: true, polygonOffsetFactor: -2 }), STAINS);
    this.stainMesh.receiveShadow = true; this.si = 0;

    this.tracerMesh = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), TRACERS);
    this.tracers = Array.from({ length: TRACERS }, () => ({ life: 0 })); this.ti = 0;

    // Flames lean back to face the camera, which never turns
    this.flameMesh = inst(new THREE.PlaneGeometry(1, 1).rotateX(-0.74), new THREE.MeshBasicMaterial({ map: haloTex(), color: 0xff5a10, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), FLAMES);
    this.flameMesh.count = 0;
    this.oilMesh = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: splat, color: 0x120d1c, transparent: true, depthWrite: false, roughness: 0.06, metalness: 0.5, polygonOffset: true, polygonOffsetFactor: -3 }), OILS);
    this.oilMesh.count = 0; this.time = 0;

    this.light = new THREE.PointLight(0xffc27a, 0, 14, 1.6); this.lightFade = 0;
    this.booms = Array.from({ length: 6 }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: 0xff8a30, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
      s.life = 0; scene.add(s); return s;
    });
    this.muzzle = glow(0xffc070, 1.8, 0, 0, 1.4, 0);
    scene.add(this.light, this.muzzle);
  }

  bit(x, y, z, vx, vy, vz, size, color, life = 1.2, long = 1) {
    const i = this.bi = (this.bi + 1) % BITS;
    Object.assign(this.bits[i], { x, y, z, vx, vy, vz, size, life, long, r: rand(0, 6), w: rand(-14, 14) });
    this.bitMesh.setColorAt(i, this.c.set(color)); this.bitMesh.instanceColor.needsUpdate = true;
  }

  blood(x, z, dx, dz, n, force = 1) {
    for (let k = 0; k < n; k++) this.bit(x, rand(0.8, 1.6), z, (dx * rand(1, 6) + rand(-1.6, 1.6)) * force, rand(0.5, 4.5) * force, (dz * rand(1, 6) + rand(-1.6, 1.6)) * force, rand(0.05, 0.13), this.bloody ? (k % 4 ? 0x9c1010 : 0x5d0808) : (k % 4 ? 0x8b8f86 : 0x55584f)); // dust instead, so hits still show
  }

  stain(x, z, size, color = 0x3d0404) {
    const i = this.si = (this.si + 1) % STAINS;
    this.q.setFromAxisAngle(this.v.set(0, 1, 0), rand(0, 6.3));
    this.stainMesh.setMatrixAt(i, this.m.compose(this.v.set(x, 0.012 + i * 0.00006, z), this.q, this.s.set(size, 1, size)));
    this.stainMesh.setColorAt(i, this.c.set(color));
    this.stainMesh.instanceMatrix.needsUpdate = this.stainMesh.instanceColor.needsUpdate = true;
  }

  tracer(x, y, z, dx, dz, len, w, color = WARM, life = 0.07) {
    const i = this.ti = (this.ti + 1) % TRACERS;
    Object.assign(this.tracers[i], { x, y, z, a: Math.atan2(dx, dz), len, w, life, whole: life });
    this.tracerMesh.setColorAt(i, this.c.set(color)); this.tracerMesh.instanceColor.needsUpdate = true;
  }

  clearStains() { this.m.makeScale(0, 0, 0); for (let i = 0; i < STAINS; i++) this.stainMesh.setMatrixAt(i, this.m); this.stainMesh.instanceMatrix.needsUpdate = true; }

  flash(x, y, z, power, fade, color = 0xffc27a) { this.light.position.set(x, y, z); this.light.color.set(color); this.light.intensity = power; this.lightFade = power / fade; this.light.distance = power > 200 ? 26 : 14; }

  /** Lightning: a few crooked stretches from one place to another. */
  zap(a, b) {
    let { x, z } = a;
    for (let n = 1; n <= 4; n++) {
      const nx = a.x + (b.x - a.x) * n / 4 + (n < 4 ? rand(-0.45, 0.45) : 0), nz = a.z + (b.z - a.z) * n / 4 + (n < 4 ? rand(-0.45, 0.45) : 0);
      this.tracer(x, 1.1, z, nx - x, nz - z, Math.hypot(nx - x, nz - z), 0.13, 0x9fd8ff, 0.16); x = nx; z = nz;
    }
  }

  /** Everything burning, and the oil that might. */
  fires(day, dt) {
    this.time += dt;
    let n = 0;
    const h = day.horde, put = (x, y, z, size, k) => { if (n < FLAMES) { const s = size * (0.85 + 0.25 * Math.sin(this.time * 23 + k * 2.4)); this.flameMesh.setMatrixAt(n++, this.m.compose(this.v.set(x + Math.sin(this.time * 9 + k) * 0.08, y, z), this.q.identity(), this.s.set(s * 0.8, 1, s * 1.35))); } };
    for (let i = 0; i < h.cap; i++) if (h.state[i] === 1 && h.burn[i] > 0) { put(h.x[i], 1.5, h.z[i], 2.3 * h.size[i], i); put(h.x[i], 1.1, h.z[i] + 0.1, 1.3 * h.size[i], i + 9); }
    day.oil.forEach((o, i) => { if (o.lit > 0) put(o.x, 0.45, o.z, 3 * Math.min(1, o.lit), i); this.oilMesh.setMatrixAt(i, this.m.compose(this.v.set(o.x, 0.03 + i * 0.0001, o.z), this.q.setFromAxisAngle(this.v.set(0, 1, 0), i * 1.7), this.s.setScalar(2.1))); });
    this.flameMesh.count = n; this.oilMesh.count = day.oil.length;
    this.flameMesh.instanceMatrix.needsUpdate = this.oilMesh.instanceMatrix.needsUpdate = true;
  }

  blast(x, z, r) {
    const s = this.booms.reduce((a, b) => a.life < b.life ? a : b);
    s.life = 0.35; s.position.set(x, 1, z); this.flash(x, 2, z, 190, 0.25, 0xff9a40);
    for (let k = 0; k < 10; k++) { const a = rand(0, 6.3), v = rand(2, 7) * r / 3; this.bit(x, 0.8, z, Math.cos(a) * v, rand(2, 6), Math.sin(a) * v, rand(0.05, 0.13), k % 2 ? 0xff8a30 : 0x2a2320, 0.7); }
  }

  boom(x, z) {
    const s = this.booms.reduce((a, b) => a.life < b.life ? a : b);
    s.life = 0.6; s.position.set(x, 1.4, z);
    this.flash(x, 2.6, z, 620, 0.4, 0xff9a40);
    this.stain(x, z, 5, 0x0d0b0a);
    for (let k = 0; k < 40; k++) { const a = rand(0, 6.3), v = rand(3, 13); this.bit(x, 0.8, z, Math.cos(a) * v, rand(3, 11), Math.sin(a) * v, rand(0.07, 0.24), k % 3 ? 0x2a2320 : 0xb02a1a, rand(1, 2)); }
  }

  gold(x, z) { this.flash(x, 3, z, 420, 1.1, 0xffb52e); }

  /** Returns how hard the event should shake the camera. */
  show(e) {
    if (e.type === 'hit') this.blood(e.x, e.z, e.dx, e.dz, 2);
    if (e.type === 'kill') {
      this.blood(e.x, e.z, e.dx, e.dz, e.hard ? 14 : 7, e.hard ? 1.4 : 1);
      if (this.bloody) this.stain(e.x + e.dx * rand(0.3, 1.4), e.z + e.dz * rand(0.3, 1.4), rand(1, e.hard ? 2.9 : 1.9));
    }
    if (e.type === 'boom') { this.boom(e.x, e.z); return 0.8; }
    if (e.type === 'blast') { this.blast(e.x, e.z, e.r); return 0.16; }
    if (e.type === 'shock') for (const t of e.to) this.zap(e, t);
    if (e.type === 'bite') return 0.25;
    if (e.type !== 'shot') return 0;
    const { wide } = e, big = wide || e.gun === 'rifle' || e.gun === 'revolver', sx = Math.sin(e.aim), sz = Math.cos(e.aim);
    // A stretch that starts at the gun leaves room for the barrel; one from a wall or a zombie doesn't
    for (const r of e.rays) { const skip = Math.hypot(r.x - e.x, r.z - e.z) < 0.5 ? 0.9 : 0; this.tracer(r.x + r.dx * skip, 1.35, r.z + r.dz * skip, r.dx, r.dz, Math.max(0.2, r.len - skip), wide ? 0.035 : big ? 0.1 : 0.06, WARM, big && !wide ? 0.12 : 0.07); }
    const x = e.x + sx * 0.85, z = e.z + sz * 0.85;
    this.flash(x, 1.7, z, big ? 95 : 45, 0.09);
    this.muzzle.position.set(x, 1.4, z); this.muzzle.material.opacity = 1; this.muzzle.scale.setScalar(big ? 3 : 1.7);
    this.bit(e.x, 1.4, e.z, sz * -2.4 + rand(-0.5, 0.5), 3, sx * 2.4 + rand(-0.5, 0.5), wide ? 0.08 : 0.05, wide ? 0xc0281c : 0xe2b04a, 2, 2);
    return e.gun === 'autoShotgun' ? 0.16 : e.gun === 'smg' || e.gun === 'heavyGun' ? 0.08 : big ? 0.42 : 0.12;
  }

  update(dt) {
    this.muzzle.material.opacity = Math.max(0, this.muzzle.material.opacity - dt * 16);
    for (let i = 0; i < BITS; i++) {
      const b = this.bits[i];
      if (b.life <= 0) continue;
      b.life -= dt; b.vy -= 18 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += b.w * dt;
      if (b.y < 0.04) { b.y = 0.04; b.vy *= -0.3; b.vx *= 0.5; b.vz *= 0.5; b.w *= 0.4; }
      const s = b.life > 0 ? b.size * Math.min(1, b.life * 5) : 0;
      this.q.setFromEuler(this.e.set(b.r, b.r * 0.7, 0));
      this.bitMesh.setMatrixAt(i, this.m.compose(this.v.set(b.x, b.y, b.z), this.q, this.s.set(s, s, s * b.long)));
    }
    this.bitMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < TRACERS; i++) {
      const t = this.tracers[i];
      if (t.life <= 0) continue;
      t.life -= dt;
      this.q.setFromAxisAngle(this.v.set(0, 1, 0), t.a);
      this.tracerMesh.setMatrixAt(i, this.m.compose(this.v.set(t.x, t.y, t.z), this.q, this.s.set(Math.max(0, t.life / t.whole) * t.w, 1, t.len)));
    }
    this.tracerMesh.instanceMatrix.needsUpdate = true;
    this.light.intensity = Math.max(0, this.light.intensity - this.lightFade * dt);
    for (const s of this.booms) { s.life = Math.max(0, s.life - dt); const k = s.life / 0.6; s.material.opacity = Math.min(1, k * 1.6); s.scale.setScalar(12 - k * k * 7); }
  }
}

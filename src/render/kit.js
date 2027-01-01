// Shared helpers: merged box models, canvas textures, small maths.
import * as THREE from '../../vendor/three.module.min.js';

// Three.js works out every lamp for every pixel, even one the lamp can't reach, and that was 40% of each frame.
// Skipping those looks the same. The moon (after the split) reaches everything. tests/heat.test.js guards this.
{
  const MOON = '#if ( NUM_DIR_LIGHTS > 0 )', [near, ...rest] = THREE.ShaderChunk.lights_fragment_begin.split(MOON);
  THREE.ShaderChunk.lights_fragment_begin = [near.replaceAll('RE_Direct( directLight', 'if ( directLight.visible ) RE_Direct( directLight'), ...rest].join(MOON);
}

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[(Math.random() * a.length) | 0];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const turn = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
export const flatMat = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

/** Collects tapered boxes into one geometry, tagging each with a body part and a material kind. */
export class Builder {
  constructor() { this.pos = []; this.col = []; this.part = []; this.mat = []; }
  box(w, h, d, x, y, z, color, { part = 0, mat = 0, top = 1, rx = 0, ry = 0, rz = 0 } = {}) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position;
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
    const v = new THREE.Vector3(), c = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (v.y > 0) { v.x *= top; v.z *= top; }
      v.applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z); this.col.push(c.r, c.g, c.b); this.part.push(part); this.mat.push(mat);
    }
    g.dispose();
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 1));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 1));
    g.computeVertexNormals();
    return g;
  }
}

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let halo;
export const haloTex = () => halo ||= canvasTex(128, 128, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.42)');
  r.addColorStop(0.6, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});

export function glow(color, size, opacity, x, y, z) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size); s.position.set(x, y, z);
  return s;
}

/** Light smeared on the wet road: a soft additive patch lying flat. */
export function pool(color, w, d, opacity, x, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: haloTex(), color, opacity, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  m.position.set(x, 0.02, z);
  return m;
}

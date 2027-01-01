// Draws every zombie in one call. Limbs are animated on the graphics chip from a few numbers each.
import * as THREE from '../../vendor/three.module.min.js';
import { KINDS } from '../data/zombies.js';
import { seenZombie } from '../rules/day.js';
import { DEAD, FREE } from '../rules/horde.js';
import { Builder, flatMat } from './kit.js';

const OLD = KINDS.indexOf('old'), COAT = new THREE.Color(0xf2dc3c);
const SHIRTS = [0x6d7f8c, 0x8c4a3f, 0x4e6b4c, 0x9a8a5c, 0x57506e, 0xa39d90, 0x3f4d5c].map(c => new THREE.Color(c));

const POSE = `
attribute float aPart; attribute float aMat; attribute vec4 aAnim; attribute vec3 aShirt; attribute float aFlash; attribute float aKind;
varying float vEye; varying float vFlash;
vec3 rotX(vec3 p, float oy, float a){ float c=cos(a), s=sin(a); float y=p.y-oy; return vec3(p.x, y*c-p.z*s+oy, y*s+p.z*c); }
vec3 rotZ(vec3 p, float oy, float a){ float c=cos(a), s=sin(a); float y=p.y-oy; return vec3(p.x*c-y*s, p.x*s+y*c+oy, p.z); }
vec3 pose(vec3 p){
  // Outlines you can tell apart from above. 1 runner: thin, arms trailing. 2 giant: broad, small head, humped back. 3 you, yesterday: a long coat
  bool runner=aKind>.5&&aKind<1.5, giant=aKind>1.5&&aKind<2.5, old=aKind>2.5;
  if(aPart>6.5){ if(!old) return vec3(0.,.9,0.); }
  else if(aPart>5.5){ if(!giant) return vec3(0.,1.2,0.); }
  if(runner){ p.x*=.74; p.z*=.8; }
  if(giant){ if(aPart>.5&&aPart<1.5){ p=vec3(p.x*.72,1.5+(p.y-1.5)*.72,p.z*.72+.16); } else p.x*= aPart>1.5&&aPart<3.5 ? 1.42 : 1.3; }
  float ph=aAnim.x, gait=aAnim.y, lean=aAnim.z, dead=aAnim.w, side = p.x<0. ? -1. : 1., sw=sin(ph);
  if(aPart>3.5&&aPart<5.5){ return rotX(p,.85,(aPart<4.5?1.:-1.)*sw*gait*(1.-dead)+dead*.35*side); }
  if(aPart>1.5&&aPart<3.5){ float up = (runner ? .95 : giant ? -.55 : -1.35) + .22*sin(ph*.5+side) ; p=rotX(p,1.42,mix(up,-2.4*side,dead)); }
  else if(aPart>.5&&aPart<1.5){ p=rotZ(p,1.4,.28*sin(ph*.5+aAnim.x*.01)); }
  p=rotZ(p,.85,.09*sw*(1.-dead));
  return rotX(p,.85,lean*(1.-dead));
}`;

function zombieGeo() {
  const b = new Builder(), skin = 0x93a57e, blood = 0x5e0c0c;
  // mat 1 = shirt (takes the per-zombie colour), mat 3 = eyes (they glow)
  b.box(0.5, 0.62, 0.28, 0, 1.15, 0, 0xffffff, { mat: 1, top: 1.12 });
  b.box(0.22, 0.26, 0.05, 0.08, 1.2, 0.15, blood).box(0.16, 0.18, 0.05, -0.12, 1.0, -0.15, blood);
  b.box(0.34, 0.34, 0.33, 0, 1.64, 0.03, skin, { part: 1, top: 0.9 });
  b.box(0.36, 0.12, 0.3, 0, 1.81, -0.03, 0x2b2420, { part: 1 });
  b.box(0.2, 0.08, 0.05, 0, 1.53, 0.2, blood, { part: 1 });
  // Part 6: a giant's hump. Part 7: the skirt and hood of the yellow coat
  b.box(0.44, 0.34, 0.34, 0, 1.5, -0.2, 0x7d8f6b, { part: 6, top: 0.7 });
  b.box(0.66, 0.5, 0.5, 0, 0.72, 0, 0xffffff, { part: 7, mat: 1, top: 0.78 }).box(0.44, 0.3, 0.4, 0, 1.74, -0.07, 0xffffff, { part: 7, mat: 1, top: 0.8 });
  for (const s of [-1, 1]) {
    b.box(0.075, 0.06, 0.05, s * 0.085, 1.67, 0.2, 0xffffff, { part: 1, mat: 3 });
    b.box(0.15, 0.32, 0.16, s * 0.34, 1.28, 0, 0xdddddd, { part: s < 0 ? 2 : 3, mat: 1 });
    b.box(0.12, 0.36, 0.12, s * 0.34, 0.96, 0, skin, { part: s < 0 ? 2 : 3 });
    b.box(0.14, 0.12, 0.17, s * 0.34, 0.75, 0.01, blood, { part: s < 0 ? 2 : 3 });
    b.box(0.2, 0.75, 0.22, s * 0.135, 0.48, 0, 0x30353f, { part: s < 0 ? 4 : 5, top: 1.1 });
    b.box(0.19, 0.12, 0.32, s * 0.135, 0.06, 0.05, 0x17171a, { part: s < 0 ? 4 : 5 });
  }
  return b.build();
}

export class HordeView {
  constructor(scene, cap) {
    const geo = zombieGeo();
    const inst = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    geo.setAttribute('aAnim', this.anim = inst(4));
    geo.setAttribute('aShirt', this.shirt = inst(3));
    geo.setAttribute('aFlash', this.flash = inst(1));
    geo.setAttribute('aKind', this.kind = inst(1));
    const mat = flatMat();
    mat.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${POSE}`)
        .replace('#include <color_vertex>', '#include <color_vertex>\nif(aMat>.5 && aMat<1.5) vColor *= aShirt;\nvEye = aMat>2.5 ? 1.-aAnim.w : 0.; vFlash = aFlash;')
        .replace('#include <begin_vertex>', 'vec3 transformed = pose(position);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEye; varying float vFlash;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vEye*vec3(2.6,1.5,.15) + (vFlash>1.5 ? (vFlash-1.5)*vec3(.62,.17,.015) : max(vFlash,0.)*vec3(.5,.34,.24)) + max(-vFlash,0.)*vColor;');
    };
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${POSE}`).replace('#include <begin_vertex>', 'vec3 transformed = pose(position);');
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.at = { x: 0, z: 0 };
    this.seeds = new Float32Array(cap).fill(-1);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.fall = new THREE.Quaternion();
    this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
  }

  update(day) {
    const h = day.horde, at = this.at, a = this.anim.array;
    let n = 0;
    // Living and fallen zombies are packed to the front, so empty slots cost nothing
    for (let i = 0; i < h.cap; i++) {
      if (h.state[i] === FREE) continue;
      const dead = h.state[i] === DEAD ? Math.min(1, h.t[i] * 5) : 0, sink = dead ? Math.max(0, h.t[i] - 16) : 0, k = n * 4;
      a[k] = h.phase[i]; a[k + 1] = dead ? 0 : h.gait[i]; a[k + 2] = dead ? 0 : h.lean[i]; a[k + 3] = dead;
      const old = h.kind[i] === OLD;
      // A flash above 1.5 means on fire.
      // Yesterday's you: the yellow coat, glowing a little so it stands out in a crowd (a negative flash means lit in its own colours)
      this.flash.array[n] = old && !dead ? (h.flash[i] > 0.05 ? h.flash[i] : -0.75) : h.burn[i] > 0 ? 2.2 + 0.2 * Math.sin(h.t[i] * 31) : h.flash[i];
      if (this.seeds[n] !== h.seed[i]) { this.seeds[n] = h.seed[i]; this.kind.array[n] = h.kind[i]; this.kind.needsUpdate = true; (old ? COAT : SHIRTS[Math.floor(h.seed[i] * 7) % SHIRTS.length]).toArray(this.shirt.array, n * 3); this.shirt.needsUpdate = true; }
      this.q.setFromAxisAngle(this.up, h.yaw[i]);
      if (dead) this.q.premultiply(this.fall.setFromAxisAngle(this.v.set(h.fallX[i], 0, h.fallZ[i]).normalize(), h.fall[i]));
      seenZombie(day, i, at);
      this.v.set(at.x, h.y[i] + dead * 0.16 * h.size[i] - sink * 0.5, at.z);
      this.mesh.setMatrixAt(n++, this.m.compose(this.v, this.q, this.s.setScalar(h.size[i])));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = this.anim.needsUpdate = this.flash.needsUpdate = true;
  }
}

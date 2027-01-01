// The hero: yellow coat, gun, torch and its beam.
import * as THREE from '../../vendor/three.module.min.js';
import { inHand } from '../rules/guns.js';
import { Builder, flatMat, glow, turn } from './kit.js';

const COAT = 0xf2dc3c;

const beamMesh = new THREE.Mesh(new THREE.CircleGeometry(15, 24, -0.46, 0.92).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec3 vP; void main(){ float r=length(vP.xz)/15.; float a=abs(atan(vP.x,vP.z))/.46; float k=pow(1.-r,1.7)*smoothstep(1.,.2,a)*.2; gl_FragColor=vec4(vec3(1.,.9,.7)*k,1.); }',
}));

export class HeroView {
  constructor(scene) {
    const mat = flatMat();
    // The hero carries a little light of their own, so they never vanish in the dark
    mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor*.5;'); };
    const mesh = b => { const m = new THREE.Mesh(b.build(), mat); m.castShadow = m.receiveShadow = true; return m; };
    const hero = this.group = new THREE.Group(), torso = this.torso = new THREE.Group(), hips = this.hips = new THREE.Group();
    torso.add(mesh(new Builder().box(0.52, 0.66, 0.32, 0, 1.17, 0, COAT, { top: 1.08 }).box(0.36, 0.48, 0.2, 0, 1.22, -0.25, 0x2f3a45)
      .box(0.34, 0.3, 0.34, 0, 1.66, 0, 0xd7a583).box(0.4, 0.2, 0.42, 0, 1.79, -0.03, COAT).box(0.4, 0.3, 0.12, 0, 1.66, -0.19, COAT)
      .box(0.15, 0.15, 0.5, 0.3, 1.36, 0.22, COAT, { ry: -0.3 }).box(0.15, 0.15, 0.55, -0.27, 1.34, 0.24, COAT, { ry: 0.42 })
      .box(0.12, 0.12, 0.13, 0.18, 1.36, 0.5, 0xd7a583).box(0.12, 0.12, 0.13, -0.12, 1.34, 0.52, 0xd7a583)));
    const STEEL = 0x3a3f47, DARK = 0x1c1e22, WOOD = 0x7a4a26, gunMesh = {
      pistol: mesh(new Builder().box(0.07, 0.12, 0.34, 0.1, 1.4, 0.68, 0x3a3f47).box(0.06, 0.16, 0.08, 0.1, 1.3, 0.56, 0x1c1e22)),
      shotgun: mesh(new Builder().box(0.09, 0.1, 0.95, 0.08, 1.39, 0.72, 0x3a3f47).box(0.12, 0.12, 0.3, 0.08, 1.33, 0.8, 0x7a4a26).box(0.1, 0.17, 0.34, 0.08, 1.32, 0.16, 0x7a4a26)),
      smg: mesh(new Builder().box(0.1, 0.15, 0.46, 0.09, 1.39, 0.68, STEEL).box(0.05, 0.05, 0.16, 0.09, 1.41, 0.96, DARK).box(0.06, 0.34, 0.09, 0.09, 1.2, 0.66, DARK)),
      revolver: mesh(new Builder().box(0.07, 0.08, 0.5, 0.1, 1.43, 0.78, 0xa9b0b8).box(0.13, 0.13, 0.16, 0.1, 1.4, 0.62, 0x868e97).box(0.06, 0.18, 0.09, 0.1, 1.29, 0.52, WOOD)),
      rifle: mesh(new Builder().box(0.06, 0.07, 1.3, 0.08, 1.41, 0.95, STEEL).box(0.1, 0.12, 0.62, 0.08, 1.35, 0.55, WOOD).box(0.09, 0.17, 0.36, 0.08, 1.31, 0.12, WOOD).box(0.08, 0.08, 0.34, 0.08, 1.52, 0.6, DARK)),
      autoShotgun: mesh(new Builder().box(0.13, 0.14, 0.95, 0.08, 1.39, 0.74, DARK).box(0.3, 0.26, 0.24, 0.08, 1.24, 0.72, 0x8c2f24).box(0.1, 0.17, 0.34, 0.08, 1.32, 0.16, DARK)),
      heavyGun: mesh(new Builder().box(0.2, 0.2, 0.72, 0.08, 1.38, 0.62, STEEL).box(0.1, 0.1, 0.7, 0.08, 1.4, 1.28, DARK).box(0.34, 0.26, 0.28, 0.24, 1.24, 0.56, 0x4f6a57)),
    };
    this.second = mesh(new Builder().box(0.07, 0.12, 0.34, -0.16, 1.4, 0.7, STEEL).box(0.06, 0.16, 0.08, -0.16, 1.3, 0.58, DARK));
    torso.add(...Object.values(gunMesh), this.second);
    this.guns = gunMesh;
    this.legs = [-1, 1].map(s => { const m = mesh(new Builder().box(0.21, 0.78, 0.24, 0, -0.38, 0, 0x34465c).box(0.21, 0.13, 0.36, 0, -0.79, 0.06, 0x5a3420)); m.position.set(s * 0.14, 0.86, 0); hips.add(m); return m; });
    // The ring at the feet shows through a crowd
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: COAT, transparent: true, opacity: 0.55, depthTest: false }));
    ring.renderOrder = 5; ring.position.y = 0.04;
    this.ring = ring;
    hero.add(torso, hips, ring);
    this.torch = new THREE.SpotLight(0xfff0d2, 260, 30, 0.5, 0.55, 1.25);
    this.torch.castShadow = true; this.torch.shadow.camera.near = 0.4; this.torch.shadow.camera.far = 30;
    this.torch.shadow.bias = -0.002; this.torch.shadow.normalBias = 0.03;
    this.halo = glow(0xffe2a8, 4, 0.13, 0, 0.6, 0);
    this.beam = beamMesh;
    scene.add(hero, this.torch, this.torch.target, this.beam, this.halo);
    this.phase = 0; this.face = Math.PI / 2; this.recoil = 0;
  }

  setShadow(size) {
    const { torch } = this;
    torch.castShadow = size > 0;
    if (size && torch.shadow.mapSize.x !== size) { torch.shadow.mapSize.set(size, size); torch.shadow.map?.dispose(); torch.shadow.map = null; }
  }

  /** `h` is where the hero is drawn this frame. */
  update(day, seen, dt) {
    const h = { ...day.hero, ...seen }, dead = day.phase === 'dead', speed = dead ? 0 : Math.hypot(h.vx, h.vz), way = speed > 0.4 ? Math.atan2(h.vx, h.vz) : h.aim;
    // Legs follow travel, but walk backwards rather than twisting past the waist
    const back = Math.cos(way - h.aim) < -0.2, sx = Math.sin(h.aim), sz = Math.cos(h.aim);
    this.face = turn(this.face, back ? way + Math.PI : way, Math.min(1, dt * 12)); this.phase += speed * dt * 2.6 * (back ? -1 : 1);
    const swing = Math.sin(this.phase) * 0.75 * Math.min(1.25, speed / 3);
    this.legs[0].rotation.x = swing; this.legs[1].rotation.x = -swing; this.hips.rotation.y = this.face; this.torso.rotation.y = h.aim;
    this.recoil *= Math.exp(-14 * dt);
    this.torso.position.set(-sx * this.recoil * 0.12, Math.abs(Math.cos(this.phase)) * 0.04, -sz * this.recoil * 0.12);
    this.group.position.set(h.x, dead ? 0.2 : 0, h.z); this.group.rotation.z = dead ? Math.PI / 2 : 0; this.ring.visible = !dead;
    const held = inHand(day).id;
    for (const [id, m] of Object.entries(this.guns)) m.visible = id === held;
    this.second.visible = held === 'pistol' && Boolean(day.today.twinPistols);
    this.torch.position.set(h.x + sx * 0.55, 1.75, h.z + sz * 0.55); this.torch.target.position.set(h.x + sx * 9, 0.5, h.z + sz * 9);
    this.beam.position.set(h.x + sx * 0.7, 0.9, h.z + sz * 0.7); this.beam.rotation.y = h.aim; this.halo.position.set(h.x, 0.6, h.z);
  }
}

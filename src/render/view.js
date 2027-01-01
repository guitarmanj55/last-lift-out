// The picture. Reads the day and its events; never changes them.
import * as THREE from '../../vendor/three.module.min.js';
import { seenHero } from '../rules/day.js';
import { DOWNTOWN } from '../data/downtown.js';
import { CityView } from './city.js';
import { EscapeView } from './escape.js';
import { Fx } from './fx.js';
import { HeroView } from './hero.js';
import { HordeView } from './horde.js';
import { Builder, clamp, flatMat } from './kit.js';
import { QUALITY, START } from './quality.js';

export class View {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    Object.assign(this.renderer, { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.25 });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x05070c);
    this.camera = new THREE.PerspectiveCamera(41, 2, 1, 90);
    const moon = new THREE.DirectionalLight(0x8fabdd, 1.15); moon.position.set(-6, 14, 8);
    this.scene.add(new THREE.HemisphereLight(0x7b93bd, 0x23262f, 1.9), moon);
    this.hero = new HeroView(this.scene); this.fx = new Fx(this.scene);
    this.at = { x: 0, z: 0 }; this.shake = 0; this.time = 0; this.barrels = [];
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2); this.point = new THREE.Vector3(); this.ndc = new THREE.Vector2();
    this.shakes = this.shadows = true;
    this.stale = true; // the picture needs drawing again, even on a still screen
    this.setQuality(START);
    window.addEventListener('resize', () => this.resize());
  }

  setQuality(level) { this.level = level; this.hero.setShadow(this.shadows ? QUALITY[level].shadow : 0); this.resize(); }

  /** What you chose in Settings. */
  applySettings({ shake, blood, shadows }) { this.shakes = shake; this.fx.bloody = blood; this.shadows = shadows; this.setQuality(this.level); }

  resize() {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY[this.level].sharp));
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.stale = true;
  }

  setDay(day) {
    this.city ||= new CityView(this.scene, DOWNTOWN);
    this.escape ||= new EscapeView(this.scene, DOWNTOWN);
    this.city.setDay(day);
    this.horde ||= new HordeView(this.scene, day.horde.cap);
    for (const b of this.barrels) this.scene.remove(b);
    if (!this.barrelGeo) {
      const b = new Builder();
      for (let k = 0; k < 4; k++) b.box(0.74, 0.95, 0.306, 0, 0.48, 0, 0xb3261e, { ry: k * Math.PI / 4 }).box(0.77, 0.13, 0.32, 0, 0.5, 0, 0xd9d2bd, { ry: k * Math.PI / 4 });
      this.barrelGeo = b.build(); this.barrelMat = flatMat();
    }
    this.barrels = day.barrels.map(b => { const m = new THREE.Mesh(this.barrelGeo, this.barrelMat); m.position.set(b.x, 0, b.z); m.castShadow = m.receiveShadow = true; this.scene.add(m); return m; });
    this.fx.clearStains(); this.shake = 0; this.stale = true;
    Object.assign(this.at, this.goal(day, seenHero(day)));
  }

  goal({ city: { bounds: b } }, hero) {
    return { x: clamp(hero.x + Math.sin(hero.aim) * 2.2, b.x0 + 11, b.x1 - 11), z: clamp(hero.z + Math.cos(hero.aim) * 1.1, b.z0 + 7, b.z1 - 3.5) };
  }

  /** dt is real time for the camera and rain; simDt slows with the game. */
  draw(day, events, dt, simDt = dt) {
    this.time += dt; this.stale = false;
    for (const e of events) { this.shake = Math.min(1, this.shake + this.fx.show(e)); if (e.type === 'shot') this.hero.recoil = 1; if (e.type === 'gold') this.fx.gold(day.hero.x, day.hero.z);
      if (e.type === 'roof') Object.assign(this.at, this.goal(day, seenHero(day)));
      if (e.type === 'bombed') { for (const [x, z] of [[0, 0], [-5, -4], [6, -3], [-3, 3], [4, 4]]) this.fx.boom(day.hero.x + x, day.hero.z + z); this.shake = 1; }
    }
    const hero = seenHero(day);
    this.hero.update(day, hero, simDt); this.horde.update(day); this.fx.update(simDt); this.fx.fires(day, simDt); this.city.update(dt, hero.x, hero.z); this.escape.update(day, dt);
    day.barrels.forEach((b, i) => { this.barrels[i].visible = !b.gone; });
    const g = this.goal(day, hero), k = 1 - Math.exp(-5 * dt);
    this.at.x += (g.x - this.at.x) * k; this.at.z += (g.z - this.at.z) * k;
    this.shake = Math.max(0, this.shake - dt * 1.7);
    const s = this.shakes ? this.shake ** 2 * 0.5 : 0, x = this.at.x + Math.sin(this.time * 61) * s;
    this.camera.position.set(x, 13.2, this.at.z + 11.6 + Math.sin(this.time * 73) * s);
    this.camera.lookAt(x, 0.6, this.at.z - 2.1);
    this.renderer.render(this.scene, this.camera);
  }

  /** Where a place in the city is on the screen, in CSS pixels; null if it's behind the camera. */
  screenOf(x, y, z) {
    const p = this.point.set(x, y, z).project(this.camera);
    return p.z > 1 ? null : { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight };
  }

  /** Angle from the hero to a point on the screen, for the mouse. */
  aimAt(day, x, y) {
    this.ray.setFromCamera(this.ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.camera);
    return this.ray.ray.intersectPlane(this.plane, this.point) ? Math.atan2(this.point.x - day.hero.x, this.point.z - day.hero.z) : null;
  }
}

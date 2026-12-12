// 바닥 위험: 독 혈귀가 던진 독 항아리 → 떨어진 자리에 독 웅덩이. 안에 서 있으면 0.5초마다 피해.
import * as THREE from 'three';
import type { V3 } from '../../world/collision';
import type { Fx } from '../fx';
import type { PixelFx } from '../pixelFx';

interface Lob { m: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; radius: number; dps: number; duration: number }
interface Puddle { at: THREE.Vector3; radius: number; dps: number; left: number; tick: number; disc: THREE.Mesh; view: { stop(): void } | null }

const FLIGHT = 0.7;
const TICK = 0.5;
const GREEN = '#7fe04a';

export class Hazards {
  private lobs: Lob[] = [];
  private puddles: Puddle[] = [];
  private geo = new THREE.SphereGeometry(0.22, 8, 6);
  private mat = new THREE.MeshStandardMaterial({ color: '#3a6a20', emissive: GREEN, emissiveIntensity: 0.8 });

  constructor(private scene: THREE.Scene, private fx: Fx, private pixel: PixelFx) {}

  lob(from: V3, to: V3, radius: number, dps: number, duration: number) {
    const m = new THREE.Mesh(this.geo, this.mat);
    this.scene.add(m);
    this.lobs.push({ m, from: new THREE.Vector3(...from), to: new THREE.Vector3(...to), t: 0, radius, dps, duration });
  }

  update(dt: number, player: { x: number; y: number; z: number }, damagePlayer: (d: number) => void) {
    for (let i = this.lobs.length - 1; i >= 0; i--) {
      const L = this.lobs[i];
      L.t += dt;
      const k = Math.min(1, L.t / FLIGHT);
      L.m.position.copy(L.from).lerp(L.to, k).add(new THREE.Vector3(0, 4 * k * (1 - k) * 3, 0));
      this.fx.emit(L.m.position.x, L.m.position.y, L.m.position.z, 0, 0, 0, new THREE.Color(GREEN), 0.3);
      if (k < 1) continue;
      this.scene.remove(L.m);
      this.lobs.splice(i, 1);
      this.fx.burst(L.to.clone().setY(L.to.y + 0.3), GREEN, 40, { speed: 4, up: 2, life: 0.6 });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(L.radius, 28), new THREE.MeshBasicMaterial({ color: '#4a9a20', transparent: true, opacity: 0.45, depthWrite: false }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.copy(L.to).setY(L.to.y + 0.05);
      this.scene.add(disc);
      const view = this.pixel.spawn('toxicPuddle', L.to, { scale: (L.radius * 2) / 120, tint: GREEN, maxLife: L.duration });
      this.puddles.push({ at: L.to.clone(), radius: L.radius, dps: L.dps, left: L.duration, tick: 0, disc, view });
    }
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const P = this.puddles[i];
      P.left -= dt;
      P.tick -= dt;
      (P.disc.material as THREE.MeshBasicMaterial).opacity = 0.45 * Math.min(1, P.left / 0.6);
      if (Math.random() < dt * 8) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * P.radius;
        this.fx.emit(P.at.x + Math.cos(a) * r, P.at.y + 0.1, P.at.z + Math.sin(a) * r, 0, 1 + Math.random(), 0, new THREE.Color(GREEN), 0.7, 0, 0);
      }
      const inside = Math.hypot(player.x - P.at.x, player.z - P.at.z) < P.radius && Math.abs(player.y - P.at.y) < 1.5;
      if (inside && P.tick <= 0) {
        P.tick = TICK;
        damagePlayer(P.dps * TICK);
      }
      if (P.left <= 0) {
        this.scene.remove(P.disc);
        P.disc.geometry.dispose();
        P.view?.stop();
        this.puddles.splice(i, 1);
      }
    }
  }

  clear() {
    this.lobs.forEach((L) => this.scene.remove(L.m));
    this.puddles.forEach((P) => { this.scene.remove(P.disc); P.view?.stop(); });
    this.lobs = [];
    this.puddles = [];
  }
}

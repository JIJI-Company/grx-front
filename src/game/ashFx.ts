// 벤 혈귀는 피 대신 재와 불티가 되어 흩어진다 (고어 없음).
import * as THREE from 'three';

const N = 90;
const LIFE = 1.6;

interface Burst { points: THREE.Points; vel: Float32Array; t: number }

export class AshFx {
  private bursts: Burst[] = [];
  constructor(private scene: THREE.Scene) {}

  spawn(x: number, y: number, z: number, scale = 1) {
    const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), col = new Float32Array(N * 3);
    const ember = new THREE.Color('#ff7a35'), ash = new THREE.Color('#2a1c1a');
    for (let i = 0; i < N; i++) {
      // 몸 높이(0.2~2m)에 고르게 흩뿌리고 바깥·위로 날린다
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.45 * scale;
      pos.set([x + Math.cos(a) * r, y + (0.2 + Math.random() * 1.8) * scale, z + Math.sin(a) * r], i * 3);
      vel.set([Math.cos(a) * (0.6 + Math.random() * 1.6), 0.4 + Math.random() * 1.8, Math.sin(a) * (0.6 + Math.random() * 1.6)], i * 3);
      const c = Math.random() < 0.45 ? ember : ash;
      col.set([c.r, c.g, c.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 1, depthWrite: false }));
    this.scene.add(points);
    this.bursts.push({ points, vel, t: 0 });
  }

  update(dt: number) {
    for (let b = this.bursts.length - 1; b >= 0; b--) {
      const B = this.bursts[b];
      B.t += dt;
      const attr = B.points.geometry.attributes.position as THREE.BufferAttribute;
      const p = attr.array as Float32Array;
      for (let i = 0; i < p.length; i += 3) {
        B.vel[i + 1] += 0.8 * dt; // 재는 떠오른다
        B.vel[i] *= 1 - 1.2 * dt;
        B.vel[i + 2] *= 1 - 1.2 * dt;
        p[i] += B.vel[i] * dt;
        p[i + 1] += B.vel[i + 1] * dt;
        p[i + 2] += B.vel[i + 2] * dt;
      }
      attr.needsUpdate = true;
      (B.points.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - B.t / LIFE);
      if (B.t >= LIFE) {
        this.scene.remove(B.points);
        B.points.geometry.dispose();
        (B.points.material as THREE.Material).dispose();
        this.bursts.splice(b, 1);
      }
    }
  }

  clear() {
    this.bursts.forEach((B) => this.scene.remove(B.points));
    this.bursts = [];
  }
}

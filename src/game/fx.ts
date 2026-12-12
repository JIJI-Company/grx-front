// 이펙트 도구: 불티·재 입자, 바닥 고리, 빛기둥, 검기 궤적, 순간 빛. 스킬과 타격 연출이 이걸 조합한다.
// 입자는 한 번에 그리는 큰 버퍼 하나를 돌려 쓴다 (가산 혼합이라 색이 어두워지면 사라져 보인다).
import * as THREE from 'three';

const MAX_PARTICLES = 5000;
type Vec = { x: number; y: number; z: number };

interface Timed { obj: THREE.Object3D; t: number; life: number; update: (k: number, dt: number) => void }

export class Fx {
  private pos = new Float32Array(MAX_PARTICLES * 3);
  private col = new Float32Array(MAX_PARTICLES * 3);
  private vel = new Float32Array(MAX_PARTICLES * 3);
  private base = new Float32Array(MAX_PARTICLES * 3);
  private life = new Float32Array(MAX_PARTICLES);
  private age = new Float32Array(MAX_PARTICLES);
  private grav = new Float32Array(MAX_PARTICLES);
  private drag = new Float32Array(MAX_PARTICLES);
  private next = 0;
  private points: THREE.Points;
  private timed: Timed[] = [];

  constructor(private scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.points.frustumCulled = false;
    this.life.fill(0);
    scene.add(this.points);
  }

  /** 입자 n개를 한 점에서 퍼뜨린다 */
  burst(at: Vec, color: THREE.ColorRepresentation, n: number, o: { speed?: number; up?: number; life?: number; gravity?: number; spread?: number; drag?: number } = {}) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * Math.PI;
      const sp = (o.speed ?? 6) * (0.4 + Math.random() * 0.8);
      this.emit(
        at.x + (Math.random() - 0.5) * (o.spread ?? 0.3), at.y + (Math.random() - 0.5) * (o.spread ?? 0.3), at.z + (Math.random() - 0.5) * (o.spread ?? 0.3),
        Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + (o.up ?? 1), Math.sin(a) * Math.cos(e) * sp,
        c, (o.life ?? 0.7) * (0.6 + Math.random() * 0.8), o.gravity ?? -6, o.drag ?? 1.5,
      );
    }
  }

  /** 한 입자 (스킬이 모양을 직접 만들 때) */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: THREE.Color, life: number, gravity = 0, drag = 0) {
    const i = this.next;
    this.next = (this.next + 1) % MAX_PARTICLES;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.base.set([c.r, c.g, c.b], i * 3);
    this.life[i] = life;
    this.age[i] = 0;
    this.grav[i] = gravity;
    this.drag[i] = drag;
  }

  /** 바닥에 퍼지는 고리 */
  ring(at: Vec, color: THREE.ColorRepresentation, from: number, to: number, life = 0.5, width = 0.35) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(1 - width / Math.max(to, 0.1), 1, 48),
      new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(at.x, at.y + 0.08, at.z);
    this.add(m, life, (k) => {
      m.scale.setScalar(from + (to - from) * easeOut(k));
      (m.material as THREE.MeshBasicMaterial).opacity = 1 - k;
    });
  }

  /** 위에서 내리꽂는 빛기둥 */
  pillar(at: Vec, color: THREE.ColorRepresentation, radius = 0.8, height = 18, life = 0.6) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.6, height, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(at.x, at.y + height / 2, at.z);
    this.add(m, life, (k) => {
      m.scale.set(1 - k * 0.7, 1, 1 - k * 0.7);
      (m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
    });
  }

  /** 검기 궤적: 반달 모양 띠 (yaw 방향, roll로 기울기) */
  arc(at: Vec, yaw: number, pitch: number, roll: number, radius: number, color: THREE.ColorRepresentation, life = 0.22, sweep = Math.PI * 0.9) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.72, radius, 40, 1, Math.PI / 2 - sweep / 2, sweep),
      new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    m.position.set(at.x, at.y, at.z);
    m.rotation.set(pitch - Math.PI / 2, yaw, roll, 'YXZ');
    this.add(m, life, (k) => {
      m.scale.setScalar(0.85 + 0.25 * k);
      (m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.95;
    });
    return m;
  }

  /** 잠깐 켜지는 빛 */
  flash(at: Vec, color: THREE.ColorRepresentation, intensity = 40, distance = 14, life = 0.3) {
    const l = new THREE.PointLight(color, intensity, distance);
    l.position.set(at.x, at.y, at.z);
    this.add(l, life, (k) => (l.intensity = intensity * (1 - k)));
  }

  /** 아무 물체를 정해진 시간 동안 붙여 두고, 시간에 따라 바꾼다 (k = 0~1) */
  add(obj: THREE.Object3D, life: number, update: (k: number, dt: number) => void) {
    this.scene.add(obj);
    this.timed.push({ obj, t: 0, life, update });
    update(0, 0);
  }

  update(dt: number) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      this.age[i] += dt;
      const k = this.age[i] / this.life[i];
      const j = i * 3;
      if (k >= 1) {
        this.life[i] = 0;
        this.col[j] = this.col[j + 1] = this.col[j + 2] = 0;
        this.pos[j + 1] = -9999;
        continue;
      }
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[j] *= dr;
      this.vel[j + 2] *= dr;
      this.vel[j + 1] = this.vel[j + 1] * dr + this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = 1 - k;
      this.col[j] = this.base[j] * f;
      this.col[j + 1] = this.base[j + 1] * f;
      this.col[j + 2] = this.base[j + 2] * f;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;

    for (let i = this.timed.length - 1; i >= 0; i--) {
      const T = this.timed[i];
      T.t += dt;
      const k = Math.min(1, T.t / T.life);
      T.update(k, dt);
      if (k >= 1) {
        this.scene.remove(T.obj);
        T.obj.traverse((o) => {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
          (m.material as THREE.Material | undefined)?.dispose?.();
        });
        this.timed.splice(i, 1);
      }
    }
  }

  clear() {
    this.life.fill(0);
    this.col.fill(0);
    this.timed.forEach((T) => this.scene.remove(T.obj));
    this.timed = [];
  }
}

export const easeOut = (k: number) => 1 - (1 - k) ** 3;

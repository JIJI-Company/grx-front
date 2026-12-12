// 날아가는 것: 플레이어 표창, 혈귀 화살. 한 프레임에 멀리 날아가므로 지나온 선분 전체로 맞았는지 본다.
import * as THREE from 'three';
import type { CollisionWorld } from '../../world/collision';
import type { EnemyState } from '../enemies';

interface Star { m: THREE.Mesh; v: THREE.Vector3; t: number; stuck: boolean; dmg: number }
interface Bolt { m: THREE.Mesh; v: THREE.Vector3; t: number; dmg: number }

export interface ProjectileEnv {
  collision: CollisionWorld;
  enemies: EnemyState[];
  /** 플레이어 가슴 위치 (화살 판정) */
  playerChest: THREE.Vector3;
  hitEnemy(e: EnemyState, dmg: number): void;
  damagePlayer(dmg: number): void;
}

export class Projectiles {
  private stars: Star[] = [];
  private bolts: Bolt[] = [];
  private starGeo = new THREE.OctahedronGeometry(0.22, 0).scale(1, 0.25, 1);
  private starMat = new THREE.MeshStandardMaterial({ color: '#c9ced8', metalness: 0.8, roughness: 0.3, flatShading: true });
  private boltGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.1, 5).rotateX(Math.PI / 2);
  private boltMat = new THREE.MeshBasicMaterial({ color: '#ff7a35' });

  constructor(private scene: THREE.Scene) {}

  throwStar(from: THREE.Vector3, dir: THREE.Vector3, dmg: number) {
    const m = new THREE.Mesh(this.starGeo, this.starMat);
    m.position.copy(from).addScaledVector(dir, 0.6);
    this.scene.add(m);
    this.stars.push({ m, v: dir.clone().normalize().multiplyScalar(45), t: 0, stuck: false, dmg });
  }

  fireBolt(from: THREE.Vector3, to: THREE.Vector3, dmg: number) {
    const v = to.clone().sub(from).normalize().multiplyScalar(24);
    const m = new THREE.Mesh(this.boltGeo, this.boltMat);
    m.position.copy(from);
    m.lookAt(from.clone().add(v));
    this.scene.add(m);
    this.bolts.push({ m, v, t: 0, dmg });
  }

  update(dt: number, env: ProjectileEnv) {
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      s.t += dt;
      if (!s.stuck) {
        s.v.y -= 6 * dt;
        const seg = new THREE.Line3(s.m.position.clone(), s.m.position.clone().addScaledVector(s.v, dt));
        s.m.position.copy(seg.end);
        s.m.rotation.y += 25 * dt;
        for (const e of env.enemies) {
          if (e.mode === 'down') continue;
          const c = new THREE.Vector3(e.x, e.y + 1.1 * e.def.scale, e.z);
          if (seg.closestPointToPoint(c, true, new THREE.Vector3()).distanceTo(c) < 0.9 * e.def.scale) {
            env.hitEnemy(e, s.dmg);
            s.t = 99;
            break;
          }
        }
        const q = s.m.position;
        if (env.collision.insideSolid(q.x, q.y, q.z)) s.stuck = true;
      }
      if (s.t > 4) this.remove(this.stars, i);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      const seg = new THREE.Line3(b.m.position.clone(), b.m.position.clone().addScaledVector(b.v, dt));
      b.m.position.copy(seg.end);
      const q = b.m.position;
      let done = b.t > 3 || env.collision.insideSolid(q.x, q.y, q.z);
      if (!done && seg.closestPointToPoint(env.playerChest, true, new THREE.Vector3()).distanceTo(env.playerChest) < 0.7) {
        env.damagePlayer(b.dmg);
        done = true;
      }
      if (done) this.remove(this.bolts, i);
    }
  }

  private remove(list: { m: THREE.Mesh }[], i: number) {
    this.scene.remove(list[i].m);
    list.splice(i, 1);
  }

  clear() {
    [...this.stars, ...this.bolts].forEach((p) => this.scene.remove(p.m));
    this.stars = [];
    this.bolts = [];
  }
}

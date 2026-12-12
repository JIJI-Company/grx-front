// 혈귀 모습: 상태(EnemyState)를 받아 그리기만 한다.
// 예비 동작 중엔 몸이 붉게 달아오르고 팔을 든다. 내려치기는 바닥에 범위를 미리 보여 준다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EnemyState } from './enemies';

const eyeMat = new THREE.MeshStandardMaterial({ color: '#ff2a1a', emissive: '#ff1a0a', emissiveIntensity: 4 });
const CONE = { patrol: '#ff9a5a', search: '#ffb020', alert: '#ff2418', down: '#000000' } as const;
const WHITE = new THREE.Color('#ffffff'), RED = new THREE.Color('#ff2a10'), ICE = new THREE.Color('#9cc8ff');

// 부품을 색(정점 색)과 함께 한 덩어리로 합친다 → 혈귀 한 마리를 몇 번만에 그린다
type Piece = [THREE.BufferGeometry, string | THREE.Color, [number, number, number], [number, number, number]?, [number, number, number]?];
function merge(pieces: Piece[]) {
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const geos = pieces.map(([g, color, p, r = [0, 0, 0], sc = [1, 1, 1]]) => {
    const geo = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(M.compose(new THREE.Vector3(...p), Q.setFromEuler(E.set(...r)), new THREE.Vector3(...sc)));
    geo.deleteAttribute('uv');
    const c = new THREE.Color(color), n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
    g.dispose();
    return geo;
  });
  return mergeGeometries(geos)!;
}

interface Shape { torso: THREE.BufferGeometry; arm: THREE.BufferGeometry; eyes: THREE.BufferGeometry }
/** 종류별 모양은 한 번만 만들어 모든 혈귀가 같이 쓴다 */
const shapes = new Map<string, Shape>();
function shapeOf(e: EnemyState): Shape {
  const key = e.kind;
  const hit = shapes.get(key);
  if (hit) return hit;
  const body = new THREE.Color(e.def.body), low = body.clone().multiplyScalar(0.45);
  const cyl = (rt: number, rb: number, h: number, seg: number) => new THREE.CylinderGeometry(rt, rb, h, seg);
  const torso: Piece[] = [
    // 하카마(넓게 퍼지는 아랫도리) + 위가 넓은 몸통 → 사람 실루엣
    [cyl(0.34, 0.62, 1.0, 8), low, [0, 0.5, 0]],
    [cyl(0.46, 0.32, 0.8, 7), body, [0, 1.32, 0]],
    [new THREE.BoxGeometry(0.1, 0.55, 0.06), '#e8dcc8', [0, 1.45, 0.36], [-0.15, 0, 0]], // 앞섶 (기모노 깃)
    [cyl(0.36, 0.38, 0.16, 8), e.kind === 'gatekeeper' ? '#b08a3a' : '#7a1a10', [0, 0.98, 0]],
    [cyl(0.1, 0.12, 0.16, 6), '#b8a094', [0, 1.78, 0]],
    [new THREE.SphereGeometry(0.25, 10, 8), '#cdb8ac', [0, 1.98, 0], [0, 0, 0], [1, 1.08, 1]],
    [new THREE.IcosahedronGeometry(0.3, 0), '#140a0a', [0, 2.06, -0.1], [0, 0, 0], [1.05, 0.9, 1]], // 헝클어진 머리 (뒤·위)
  ];
  // 어깨 보호대
  for (const sx of [-1, 1]) torso.push([new THREE.BoxGeometry(0.34, 0.1, 0.42), low, [sx * 0.5, 1.72, 0], [0, 0, -sx * 0.4]]);
  // 뿔: 종류마다 다르게
  const hornCount = e.kind === 'gatekeeper' || e.kind === 'brute' ? 2 : 1;
  for (let i = 0; i < hornCount; i++) {
    torso.push([new THREE.ConeGeometry(0.07, e.kind === 'gatekeeper' ? 0.5 : 0.3, 5), '#e8dcc8', [hornCount === 1 ? 0 : i ? 0.13 : -0.13, 2.32, 0.06], [0, 0, hornCount === 1 ? 0 : i ? -0.3 : 0.3]]);
  }
  // 긴 창: 오른손에 세워 든다
  if (e.kind === 'spear') torso.push([cyl(0.035, 0.035, 3.2, 5), '#4a2a14', [0.62, 1.3, 0.2], [0.25, 0, 0]], [new THREE.ConeGeometry(0.08, 0.45, 4), '#c8ccd4', [0.62, 2.95, 0.6], [0.25, 0, 0]]);
  // 등에 멘 독 항아리
  if (e.kind === 'poison') torso.push([new THREE.SphereGeometry(0.32, 8, 6), '#3a7a20', [0, 1.3, -0.45]]);
  if (e.kind === 'archer' || e.kind === 'lookout') torso.push([new THREE.TorusGeometry(0.45, 0.03, 4, 12, Math.PI), '#5a3a20', [0.6, 1.2, 0.25], [0, Math.PI / 2, Math.PI / 2]]);
  // 팔(어깨에서 돌아간다) + 넓은 소매 + 손
  const arm = merge([
    [cyl(0.11, 0.2, 0.62, 6), body, [0, -0.31, 0]],
    [cyl(0.07, 0.06, 0.3, 5), '#b8a094', [0, -0.72, 0]],
    [new THREE.SphereGeometry(0.09, 6, 5), '#b8a094', [0, -0.88, 0]],
  ]);
  const eyes = merge([-0.09, 0.09].map((x): Piece => [new THREE.SphereGeometry(0.045, 6, 4), '#ffffff', [x, 2.0, 0.22]]));
  const s = { torso: merge(torso), arm, eyes };
  shapes.set(key, s);
  return s;
}

export class EnemyView {
  readonly group = new THREE.Group();
  /** 몸 전체 재질 (정점 색 × 이 색). 맞음·얼음·예비 동작은 빛(emissive)으로 보여 준다 */
  private mat: THREE.MeshStandardMaterial;
  private arms: THREE.Object3D[];
  private cone: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private telegraph: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> | null = null;
  private core: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial> | null = null;
  private t = 0;

  constructor(private scene: THREE.Scene, e: EnemyState) {
    const d = e.def;
    const S = shapeOf(e);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, emissive: '#000000' });
    const torso = new THREE.Mesh(S.torso, this.mat);
    torso.castShadow = true;
    const parts: THREE.Object3D[] = [torso, new THREE.Mesh(S.eyes, eyeMat)];
    // 예비 동작 때 들어 올린다
    this.arms = [-1, 1].map((s) => {
      const arm = new THREE.Mesh(S.arm, this.mat);
      arm.position.set(s * 0.52, 1.62, 0);
      arm.rotation.z = s * 0.12;
      parts.push(arm);
      return arm;
    });
    if (e.kind === 'bomber') {
      // 배에 달아오르는 불씨 덩어리 (예비 동작 중 빠르게 깜빡인다)
      this.core = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff6a1a', emissive: '#ff5a10', emissiveIntensity: 1.2 }));
      this.core.position.set(0, 1.15, 0.36);
      parts.push(this.core);
    }
    const half = (d.fov * Math.PI) / 180;
    this.cone = new THREE.Mesh(
      new THREE.CircleGeometry(d.vision / d.scale, 24, -Math.PI / 2 - half, half * 2),
      new THREE.MeshBasicMaterial({ color: CONE.patrol, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.cone.rotation.x = -Math.PI / 2;
    this.cone.position.y = 0.06;
    this.group.add(...parts, this.cone);
    this.group.scale.setScalar(d.scale);
    scene.add(this.group);
    this.sync(e);
  }

  sync(e: EnemyState) {
    this.group.visible = !e.gone;
    this.group.position.set(e.x, e.y, e.z);
    if (e.mode === 'down') {
      this.group.rotation.set(Math.PI / 2, e.heading, 0);
      this.group.position.y += 0.4;
      this.cone.visible = false;
      this.clearTelegraph();
      return;
    }
    this.group.rotation.set(0, e.heading, 0);
    // 몸 빛: 맞음(흰색) > 얼음(푸른색) > 예비 동작(붉게 달아오름)
    const glow = this.mat.emissive.set('#000000');
    this.mat.color.set(WHITE);
    if (e.hitFlash > 0) glow.copy(WHITE).multiplyScalar(0.6);
    else if (e.frozen > 0) { this.mat.color.copy(ICE); glow.copy(ICE).multiplyScalar(0.25); }
    else if (e.windup > 0) glow.copy(RED).multiplyScalar(0.25 + (1 - e.windup / e.def.windup) * 1.0);
    if (this.core) {
      this.t += 1 / 60;
      const blink = e.windup > 0 ? 0.5 + 0.5 * Math.sin(this.t * 40) : 0.5 + 0.2 * Math.sin(this.t * 4);
      this.core.material.emissiveIntensity = 0.6 + blink * 2.5;
    }
    const raise = e.windup > 0 ? Math.min(1, (1 - e.windup / e.def.windup) * 1.5) : 0;
    this.arms.forEach((a) => (a.rotation.x = -raise * 2.6));
    this.cone.visible = e.frozen <= 0;
    this.cone.material.color.set(CONE[e.mode]);
    this.cone.material.opacity = e.mode === 'patrol' ? 0.1 : e.mode === 'alert' ? 0.05 : 0.2;

    // 내려치기 범위 미리 보기
    if (e.windup > 0 && e.def.attack === 'slam') {
      if (!this.telegraph) {
        const r = e.def.slamRadius ?? 3;
        this.telegraph = new THREE.Mesh(new THREE.RingGeometry(r * 0.9, r, 40), new THREE.MeshBasicMaterial({ color: '#ff2a10', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        this.telegraph.rotation.x = -Math.PI / 2;
        this.scene.add(this.telegraph);
      }
      const k = 1 - e.windup / e.def.windup;
      const f = Math.min(e.def.reach * 0.6, 99);
      this.telegraph.position.set(e.x + Math.sin(e.heading) * f, e.y + 0.1, e.z + Math.cos(e.heading) * f);
      this.telegraph.material.opacity = 0.3 + 0.6 * k;
    } else this.clearTelegraph();
  }

  private clearTelegraph() {
    if (!this.telegraph) return;
    this.scene.remove(this.telegraph);
    this.telegraph.geometry.dispose();
    this.telegraph.material.dispose();
    this.telegraph = null;
  }

  dispose() {
    this.clearTelegraph();
    this.scene.remove(this.group);
    // 모양(geometry)은 같은 종류끼리 같이 쓰므로 버리지 않는다
    this.mat.dispose();
    this.cone.geometry.dispose();
    this.cone.material.dispose();
    this.core?.geometry.dispose();
    this.core?.material.dispose();
  }
}

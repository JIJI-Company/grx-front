// 1인칭 카타나: 카메라에 붙어 있다. 동작 모양(오른→왼, 왼→오른, 내려베기, 찌르기, 올려베기)마다 궤적이 다르고,
// 칼날 불빛은 캐릭터 색이다.
import * as THREE from 'three';
import type { SwingShape } from './combat';

type Pose = [number, number, number]; // pivot rotation x, y, z
const REST: Pose = [0.35, 0.18, -0.25];

/** 동작마다 [들어 올림, 베는 끝] 자세. 그 사이를 빠르게 지나간다 */
const SHAPES: Record<SwingShape, { wind: Pose; end: Pose; pos?: [number, number, number] }> = {
  rightToLeft: { wind: [0.2, 1.1, -1.3], end: [0.1, -1.2, -1.5] },
  leftToRight: { wind: [0.1, -1.0, 1.2], end: [0.2, 1.2, 1.4] },
  overhead: { wind: [1.5, 0.1, -0.2], end: [-1.1, -0.1, -0.1] },
  rising: { wind: [-1.0, 0.6, -0.6], end: [1.2, -0.4, 0.3] },
  thrust: { wind: [0.1, 0, -1.55], end: [0.05, 0, -1.55], pos: [0, 0, -0.35] },
};

export class SwordView {
  private root = new THREE.Group();
  private pivot = new THREE.Group();
  private edge: THREE.MeshStandardMaterial;
  private t = 1;
  private dur = 0.3;
  private shape: SwingShape = 'rightToLeft';
  private bob = 0;
  bobEnabled = true;

  constructor(camera: THREE.Camera) {
    const steel = new THREE.MeshStandardMaterial({ color: '#d9dde4', metalness: 0.9, roughness: 0.25 });
    this.edge = new THREE.MeshStandardMaterial({ color: '#ffd9b0', emissive: '#ff9a5a', emissiveIntensity: 0.6, metalness: 1, roughness: 0.2 });
    const wrap = new THREE.MeshStandardMaterial({ color: '#1a0d0f', roughness: 0.9 });
    const cord = new THREE.MeshStandardMaterial({ color: '#8a1a10', roughness: 0.8 });
    const gold = new THREE.MeshStandardMaterial({ color: '#b08a3a', metalness: 0.8, roughness: 0.4 });

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.045, 0.82), steel);
    blade.position.z = -0.53;
    const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.8), this.edge);
    bladeEdge.position.set(0, -0.024, -0.53);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.09, 4), steel);
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -0.985;
    const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.014, 12), gold);
    tsuba.rotation.x = Math.PI / 2;
    tsuba.position.z = -0.115;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.036, 0.22), wrap);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.04, 0.02), cord);
    tie.position.z = 0.08;
    const sword = new THREE.Group();
    sword.add(blade, bladeEdge, tip, tsuba, handle, tie);
    sword.rotation.x = 0.12;
    sword.traverse((o) => (o.renderOrder = 10));

    this.pivot.add(sword);
    this.root.add(this.pivot);
    this.root.position.set(0.3, -0.3, -0.42);
    camera.add(this.root);
    this.pose(REST);
  }

  /** 칼날 불빛을 캐릭터 색으로 */
  setColor(color: string) {
    this.edge.emissive.set(color);
    this.edge.color.set(color).lerp(new THREE.Color('#ffffff'), 0.5);
  }

  play(shape: SwingShape, dur: number) {
    this.shape = shape;
    this.dur = dur;
    this.t = 0;
  }

  private pose(p: Pose) {
    this.pivot.rotation.set(p[0], p[1], p[2]);
  }

  update(dt: number, moving: boolean, sprint: boolean) {
    this.bob += dt * (moving ? (sprint ? 14 : 9) : 0);
    const a = moving && this.bobEnabled ? (sprint ? 0.025 : 0.014) : 0;
    this.root.position.set(0.3 + Math.cos(this.bob * 0.5) * a, -0.3 + Math.abs(Math.sin(this.bob)) * a, -0.42);
    this.pivot.position.set(0, 0, 0);

    if (this.t >= 1) return this.pose(REST);
    this.t = Math.min(1, this.t + dt / this.dur);
    const S = SHAPES[this.shape];
    const k = this.t;
    // 0~0.25 들어 올림, 0.25~0.6 벰, 0.6~1 제자리
    const lerp = (a: Pose, b: Pose, e: number): Pose => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
    if (k < 0.25) this.pose(lerp(REST, S.wind, k / 0.25));
    else if (k < 0.6) {
      const e = (k - 0.25) / 0.35;
      this.pose(lerp(S.wind, S.end, 1 - (1 - e) ** 2));
      if (S.pos) this.pivot.position.set(S.pos[0] * e, S.pos[1] * e, S.pos[2] * Math.sin(e * Math.PI));
    } else this.pose(lerp(S.end, REST, (k - 0.6) / 0.4));
  }
}

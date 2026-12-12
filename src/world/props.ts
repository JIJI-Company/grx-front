// 소품 그리기: 종류마다 부품 몇 개로 된 본(template)을 만들고, 부품별로 InstancedMesh 하나씩 쓴다.
// 소품이 수백 개여도 그리기 호출은 부품 수만큼만 늘어난다.
import * as THREE from 'three';
import type { FloorLevel, PropKind } from './floorgen';

interface Part { geo: THREE.BufferGeometry; mat: THREE.Material; m: THREE.Matrix4; tint?: boolean; shadow?: boolean }
type TemplateKind = Exclude<PropKind, 'laundry'> | 'rope' | 'cloth';

const std = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...extra });
const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

function templates(): Record<TemplateKind, Part[]> {
  const wood = std('#6a4426'), dark = std('#2a1a10'), white = std('#ffffff');
  const cyl = (rt: number, rb: number, h: number, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const cloth = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, side: THREE.DoubleSide, emissive: '#3a3030', emissiveIntensity: 0.6 });
  return {
    barrel: [
      { geo: cyl(0.4, 0.38, 1.0, 12), mat: wood, m: at(0, 0.5, 0), shadow: true },
      { geo: cyl(0.43, 0.43, 0.07, 12), mat: dark, m: at(0, 0.2, 0) },
      { geo: cyl(0.42, 0.42, 0.07, 12), mat: dark, m: at(0, 0.82, 0) },
      { geo: cyl(0.36, 0.36, 0.04, 12), mat: std('#8a6040'), m: at(0, 1.0, 0) },
    ],
    cart: [
      { geo: box(1.5, 0.18, 2.4), mat: wood, m: at(0, 0.75, 0), shadow: true },
      { geo: box(0.08, 0.35, 2.4), mat: wood, m: at(-0.72, 0.98, 0) },
      { geo: box(0.08, 0.35, 2.4), mat: wood, m: at(0.72, 0.98, 0) },
      { geo: cyl(0.48, 0.48, 0.1, 14), mat: dark, m: at(-0.85, 0.48, -0.2, 0, 0, Math.PI / 2), shadow: true },
      { geo: cyl(0.48, 0.48, 0.1, 14), mat: dark, m: at(0.85, 0.48, -0.2, 0, 0, Math.PI / 2), shadow: true },
      { geo: box(0.07, 0.07, 1.4), mat: dark, m: at(-0.5, 0.7, 1.8, -0.25) },
      { geo: box(0.07, 0.07, 1.4), mat: dark, m: at(0.5, 0.7, 1.8, -0.25) },
      { geo: box(1.1, 0.5, 1.3), mat: std('#a89070'), m: at(0, 1.1, -0.3) }, // 짐 (거적)
    ],
    banner: [
      { geo: cyl(0.05, 0.05, 4.4, 6), mat: dark, m: at(0, 2.2, 0), shadow: true },
      { geo: cyl(0.03, 0.03, 0.9, 5), mat: dark, m: at(0.42, 4.2, 0, 0, 0, Math.PI / 2) },
      { geo: new THREE.PlaneGeometry(0.75, 2.6), mat: cloth, m: at(0.42, 2.85, 0, 0, Math.PI / 2), tint: true, shadow: true },
    ],
    rope: [{ geo: cyl(0.015, 0.015, 1, 4).rotateX(Math.PI / 2), mat: dark, m: new THREE.Matrix4() }],
    cloth: [{ geo: new THREE.PlaneGeometry(0.6, 0.85).translate(0, -0.42, 0), mat: cloth, m: new THREE.Matrix4(), tint: true, shadow: true }],
    torii: [
      { geo: cyl(0.2, 0.24, 5, 10), mat: white, m: at(-2.5, 2.5, 0), tint: true, shadow: true },
      { geo: cyl(0.2, 0.24, 5, 10), mat: white, m: at(2.5, 2.5, 0), tint: true, shadow: true },
      { geo: box(6.6, 0.4, 0.55), mat: white, m: at(0, 5.15, 0), tint: true, shadow: true },
      { geo: box(6.9, 0.15, 0.7), mat: std('#1a0c08'), m: at(0, 5.42, 0) },
      { geo: box(5.6, 0.25, 0.3), mat: white, m: at(0, 4.35, 0), tint: true },
    ],
    candle: [
      { geo: cyl(0.18, 0.22, 0.06, 8), mat: dark, m: at(0, 0.03, 0) },
      { geo: cyl(0.04, 0.05, 0.9, 6), mat: dark, m: at(0, 0.48, 0) },
      { geo: cyl(0.12, 0.08, 0.05, 8), mat: dark, m: at(0, 0.94, 0) },
      { geo: cyl(0.05, 0.05, 0.22, 8), mat: std('#efe6d6'), m: at(0, 1.07, 0) },
      { geo: new THREE.SphereGeometry(0.045, 6, 4).scale(1, 1.8, 1), mat: new THREE.MeshBasicMaterial({ color: '#ffd28a' }), m: at(0, 1.24, 0) },
    ],
    ofuda: [{ geo: new THREE.PlaneGeometry(0.16, 0.46), mat: new THREE.MeshStandardMaterial({ map: ofudaTexture(), roughness: 1, emissive: '#3a2a18', emissiveIntensity: 0.4 }), m: new THREE.Matrix4() }],
  };
}

/** 소품을 root에 붙인다. 반환: 불꽃 위치 (빛 번짐을 띄울 자리) */
export function buildProps(level: FloorLevel, root: THREE.Object3D): THREE.Vector3[] {
  const items: Record<TemplateKind, { m: THREE.Matrix4; c?: THREE.Color }[]> = { barrel: [], cart: [], banner: [], rope: [], cloth: [], torii: [], candle: [], ofuda: [] };
  const flames: THREE.Vector3[] = [];
  const Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
  const CLOTH = ['#e8dcc8', '#3a4a6a', '#8a2a1a', '#c8b48a', '#5a6a4a'];
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const p of level.props) {
    const pos = new THREE.Vector3(...p.p);
    const m = new THREE.Matrix4().compose(pos, Q.setFromAxisAngle(Y, p.rot), ONE);
    const c = p.color ? new THREE.Color(p.color) : undefined;
    if (p.kind === 'laundry') {
      // 줄 하나 + 늘어진 천 여러 장
      const len = p.len ?? 8;
      items.rope.push({ m: new THREE.Matrix4().compose(pos, Q, new THREE.Vector3(1, 1, len)) });
      const dir = new THREE.Vector3(Math.sin(p.rot), 0, Math.cos(p.rot));
      const along = new THREE.Quaternion().setFromAxisAngle(Y, p.rot + Math.PI / 2); // 천은 줄을 따라 펼친다
      for (let k = -len / 2 + 0.8; k < len / 2 - 0.5; k += 0.9 + rnd() * 0.6) {
        if (rnd() < 0.25) continue;
        const cp = pos.clone().addScaledVector(dir, k);
        items.cloth.push({ m: new THREE.Matrix4().compose(cp, along, new THREE.Vector3(0.8 + rnd() * 0.6, 0.7 + rnd() * 0.6, 1)), c: new THREE.Color(CLOTH[Math.floor(rnd() * CLOTH.length)]) });
      }
      continue;
    }
    items[p.kind].push({ m, c });
    if (p.kind === 'candle') flames.push(pos.clone().add(new THREE.Vector3(0, 1.24, 0)));
  }
  const T = templates();
  const tmp = new THREE.Matrix4();
  for (const kind of Object.keys(items) as TemplateKind[]) {
    const list = items[kind];
    if (!list.length) continue;
    for (const part of T[kind]) {
      const mesh = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      list.forEach((it, i) => {
        mesh.setMatrixAt(i, tmp.multiplyMatrices(it.m, part.m));
        if (part.tint) mesh.setColorAt(i, it.c ?? new THREE.Color('#ffffff'));
      });
      mesh.castShadow = !!part.shadow;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  }
  return flames;
}

/** 부적: 누런 종이 + 붉은 붓글씨 획 */
let ofudaTex: THREE.Texture | null = null;
function ofudaTexture() {
  if (ofudaTex) return ofudaTex;
  const c = document.createElement('canvas');
  c.width = 32; c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e8dcb8'; g.fillRect(0, 0, 32, 96);
  g.strokeStyle = '#a01a10'; g.lineWidth = 3; g.lineCap = 'round';
  g.strokeRect(3, 3, 26, 90);
  g.beginPath();
  for (const [x0, y0, x1, y1] of [[10, 14, 22, 14], [16, 10, 16, 30], [9, 38, 23, 46], [23, 38, 9, 50], [16, 56, 16, 84], [10, 66, 22, 66], [8, 78, 24, 76]]) { g.moveTo(x0, y0); g.lineTo(x1, y1); }
  g.stroke();
  ofudaTex = new THREE.CanvasTexture(c);
  ofudaTex.colorSpace = THREE.SRGBColorSpace;
  return ofudaTex;
}

// 바깥 두 층 (성 밖·성 입구): 무작위 방 대신 '장소의 흐름'이 있는 배치.
//   성 밖  = 시작 → 큰길 양옆 마을·장터 → 성곽과 성문(출구)
//   성 입구 = 성문 안 첫 마당(막사·석등) → 안쪽 문 → 돌 기단 위 천수각(문 = 출구, 지하로)
// 세부(집 크기·길 굽이·장터 위치)는 시드로 바뀐다. 순수 데이터만 만든다.
import type { CharacterDef } from '../data/characters';
import type { FloorDef } from '../data/floors';
import type { EnemyKind } from '../game/enemies';
import { between, mulberry32, pickOf, type Rng } from '../util/rng';
import type { V3 } from './collision';
import type { FloorLevel, PropKind, Room } from './floorgen';
import { placePotions } from './items';

const STONE = '#4a4446', STONE_DARK = '#383234', PLASTER = '#d8d0c0', ROAD = '#4a3e34', TILE = '#2a2a34', WOOD_DARK = '#2e1a10';

/** 바깥 층 공통 도구 */
class Builder {
  readonly L: FloorLevel;
  constructor(def: FloorDef, private r: Rng, private ch: CharacterDef) {
    this.L = { def, rooms: [], edges: [], bridges: [], blocks: [], boxes: [], glows: [], roofs: [], lanterns: [], trees: [], props: [], enemies: [], items: [], start: [0, 0, 0], exit: [0, 0, 0], ground: 0 };
  }
  /** 보이기만 하는 상자 */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
    this.L.boxes.push({ p: [x, y + h / 2, z], s: [w, h, d], color });
  }
  /** 막히고 올라설 수 있는 상자 */
  solid(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
    this.box(x, y, z, w, h, d, color);
    this.L.blocks.push({ x, z, y0: y, h: y + h, rh: 0, rx: w / 2, rz: d / 2 });
  }
  /** 우진각 지붕 (보이기만) */
  roof(x: number, y: number, z: number, w: number, h: number, d: number, color = TILE) {
    this.L.roofs.push({ p: [x, y, z], s: [w, h, d], color });
  }
  /** 걸을 수 있는 집: 벽 + 지붕(올라설 수 있음) + 장지문 불빛 */
  house(x: number, z: number, y0: number, w: number, d: number, wh: number, rh: number, glow = true) {
    const T = this.ch.theme;
    this.box(x, y0, z, w, wh, d, pickOf(this.r, T.walls));
    const rx = (w / 2) * 1.2, rz = (d / 2) * 1.2;
    this.roof(x, y0 + wh, z, rx * 2, rh, rz * 2, pickOf(this.r, T.roofs));
    this.L.blocks.push({ x, z, y0, h: y0 + wh, rh, rx, rz });
    if (glow) for (const sg of [1, -1]) {
      this.L.glows.push({ p: [x, y0 + wh * 0.5, z + sg * (d / 2 + 0.03)], s: [w * 0.78, wh * 0.5, 0.05] });
      this.L.glows.push({ p: [x + sg * (w / 2 + 0.03), y0 + wh * 0.5, z], s: [0.05, wh * 0.5, d * 0.78] });
    }
  }
  prop(kind: PropKind, x: number, y: number, z: number, rot = 0, extra: { len?: number; color?: string } = {}) {
    this.L.props.push({ kind, p: [x, y, z], rot, ...extra });
  }
  /** 술통 1~3개 (막힘) */
  barrels(x: number, z: number, y = 0) {
    const n = 1 + Math.floor(this.r() * 3);
    for (let k = 0; k < n; k++) {
      const bx = x + (k % 2) * 1.0, bz = z + Math.floor(k / 2) * 1.0;
      this.prop('barrel', bx, y, bz, this.r() * 3);
      this.L.blocks.push({ x: bx, z: bz, y0: y, h: y + 1.1, rh: 0, rx: 0.45, rz: 0.45 });
    }
  }
  /** 손수레 (막힘) */
  cart(x: number, z: number, rot: number, y = 0) {
    this.prop('cart', x, y, z, rot);
    const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
    this.L.blocks.push({ x, z, y0: y, h: y + 1.0, rh: 0, rx: 0.8 * c + 1.3 * s, rz: 0.8 * s + 1.3 * c });
  }
  banner(x: number, z: number, color: string) {
    this.prop('banner', x, 0, z, 0, { color });
  }
  lantern(x: number, y: number, z: number, scale = 1) {
    this.L.lanterns.push({ p: [x, y, z], scale });
  }
  /** 돌 석등 (막힘) */
  stoneLantern(x: number, z: number, y = 0) {
    this.solid(x, y, z, 0.8, 1.5, 0.8, STONE);
    this.lantern(x, y + 1.7, z, 0.7);
  }
  tree(x: number, z: number, y = 0, color?: string) {
    this.L.trees.push({ p: [x, y, z], scale: between(this.r, 0.8, 1.3), color: color ?? pickOf(this.r, ['#2a4a32', '#1e3a28', '#34523a', '#f4a3c0']) });
  }
  room(type: Room['type'], x: number, z: number, w: number, d: number, y = 0): number {
    const id = this.L.rooms.length;
    this.L.rooms.push({ id, gx: 0, gz: id, x, y, z, w, d, type });
    return id;
  }
  link(a: number, b: number) {
    this.L.edges.push([a, b]);
  }
  enemy(kind: EnemyKind, points: V3[], room: number, spin = 0) {
    this.L.enemies.push({ kind, points, heading: this.r() * Math.PI * 2, room, spin });
  }
  /** 망루: 기둥 네 개 + 평평한 꼭대기(올라설 수 있음) + 감시자 */
  watchtower(x: number, z: number, room: number, h = 10) {
    for (const [dx, dz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) this.box(x + dx, 0, z + dz, 0.35, h, 0.35, WOOD_DARK);
    this.solid(x, h, z, 4.4, 0.6, 4.4, '#3b1d10');
    this.roof(x, h + 2.6, z, 5.2, 1.6, 5.2);
    this.lantern(x, h + 2.2, z, 1.2);
    this.enemy('lookout', [[x, h + 0.6, z]], room, 0.45);
  }
  /** 성벽 한 칸: 돌 아랫단 + 흰 회벽 + 기와 (올라설 수 있음) */
  wall(x: number, z: number, w: number, d: number, h = 9) {
    this.solid(x, 0, z, w, h * 0.55, d, STONE);
    this.solid(x, h * 0.55, z, w * 0.92, h * 0.45, d * 0.92, PLASTER);
    this.roof(x, h, z, w + 1.2, 1.2, d + 1.2);
  }
}

export function generateOutside(seed: number, def: FloorDef, ch: CharacterDef): FloorLevel {
  const r = mulberry32(seed);
  const B = new Builder(def, r, ch);
  if (def.index === 0) townAndGate(B, r);
  else outerBailey(B, r);
  const L = B.L;
  // 땅 하나 (바깥은 허공이 없다)
  const xs = L.rooms.flatMap((R) => [R.x - R.w / 2, R.x + R.w / 2]), zs = L.rooms.flatMap((R) => [R.z - R.d / 2, R.z + R.d / 2]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  L.blocks.push({ x: cx, z: cz, y0: -2, h: 0, rh: 0, rx: (Math.max(...xs) - Math.min(...xs)) / 2 + 150, rz: (Math.max(...zs) - Math.min(...zs)) / 2 + 150 });
  // 회복약: 성 밖은 길 가운데쯤·장터, 성 입구는 마당 두 곳
  placePotions(L, L.rooms.filter((R) => R.type !== 'start' && R.type !== 'exit'), 2, r);
  return L;
}

// ───────── 성 밖: 큰길 마을 → 성문 ─────────
function townAndGate(B: Builder, r: Rng) {
  // 큰길: 시작(0,0)에서 -z로 네 구간, 살짝 굽는다
  const pts: [number, number][] = [[0, 0]];
  for (let i = 1; i <= 4; i++) pts.push([pts[i - 1][0] + between(r, -7, 7), -i * 44]);
  const gateZ = pts[4][1] - 30, gateX = pts[4][0];
  pts.push([gateX, gateZ + 6]);
  const marketSeg = 1 + Math.floor(r() * 2); // 장터가 붙는 구간
  const marketSide = r() < 0.5 ? -1 : 1;

  let prevRoom = -1;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, len = Math.hypot(x1 - x0, z1 - z0);
    // 길 (보이는 띠) + 걸을 수 있는 구역
    const ang = Math.atan2(x1 - x0, z1 - z0);
    for (let s = 0; s < len; s += 4) {
      const t = s / len;
      B.box(x0 + (x1 - x0) * t, 0.005, z0 + (z1 - z0) * t, 9, 0.02, 4.4, ROAD);
    }
    const room = B.room(i === 0 ? 'start' : 'courtyard', mx, mz, Math.abs(x1 - x0) + 12, len + 2);
    if (prevRoom >= 0) B.link(prevRoom, room);
    prevRoom = room;

    // 양옆 집 줄: 길에서 9~10m, 11m 간격, 가끔 골목
    const nx = Math.cos(ang), nz = -Math.sin(ang); // 길 옆 방향
    for (const side of [-1, 1]) {
      if (i === marketSeg && side === marketSide) continue; // 장터 자리
      for (let s = 6; s < len - 4; s += 11) {
        if (r() < 0.2) continue; // 골목
        const t = s / len;
        const off = between(r, 9, 10.5);
        const hx = x0 + (x1 - x0) * t + nx * side * off, hz = z0 + (z1 - z0) * t + nz * side * off;
        const wh = between(r, 3.6, 5), rh = between(r, 1.8, 2.6);
        const hw = between(r, 7, 9);
        B.house(hx, hz, 0, hw, between(r, 6, 7.5), wh, rh);
        // 집 앞 술통
        if (r() < 0.4) B.barrels(hx - side * (hw / 2 + 0.6), hz + between(r, -2, 2));
        if (r() < 0.25) B.house(hx, hz, wh + rh * 0.35, 5.5, 5, 2.8, 1.8);
        // 집 뒤 나무
        if (r() < 0.6) B.tree(hx + nx * side * 7, hz + nz * side * 7);
      }
    }
    // 길가 석등
    for (let s = 5; s < len; s += 15) {
      const t = s / len;
      for (const side of [-1, 1]) B.stoneLantern(x0 + (x1 - x0) * t + nx * side * 5.2, z0 + (z1 - z0) * t + nz * side * 5.2);
    }
    // 길을 가로지르는 빨랫줄 (머리 위 3.4m)
    for (let s = 9; s < len - 6; s += 16) {
      if (r() < 0.45) continue;
      const t = s / len;
      B.prop('laundry', x0 + (x1 - x0) * t, 3.4, z0 + (z1 - z0) * t, ang + Math.PI / 2, { len: 11 });
    }
    // 노보리 깃발
    for (let s = 12; s < len; s += 22) {
      const t = s / len, side = (s / 22) % 2 ? 1 : -1;
      B.banner(x0 + (x1 - x0) * t + nx * side * 5.4, z0 + (z1 - z0) * t + nz * side * 5.4, pickOf(r, ['#8a1a12', '#e8dcc8', '#2a3a5a']));
    }
    // 순찰
    if (i > 0) B.enemy('grunt', [[x0 + nx * 2, 0, z0], [x1 + nx * 2, 0, z1]], room);
    if (i >= 2 && r() < 0.7) B.enemy(r() < 0.5 ? 'archer' : 'grunt', [[x1 - nx * 2, 0, z1], [x0 - nx * 2, 0, z0]], room);

    // 장터: 노점·우물·등불, 경비 둘
    if (i === marketSeg) {
      const px = mx + nx * marketSide * 17, pz = mz + nz * marketSide * 17;
      const plaza = B.room('courtyard', px, pz, 24, 24);
      B.link(room, plaza);
      B.box(px, 0.01, pz, 24, 0.02, 24, '#3a3028');
      for (let k = 0; k < 5; k++) {
        const sx = px + between(r, -8, 8), sz = pz + between(r, -8, 8);
        B.solid(sx, 0, sz, 2.4, 1, 1.4, '#5a3a22'); // 노점 판
        B.roof(sx, 2.2, sz, 3.2, 0.6, 2.2, pickOf(r, ['#7a1a10', '#2a4a6a', '#6a5a2a']));
        B.lantern(sx + 1.2, 1.9, sz, 0.6);
      }
      B.solid(px, 0, pz, 2.2, 0.9, 2.2, STONE); // 우물
      B.cart(px + 9, pz + 9, between(r, 0, 3));
      B.barrels(px - 10, pz + 9);
      B.enemy('grunt', [[px - 8, 0, pz], [px + 8, 0, pz]], plaza);
      B.enemy('grunt', [[px, 0, pz - 8], [px, 0, pz + 8]], plaza);
    }
  }

  // 성곽과 성문 (문 사이 8m가 출구)
  const half = 4;
  B.wall(gateX - half - 26, gateZ, 52, 4);
  B.wall(gateX + half + 26, gateZ, 52, 4);
  for (const s of [-1, 1]) {
    B.solid(gateX + s * (half + 3), 0, gateZ, 6, 11, 6, STONE_DARK); // 문 기둥 탑
    B.roof(gateX + s * (half + 3), 11, gateZ, 8, 3, 8);
    B.lantern(gateX + s * (half + 0.6), 4, gateZ + 3.2, 1.3);
    B.banner(gateX + s * (half + 7), gateZ + 4, '#8a1a12');
  }
  B.box(gateX, 8.2, gateZ, half * 2 + 12, 2.2, 7, WOOD_DARK); // 문 위 누각
  B.roof(gateX, 10.4, gateZ, half * 2 + 14, 3.2, 9);
  const gateRoom = B.room('exit', gateX, gateZ + 4, 16, 14);
  B.link(prevRoom, gateRoom);
  // 문 앞을 막아 서지 않게: 망루는 문에서 떨어뜨리고, 경비는 성벽을 따라 넓게 왕복한다 (멀리 있을 때가 틈)
  B.watchtower(gateX - 26, gateZ + 9, gateRoom);
  B.watchtower(gateX + 26, gateZ + 9, gateRoom);
  B.enemy('grunt', [[gateX - 20, 0, gateZ + 10], [gateX + 20, 0, gateZ + 10]], gateRoom);

  B.L.start = [0, 0, -3];
  B.L.exit = [gateX, 0, gateZ];
}

// ───────── 성 입구: 성곽 안 첫 마당 → 안쪽 문 → 천수각 ─────────
function outerBailey(B: Builder, r: Rng) {
  const W = 92; // 성곽 안 폭
  const z0 = 6, zInner = -78, zBack = -168;
  const midX = between(r, -3, 3);
  // 바깥 성곽 (사방)
  B.wall(0, z0 + 2, W + 8, 4); // 뒤 (들어온 문 쪽, 막혀 있음)
  B.wall(0, zBack - 2, W + 8, 4);
  B.wall(-W / 2 - 2, (z0 + zBack) / 2, 4, z0 - zBack + 8);
  B.wall(W / 2 + 2, (z0 + zBack) / 2, 4, z0 - zBack + 8);
  // 모서리 망루 (야구라)
  for (const [x, z] of [[-W / 2 + 6, z0 - 6], [W / 2 - 6, -40]] as const) B.watchtower(x, z, 0);

  // 첫 마당
  const yard = B.room('start', midX, (z0 + zInner) / 2, W - 6, z0 - zInner - 6);
  // 가운데 길 + 석등
  for (let z = z0 - 4; z > zInner + 2; z -= 4) B.box(midX, 0.005, z, 7, 0.02, 4.2, ROAD);
  for (let z = z0 - 10; z > zInner + 6; z -= 12) for (const s of [-1, 1]) B.stoneLantern(midX + s * 5, z);
  for (let z = z0 - 16; z > zInner + 6; z -= 12) for (const s of [-1, 1]) B.banner(midX + s * 5.6, z, '#e8dcc8');
  // 양쪽 막사(긴 집)와 창고
  for (const s of [-1, 1]) {
    for (let z = z0 - 14; z > zInner + 14; z -= 24) {
      if (r() < 0.15) continue;
      B.house(s * (W / 2 - 9), z, 0, 10, between(r, 16, 20), 4.5, 2.4);
      if (r() < 0.6) B.barrels(s * (W / 2 - 15.6), z + between(r, -5, 5));
    }
    B.cart(s * 16, between(r, zInner + 14, z0 - 14), between(r, 0, 3));
    for (let k = 0; k < 3; k++) B.tree(s * between(r, 14, 22), between(r, zInner + 10, z0 - 10), 0, '#1e3a28');
  }
  B.enemy('grunt', [[midX - 3, 0, z0 - 8], [midX - 3, 0, zInner + 8]], yard);
  B.enemy('grunt', [[-20, 0, -20], [20, 0, -20]], yard);
  B.enemy(r() < 0.5 ? 'archer' : 'grunt', [[-25, 0, -55], [-25, 0, -10]], yard);
  B.enemy('brute', [[midX + 18, 0, zInner + 12], [midX - 18, 0, zInner + 12]], yard);

  // 안쪽 성벽과 문
  const half = 4.5;
  B.wall(midX - half - (W / 2 + midX - half) / 2, zInner, W / 2 + midX - half, 4, 8);
  B.wall(midX + half + (W / 2 - midX - half) / 2, zInner, W / 2 - midX - half, 4, 8);
  B.box(midX, 6.4, zInner, half * 2 + 4, 1.8, 6, WOOD_DARK);
  B.roof(midX, 8.2, zInner, half * 2 + 7, 2.6, 8);
  for (const s of [-1, 1]) B.lantern(midX + s * (half - 0.6), 3.6, zInner + 3.2, 1.2);
  const gate = B.room('courtyard', midX, zInner, half * 2, 8);
  B.link(yard, gate);
  B.enemy('grunt', [[midX - 22, 0, zInner + 6], [midX + 22, 0, zInner + 6]], gate); // 안쪽 문 앞을 넓게 왕복

  // 안쪽 마당: 정원·나무, 가운데 돌 기단 위 천수각
  const inner = B.room('courtyard', midX, (zInner + zBack) / 2, W - 6, zInner - zBack - 8);
  B.link(gate, inner);
  for (let k = 0; k < 8; k++) {
    const s = r() < 0.5 ? -1 : 1;
    B.tree(midX + s * between(r, 18, 36), between(r, zBack + 10, zInner - 10), 0, pickOf(r, ['#f4a3c0', '#1e3a28', '#c94a3a']));
  }
  for (let z = zInner - 6; z > -100; z -= 4) B.box(midX, 0.005, z, 7, 0.02, 4.2, ROAD);
  const bx = midX, bz = -132, bw = 40, bd = 34, bh = 8;
  B.solid(bx, 0, bz, bw, bh, bd, STONE); // 돌 기단
  // 기단 앞 계단 (한 칸 0.57m)
  for (let s = 0; s < 14; s++) {
    const sy = (s + 1) * 0.57, sz = bz + bd / 2 + 7 - s * 0.5;
    B.solid(bx, sy - 0.5, sz, 9, 0.5, 1, '#5a5052');
  }
  // 천수각 3층
  let ty = bh, s = 26;
  for (let k = 0; k < 3; k++) {
    B.house(bx, bz - 3, ty, s, s * 0.8, 5, k === 2 ? 4.5 : 3.4);
    ty += 5 + 1.3;
    s *= 0.74;
  }
  // 천수각 정문: 기단 위, 1층 벽 바로 앞 → 여기가 출구 (지하로 내려가는 문)
  const doorZ = bz - 3 + (26 * 0.8) / 2 * 1.2 + 1.4;
  B.box(bx, bh, doorZ - 1.2, 4.4, 4, 0.4, '#1a0c06');
  B.lantern(bx - 2.8, bh + 3, doorZ, 1.2);
  B.lantern(bx + 2.8, bh + 3, doorZ, 1.2);
  const top = B.room('exit', bx, bz, bw, bd, bh);
  B.link(inner, top);
  // 천수각 문 경비: 기단 위를 한 바퀴 돈다 (천수각 뒤로 돌아간 사이가 틈)
  const lx = bw / 2 - 3, back = bz - bd / 2 + 0.7, front = bz + bd / 2 - 2.5;
  B.enemy('grunt', [[bx - lx, bh, back], [bx + lx, bh, back], [bx + lx, bh, front], [bx - lx, bh, front]], top);
  B.enemy(r() < 0.5 ? 'archer' : 'grunt', [[midX - 22, 0, -110], [midX + 22, 0, -110]], inner);
  B.enemy('grunt', [[midX + 24, 0, -100], [midX + 24, 0, -160]], inner);
  B.watchtower(-W / 2 + 6, zBack + 8, inner);

  B.L.start = [midX, 0, z0 - 4];
  B.L.exit = [bx, bh, doorZ];
}

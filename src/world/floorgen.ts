// 한 층 만들기: 순수 데이터만 만든다 (three 없음). 그리는 건 render.ts, 충돌은 collision.ts.
// 격자 위를 무작위로 걸으며 방을 놓고, 방끼리 계단 다리로 잇는다. 같은 시드면 같은 층이 나온다.
import { PHYS } from '../config';
import type { CharacterDef } from '../data/characters';
import type { FloorDef } from '../data/floors';
import { ENEMIES, type EnemyKind } from '../game/enemies';
import { between, mulberry32, pickOf, type Rng } from '../util/rng';
import type { Block, V3 } from './collision';
import { placePotions, type ItemSpec } from './items';
import { generateOutside } from './outsidegen';

export type RoomType = 'start' | 'exit' | 'courtyard' | 'hall' | 'garden' | 'tower' | 'shrine' | 'pit' | 'shoji' | 'terrace';

export interface Room {
  id: number;
  /** 격자 칸 */
  gx: number;
  gz: number;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  type: RoomType;
}
export interface BoxSpec { p: V3; s: V3; color: string }
export interface GlowSpec { p: V3; s: V3 }
export interface RoofSpec { p: V3; s: V3; color: string }
export interface LanternSpec { p: V3; scale: number }
export interface TreeSpec { p: V3; scale: number; color: string }
/** 보이기만 하는 소품 (막히는 것은 blocks에 따로 넣는다). len = 빨랫줄 길이 */
export type PropKind = 'barrel' | 'cart' | 'banner' | 'laundry' | 'torii' | 'candle' | 'ofuda';
export interface PropSpec { kind: PropKind; p: V3; rot: number; len?: number; color?: string }
export interface EnemySpec {
  kind: EnemyKind;
  points: V3[];
  heading: number;
  room: number;
  spin: number;
}

export interface FloorLevel {
  def: FloorDef;
  rooms: Room[];
  edges: [number, number][];
  bridges: { a: number; b: number; steps: V3[] }[];
  blocks: Block[];
  boxes: BoxSpec[];
  glows: GlowSpec[];
  roofs: RoofSpec[];
  lanterns: LanternSpec[];
  trees: TreeSpec[];
  props: PropSpec[];
  enemies: EnemySpec[];
  /** 회복약 같은 줍는 물건 */
  items: ItemSpec[];
  start: V3;
  /** 다음 층으로 내려가는 문 */
  exit: V3;
  /** 바깥 층의 땅 높이 (지하는 null = 허공) */
  ground: number | null;
}

/** 모든 성에 공통으로 섞이는 혈귀 비율 (각 혈귀의 minFloor부터 나온다) */
const EXTRA_ENEMIES: Partial<Record<EnemyKind, number>> = { spear: 2, poison: 1.5, bomber: 1.2 };

const CELL = 58;
const BRIDGE_W = 4;
const DARK = '#1e0d07';
const DIRS: [number, number][] = [[0, -1], [0, -1], [1, 0], [-1, 0], [0, 1]]; // 앞(-z)으로 더 자주 뻗는다

export function generateFloor(seed: number, def: FloorDef, ch: CharacterDef): FloorLevel {
  // 성 밖·성 입구는 장소 흐름이 있는 전용 배치 (outsidegen.ts)
  if (def.outside) return generateOutside(seed, def, ch);
  const r: Rng = mulberry32(seed);
  // 적 종류는 캐릭터마다 다르게, 배치 자리는 같게
  const re: Rng = mulberry32(seed ^ hashStr(ch.id));
  const T = ch.theme;
  const L: FloorLevel = {
    def, rooms: [], edges: [], bridges: [], blocks: [], boxes: [], glows: [], roofs: [], lanterns: [], trees: [], props: [], enemies: [], items: [],
    start: [0, 0, 0], exit: [0, 0, 0], ground: null,
  };
  const box = (p: V3, s: V3, color: string) => L.boxes.push({ p, s, color });
  const lantern = (p: V3, scale = 1) => L.lanterns.push({ p, scale });
  const prop = (kind: PropKind, p: V3, rot = 0, color?: string) => L.props.push({ kind, p, rot, color });
  /** 술통 1~3개 (막힘) */
  const barrels = (x: number, z: number, y: number) => {
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const bx = x + (k % 2) * 1.0 - 0.5, bz = z + Math.floor(k / 2) * 1.0;
      prop('barrel', [bx, y, bz], r() * 3);
      L.blocks.push({ x: bx, z: bz, y0: y, h: y + 1.1, rh: 0, rx: 0.45, rz: 0.45 });
    }
  };
  /** 촛대 몇 개 */
  const candles = (x: number, z: number, y: number) => {
    for (let k = 0; k < 3; k++) prop('candle', [x + between(r, -1, 1), y, z + between(r, -1, 1)], 0);
  };

  // ── 1. 방 자리: 격자 위 무작위 걷기
  const at = new Map<string, number>();
  const key = (x: number, z: number) => `${x},${z}`;
  const addRoom = (gx: number, gz: number, y: number) => {
    const id = L.rooms.length;
    const big = r() < 0.25;
    L.rooms.push({
      id, gx, gz, y,
      x: gx * CELL + between(r, -5, 5),
      z: gz * CELL + between(r, -5, 5),
      w: big ? between(r, 30, 36) : between(r, 22, 30),
      d: big ? between(r, 30, 36) : between(r, 22, 30),
      type: 'courtyard',
    });
    at.set(key(gx, gz), id);
    return id;
  };
  addRoom(0, 0, 0);
  for (let guard = 0; L.rooms.length < def.rooms && guard < 500; guard++) {
    // 최근 방에서 더 자주 뻗어 길쭉한 길과 곁가지가 섞이게
    const from = L.rooms[r() < 0.6 ? L.rooms.length - 1 : Math.floor(r() * L.rooms.length)];
    const [dx, dz] = pickOf(r, DIRS);
    const gx = from.gx + dx, gz = from.gz + dz;
    if (at.has(key(gx, gz))) continue;
    const y = from.y + between(r, -3, 6);
    const id = addRoom(gx, gz, y);
    L.edges.push([from.id, id]);
  }
  // 고리: 이웃인데 안 이어진 방을 가끔 잇는다 (막다른 길만 있지 않게)
  for (const a of L.rooms) {
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const b = at.get(key(a.gx + dx, a.gz + dz));
      if (b === undefined || L.edges.some(([p, q]) => (p === a.id && q === b) || (p === b && q === a.id))) continue;
      if (Math.abs(L.rooms[b].y - a.y) < 9 && r() < 0.22) L.edges.push([a.id, b]);
    }
  }

  // ── 2. 시작·출구: 출구는 시작에서 가장 먼 방
  const dist = bfs(L.rooms.length, L.edges, 0);
  const exitId = dist.indexOf(Math.max(...dist));
  L.rooms[0].type = 'start';
  L.rooms[0].w = L.rooms[0].d = 22;
  L.rooms[exitId].type = 'exit';
  L.rooms[exitId].w = Math.max(L.rooms[exitId].w, 30);
  L.rooms[exitId].d = Math.max(L.rooms[exitId].d, 30);
  for (const R of L.rooms) if (R.type === 'courtyard') R.type = pickOf(r, ['courtyard', 'courtyard', 'hall', 'garden', 'tower', 'shrine', 'pit', 'shoji', 'terrace'] as const);

  // ── 3. 바닥: 허공에 떠 있는 판 + 아래로 늘어진 기둥
  const plate = (x: number, z: number, y: number, w: number, d: number) => {
    box([x, y - 0.6, z], [w, 1.2, d], '#2b140b');
    L.blocks.push({ x, z, y0: y - 1.2, h: y, rh: 0, rx: w / 2, rz: d / 2 });
  };
  for (const R of L.rooms) {
    if (R.type === 'pit') {
      // 구멍 방: 가운데가 뚫린 고리 모양 판 (떨어지면 끝없는 아래로)
      const hw = R.w * 0.2, hd = R.d * 0.2;
      plate(R.x, R.z - (R.d / 2 + hd) / 2, R.y, R.w, R.d / 2 - hd);
      plate(R.x, R.z + (R.d / 2 + hd) / 2, R.y, R.w, R.d / 2 - hd);
      plate(R.x - (R.w / 2 + hw) / 2, R.z, R.y, R.w / 2 - hw, hd * 2);
      plate(R.x + (R.w / 2 + hw) / 2, R.z, R.y, R.w / 2 - hw, hd * 2);
    } else plate(R.x, R.z, R.y, R.w, R.d);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const len = between(r, 18, 50);
      box([R.x + sx * (R.w / 2 - 1), R.y - 1.2 - len / 2, R.z + sz * (R.d / 2 - 1)], [0.9, len, 0.9], DARK);
    }
  }

  // ── 4. 다리: 방 가장자리 사이에 판을 1.2m 간격으로, 높이는 고르게 (한 칸 < STEP)
  const inRoom = (R: Room, x: number, z: number, m = 0) => Math.abs(x - R.x) <= R.w / 2 + m && Math.abs(z - R.z) <= R.d / 2 + m;
  for (const [ai, bi] of L.edges) {
    const A = L.rooms[ai], B = L.rooms[bi];
    const D = Math.hypot(B.x - A.x, B.z - A.z), n = Math.ceil(D / 1.2);
    const nx = (B.z - A.z) / D, nz = -(B.x - A.x) / D;
    const pts: [number, number][] = [];
    for (let s = 1; s < n; s++) {
      const t = s / n, x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t;
      if (!inRoom(A, x, z, 1) && !inRoom(B, x, z, 1)) pts.push([x, z]);
    }
    const steps: V3[] = pts.map(([x, z], i) => [x, A.y + (B.y - A.y) * ((i + 1) / (pts.length + 1)), z]);
    steps.forEach(([x, y, z], i) => {
      box([x, y - 0.25, z], [BRIDGE_W, 0.5, BRIDGE_W], T.lacquer);
      L.blocks.push({ x, z, y0: y - 0.5, h: y, rh: 0, rx: BRIDGE_W / 2, rz: BRIDGE_W / 2 });
      if (i % 4 === 0) {
        const side = (i / 4) % 2 ? 1 : -1, off = BRIDGE_W / 2 + 0.3;
        box([x + nx * side * off, y + 1.2, z + nz * side * off], [0.2, 2.4, 0.2], DARK);
        lantern([x + nx * side * off, y + 2.7, z + nz * side * off]);
      }
    });
    // 다리 양 끝 도리이 (가끔)
    if (steps.length > 2) for (const st of [steps[0], steps[steps.length - 1]]) {
      if (r() < 0.45) prop('torii', st, Math.atan2(B.x - A.x, B.z - A.z), T.lacquer);
    }
    L.bridges.push({ a: ai, b: bi, steps });
  }

  // ── 5. 방 꾸미기
  const house = (x: number, z: number, y0: number, w: number, d: number, wh: number, rh: number) => {
    box([x, y0 + wh / 2, z], [w, wh, d], pickOf(r, T.walls));
    const rx = (w / 2) * 1.2, rz = (d / 2) * 1.2;
    L.roofs.push({ p: [x, y0 + wh, z], s: [rx * 2, rh, rz * 2], color: pickOf(r, T.roofs) });
    L.blocks.push({ x, z, y0, h: y0 + wh, rh, rx, rz });
    for (const sg of [1, -1]) {
      L.glows.push({ p: [x, y0 + wh * 0.5, z + sg * (d / 2 + 0.03)], s: [w * 0.78, wh * 0.5, 0.05] });
      L.glows.push({ p: [x + sg * (w / 2 + 0.03), y0 + wh * 0.5, z], s: [0.05, wh * 0.5, d * 0.78] });
    }
    lantern([x + (w / 2) * 0.7, y0 + wh - 0.2, z + (d / 2) * 1.15]);
  };
  const solid = (x: number, z: number, y0: number, w: number, h: number, d: number, color: string) => {
    box([x, y0 + h / 2, z], [w, h, d], color);
    L.blocks.push({ x, z, y0, h: y0 + h, rh: 0, rx: w / 2, rz: d / 2 });
  };
  const tree = (x: number, z: number, y: number) => L.trees.push({ p: [x, y, z], scale: between(r, 0.8, 1.3), color: pickOf(r, ['#f7b6cf', '#f4a3c0', '#fbc8da', '#e98fb0', '#c94a3a']) });
  const corners = (R: Room, f: number) => ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([qx, qz]) => [R.x + (qx * R.w) / f, R.z + (qz * R.d) / f] as const);
  const towers: { p: V3; room: number }[] = [];

  for (const R of L.rooms) {
    const y = R.y;
    switch (R.type) {
      case 'start':
        for (const [x, z] of corners(R, 2.6)) lantern([x, y + 1.2, z], 1.2);
        break;
      case 'courtyard':
        for (const [x, z] of corners(R, 4)) {
          if (r() < 0.15) continue;
          const w = between(r, 6, Math.min(9, R.w / 2 - 4)), d = between(r, 6, Math.min(9, R.d / 2 - 4)), wh = between(r, 4, 7), rh = between(r, 2, 3);
          house(x, z, y, w, d, wh, rh);
          if (r() < 0.3 + def.level * 0.05) house(x, z, y + wh + rh * 0.35, w * 0.75, d * 0.75, 3.2, 2);
          if (r() < 0.5) barrels(x + (x < R.x ? 1 : -1) * (w / 2 + 1), z, y);
        }
        break;
      case 'hall': {
        // 기둥 숲: 숨을 곳이 많다
        const nx = Math.floor(R.w / 6), nz = Math.floor(R.d / 6);
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          if ((i + j) % 2 || r() < 0.2) continue;
          const px = R.x - R.w / 2 + 3 + i * 6, pz = R.z - R.d / 2 + 3 + j * 6;
          solid(px, pz, y, 1, 7, 1, '#2a120a');
          // 기둥에 붙은 부적
          for (let f = 0; f < 4; f++) if (r() < 0.4) prop('ofuda', [px + Math.sin((f * Math.PI) / 2) * 0.51, y + between(r, 1.2, 2.6), pz + Math.cos((f * Math.PI) / 2) * 0.51], (f * Math.PI) / 2);
        }
        for (const [x, z] of corners(R, 2.4)) lantern([x, y + 4.5, z], 1.1);
        for (const [x, z] of corners(R, 3)) if (r() < 0.5) candles(x, z, y);
        break;
      }
      case 'garden':
        for (let k = 0; k < 7; k++) tree(R.x + between(r, -R.w / 2 + 2, R.w / 2 - 2), R.z + between(r, -R.d / 2 + 2, R.d / 2 - 2), y);
        for (const [x, z] of corners(R, 3)) solid(x, z, y, 0.8, 1.4, 0.8, '#4a4040'), lantern([x, y + 1.6, z], 0.7);
        if (r() < 0.6) house(R.x, R.z - R.d / 4, y, 7, 6, 4, 2.2);
        break;
      case 'tower': {
        const x = R.x, z = R.z;
        for (const [dx, dz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) box([x + dx, y + 5, z + dz], [0.35, 10, 0.35], DARK);
        box([x, y + 10.3, z], [4.4, 0.6, 4.4], '#3b1d10');
        L.blocks.push({ x, z, y0: y + 10, h: y + 10.6, rh: 0, rx: 2.2, rz: 2.2 });
        lantern([x, y + 12.6, z], 1.4);
        towers.push({ p: [x, y + 10.6, z], room: R.id });
        for (const [cx, cz] of corners(R, 3.2)) if (r() < 0.5) house(cx, cz, y, 6, 6, 4.5, 2.4);
        break;
      }
      case 'pit': {
        // 구멍 가장자리 등불 + 저 아래에서 올라오는 붉은 빛
        const hw = R.w * 0.2, hd = R.d * 0.2;
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lantern([R.x + sx * (hw + 0.6), y + 1.2, R.z + sz * (hd + 0.6)], 1);
        L.glows.push({ p: [R.x, y - 38, R.z], s: [hw * 1.6, 0.3, hd * 1.6] });
        break;
      }
      case 'shoji': {
        // 장지문 미로: 서 있는 장지문 벽 여러 장 (가장자리 가운데 = 다리 입구는 비운다)
        for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
          if ((i === 0 && j === 0) || r() < 0.15) continue;
          const along = r() < 0.5, len = between(r, 5, 7);
          const x = R.x + (i * R.w) / 4, z = R.z + (j * R.d) / 4;
          const w = along ? len : 0.3, d = along ? 0.3 : len;
          solid(x, z, y, w, 3.2, d, '#2a150a');
          L.glows.push({ p: [x, y + 1.7, z], s: [along ? len * 0.9 : 0.34, 2.2, along ? 0.34 : len * 0.9] });
          if (r() < 0.4) prop('ofuda', [x + (along ? between(r, -2, 2) : 0.19), y + between(r, 1.4, 2.4), z + (along ? 0.19 : between(r, -2, 2))], along ? 0 : Math.PI / 2);
        }
        for (const [x, z] of corners(R, 2.3)) lantern([x, y + 3, z], 1);
        break;
      }
      case 'terrace': {
        // 단차 방: 두 귀퉁이에 2.4m 높은 단 + 가운데 쪽 계단, 한쪽 단 위에 정자
        for (const [qx, qz] of [[-1, -1], [1, 1]] as const) {
          const tw = R.w * 0.36, td = R.d * 0.36;
          const cx = R.x + qx * (R.w / 2 - 1 - tw / 2), cz = R.z + qz * (R.d / 2 - 1 - td / 2);
          solid(cx, cz, y, tw, 2.4, td, '#3a2418');
          for (let k = 0; k < 5; k++) {
            // 계단: 가운데 쪽(x 방향)으로 5칸
            const sx = cx - qx * (tw / 2 + 0.45 + (4 - k) * 0.9);
            solid(sx, cz, y, 0.9, 0.48 * (k + 1), 3, '#4a3022');
          }
          lantern([cx, y + 3.6, cz + qz * (td / 2 - 0.6)], 1);
          if (qx === -1) house(cx, cz, y + 2.4, Math.min(6, tw - 2), Math.min(6, td - 2), 3, 2);
        }
        break;
      }
      case 'shrine':
      case 'exit': {
        // 도리이 + 뒤쪽 신사
        const gz = R.z + R.d / 2 - 2;
        for (const s of [-1, 1]) box([R.x + s * 3, y + 3, gz], [0.5, 6, 0.5], T.lacquer);
        box([R.x, y + 6.1, gz], [8.4, 0.5, 0.6], T.lacquer);
        box([R.x, y + 5.3, gz], [7, 0.3, 0.4], T.lacquer);
        if (R.type === 'shrine') {
          house(R.x, R.z - R.d / 4, y, 10, 7, 5, 3);
          candles(R.x - 4, R.z - R.d / 4 + 5, y);
          candles(R.x + 4, R.z - R.d / 4 + 5, y);
        } else for (const s of [-1, 1]) candles(R.x + s * 5, R.z, y);
        for (const [x, z] of corners(R, 2.6)) lantern([x, y + 1.2, z], 1.1);
        break;
      }
    }
  }

  // ── 6. 출구 (다음 층으로 내려가는 문)
  const X = L.rooms[exitId];
  L.exit = [X.x, X.y, X.z];
  lantern([X.x - 2.5, X.y + 3.5, X.z], 1.6);
  lantern([X.x + 2.5, X.y + 3.5, X.z], 1.6);
  const S = L.rooms[0];
  L.start = [S.x, S.y, S.z + S.d / 2 - 3];

  // ── 7. 적 배치
  // 캐릭터 성의 혈귀 + 모든 성 공통으로 섞이는 혈귀(창병·독·자폭, 깊은 층부터)
  const mix: Partial<Record<EnemyKind, number>> = { ...EXTRA_ENEMIES, ...ch.enemyMix };
  const kinds = (Object.keys(mix) as EnemyKind[]).filter((k) => ENEMIES[k].minFloor <= def.index);
  const weights = kinds.map((k) => mix[k] ?? 0);
  const pickKind = (): EnemyKind => {
    let t = re() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < kinds.length; i++) if ((t -= weights[i]) <= 0) return kinds[i];
    return 'grunt';
  };
  const patrol = (R: Room): V3[] => {
    const y = R.y;
    if (r() < 0.5) return [[R.x - R.w / 2 + 2.5, y, R.z + between(r, -1, 1)], [R.x + R.w / 2 - 2.5, y, R.z + between(r, -1, 1)]];
    return [[R.x + between(r, -1, 1), y, R.z - R.d / 2 + 2.5], [R.x + between(r, -1, 1), y, R.z + R.d / 2 - 2.5]];
  };
  /** 벽을 따라 왕복 (i번째는 다른 벽) */
  const wallPatrol = (R: Room, i: number): V3[] => {
    const ex = R.w / 2 - 2.5, ez = R.d / 2 - 2.5, y = R.y;
    const side = [[-1, 0], [1, 0], [0, -1], [0, 1]][(i + Math.floor(r() * 4)) % 4];
    return side[0] ? [[R.x + side[0] * ex, y, R.z - ez], [R.x + side[0] * ex, y, R.z + ez]] : [[R.x - ex, y, R.z + side[1] * ez], [R.x + ex, y, R.z + side[1] * ez]];
  };
  for (const R of L.rooms) {
    if (R.type === 'start') continue;
    const n = Math.min(6, 1 + Math.floor(def.level * 0.6) + Math.floor(r() * 2) + (R.w * R.d > 900 ? 1 : 0));
    if (R.type === 'exit') {
      // 출구 방: 많아야 셋, 가운데(출구)를 가로지르지 않고 벽을 따라 돈다 → 몰래 들어갈 틈이 생긴다
      for (let i = 0; i < Math.min(3, n); i++) L.enemies.push({ kind: pickKind(), points: wallPatrol(R, i), heading: r() * Math.PI * 2, room: R.id, spin: 0 });
      continue;
    }
    // 구멍·장지문·단차 방은 가운데에 막히거나 뚫린 곳이 있어 벽을 따라 돈다
    const edgeOnly = R.type === 'pit' || R.type === 'shoji' || R.type === 'terrace';
    for (let i = 0; i < n; i++) L.enemies.push({ kind: pickKind(), points: edgeOnly ? wallPatrol(R, i) : patrol(R), heading: r() * Math.PI * 2, room: R.id, spin: 0 });
  }
  for (const t of towers) L.enemies.push({ kind: 'lookout', points: [t.p], heading: r() * Math.PI * 2, room: t.room, spin: 0.45 });
  // 문지기: 출구 문 앞에 서 있지 않고 출구 방 가장자리를 크게 돈다 → 반대편에 있을 때 몰래 들어갈 틈이 있다
  if (def.index >= 2) {
    const ix = X.w / 2 - 4, iz = X.d / 2 - 4;
    L.enemies.push({ kind: 'gatekeeper', points: [[X.x - ix, X.y, X.z - iz], [X.x + ix, X.y, X.z - iz], [X.x + ix, X.y, X.z + iz], [X.x - ix, X.y, X.z + iz]], heading: 0, room: X.id, spin: 0 });
  }

  // ── 8. 회복약: 시작 방 말고 몇 곳 (깊을수록 조금 더)
  placePotions(L, L.rooms.filter((R) => R.type !== 'start'), Math.min(4, 2 + Math.floor(def.level / 2)), r);

  return L;
}

export function bfs(n: number, edges: [number, number][], from: number): number[] {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
  const d = Array(n).fill(Infinity);
  d[from] = 0;
  const q = [from];
  while (q.length) {
    const u = q.shift()!;
    for (const v of adj[u]) if (d[v] === Infinity) { d[v] = d[u] + 1; q.push(v); }
  }
  return d;
}

/** 다리 한 칸 높이차의 최댓값 (테스트용: STEP보다 작아야 걸어서 오른다) */
export function maxStepRise(L: FloorLevel) {
  let m = 0;
  for (const { a, b, steps } of L.bridges) {
    const ys = [L.rooms[a].y, ...steps.map((s) => s[1]), L.rooms[b].y];
    for (let i = 1; i < ys.length; i++) m = Math.max(m, Math.abs(ys[i] - ys[i - 1]));
  }
  return m;
}
export const STEP_LIMIT = PHYS.STEP;

export function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

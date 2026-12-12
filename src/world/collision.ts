import { PHYS } from '../config';

export type V3 = [number, number, number];

/**
 * 걸을 수 있는 덩어리 하나: 바닥 y0부터 벽 꼭대기 h까지 꽉 찬 상자,
 * 그 위에 높이 rh의 우진각 지붕(반폭 rx·rz). rh = 0이면 평평한 판.
 */
export interface Block {
  x: number;
  z: number;
  y0: number;
  h: number;
  rh: number;
  rx: number;
  rz: number;
}

/** (x, z)에서 이 덩어리의 윗면 높이. 덩어리 밖이면 -Infinity */
export function surfaceOf(b: Block, x: number, z: number): number {
  const dx = Math.abs(x - b.x);
  const dz = Math.abs(z - b.z);
  if (dx > b.rx || dz > b.rz) return -Infinity;
  return b.rh ? b.h + b.rh * (1 - Math.max(dx / b.rx, dz / b.rz)) : b.h;
}

const PROBES: [number, number][] = [[0, 0], [PHYS.RADIUS, 0], [-PHYS.RADIUS, 0], [0, PHYS.RADIUS], [0, -PHYS.RADIUS]];
const CELL = 16;
const EMPTY: Block[] = [];

/** 덩어리를 16m 격자에 나눠 담아, 한 점 근처의 덩어리만 살펴본다 (방이 많아도 빠르게) */
export class CollisionWorld {
  private grid = new Map<number, Block[]>();
  /** 너무 큰 덩어리(바깥 땅 등)는 격자에 넣지 않고 늘 본다 */
  private big: Block[] = [];

  constructor(readonly blocks: Block[]) {
    for (const b of blocks) {
      const x0 = Math.floor((b.x - b.rx) / CELL), x1 = Math.floor((b.x + b.rx) / CELL);
      const z0 = Math.floor((b.z - b.rz) / CELL), z1 = Math.floor((b.z + b.rz) / CELL);
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 64) { this.big.push(b); continue; }
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
        const k = key(i, j);
        const list = this.grid.get(k);
        if (list) list.push(b);
        else this.grid.set(k, [b]);
      }
    }
  }

  private near(x: number, z: number): Block[] {
    const cell = this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? EMPTY;
    return this.big.length ? cell.concat(this.big) : cell;
  }

  /** 발밑 바닥: y + STEP 이하에 있는 가장 높은 윗면. 없으면 -Infinity(허공) */
  groundAt(x: number, z: number, y: number): number {
    let g = -Infinity;
    for (const b of this.near(x, z)) {
      const s = surfaceOf(b, x, z);
      if (s <= y + PHYS.STEP && s > g) g = s;
    }
    return g;
  }

  insideSolid(x: number, y: number, z: number): boolean {
    for (const b of this.near(x, z)) if (y > b.y0 && y < surfaceOf(b, x, z)) return true;
    return false;
  }

  /** 발이 y에 있는 몸이 (x, z)로 들어가면 벽에 막히는가 */
  blockedAt(x: number, z: number, y: number): boolean {
    for (const [ox, oz] of PROBES) {
      for (const b of this.near(x + ox, z + oz)) {
        const s = surfaceOf(b, x + ox, z + oz);
        if (s > y + PHYS.STEP && b.y0 < y + PHYS.BODY) return true;
      }
    }
    return false;
  }

  lineOfSight(a: V3, b: V3, stepLen = 1.2): boolean {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const n = Math.ceil(d / stepLen);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (this.insideSolid(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)) return false;
    }
    return true;
  }
}

// 음수 칸도 겹치지 않게 두 정수를 하나로
const key = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);

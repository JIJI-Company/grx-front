// 시드 고정 난수: 모두가 같은 맵에서 뛰어야 랭킹이 공정하다
export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const between = (r: Rng, a: number, b: number) => a + r() * (b - a);
export const pickOf = <T>(r: Rng, arr: readonly T[]): T => arr[Math.floor(r() * arr.length)];

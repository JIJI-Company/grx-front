// pixelfx(MIT, github:patch-gg/pixelfx)는 JS만 있어 게임에서 쓰는 만큼만 타입을 적는다.
declare module 'pixelfx' {
  export interface Frame { w: number; h: number; ox: number; oy: number; color: Uint32Array; light: Uint32Array }
  export interface FxMeta { name: string; size: [number, number]; origin: [number, number]; duration: number; loop: boolean; options?: Record<string, unknown> }
  export interface FxModule { meta: FxMeta }
  export interface FxInstance {
    meta: FxMeta;
    readonly t: number;
    update(dt: number): void;
    draw(frame: Frame, layer?: 'back' | 'front'): void;
    stop(): void;
    done(): boolean;
  }
  export function createFrame(w: number, h: number, ox?: number, oy?: number): Frame;
  export function clearFrame(f: Frame): Frame;
  export function createFx(mod: FxModule, o?: Record<string, unknown>): FxInstance;
  export function composite(f: Frame, out: Uint8ClampedArray, bg?: number | null, lightK?: number): Uint8ClampedArray;
}
declare module 'pixelfx/fx/*' {
  import type { FxMeta } from 'pixelfx';
  export const meta: FxMeta;
}

// pixelfx(픽셀아트 이펙트 라이브러리, MIT)를 3D 공간에 띄운다.
// 이펙트 하나 = 작은 캔버스에 그린 픽셀 그림 → 카메라를 향하는 판(Sprite). 기준점(발밑·맞은 곳)이 3D 위치에 오게 놓는다.
// 첫 화면을 가볍게 하려고 pixelfx는 나중에(타이틀이 뜬 뒤) 따로 불러온다. 다 불러오기 전에 띄운 이펙트는 기다렸다가 띄운다.
import * as THREE from 'three';
import type { Frame, FxInstance, FxModule } from 'pixelfx';

/** 게임에서 쓰는 이펙트 이름 → 불러오기 */
const LOADERS = {
  explosion: () => import('pixelfx/fx/explosions/big-explosion'),
  hitSpark: () => import('pixelfx/fx/impacts/hit-spark'),
  critHit: () => import('pixelfx/fx/impacts/crit-hit'),
  parry: () => import('pixelfx/fx/impacts/parry'),
  groundSlam: () => import('pixelfx/fx/impacts/ground-slam'),
  poof: () => import('pixelfx/fx/spawn/poof'),
  darkExplosion: () => import('pixelfx/fx/shadow/dark-explosion'),
  portal: () => import('pixelfx/fx/arcane/portal'),
  manaBurst: () => import('pixelfx/fx/arcane/mana-burst'),
  holyPillar: () => import('pixelfx/fx/holy/holy-pillar'),
  rootSnare: () => import('pixelfx/fx/nature/root-snare'),
  waveCrash: () => import('pixelfx/fx/water/wave-crash'),
  splash: () => import('pixelfx/fx/water/splash'),
  swordSlash: () => import('pixelfx/fx/melee/sword-slash'),
  heavyCleave: () => import('pixelfx/fx/melee/heavy-cleave'),
  timeStop: () => import('pixelfx/fx/arcane/time-stop'),
  zapHit: () => import('pixelfx/fx/lightning/zap-hit'),
  potion: () => import('pixelfx/fx/pickups/potion'),
  collectBurst: () => import('pixelfx/fx/pickups/collect-burst'),
  toxicPuddle: () => import('pixelfx/fx/nature/toxic-puddle'),
} satisfies Record<string, () => Promise<FxModule>>;
export type PixelFxName = keyof typeof LOADERS;

type Core = typeof import('pixelfx');
let lib: { core: Core; mods: Record<PixelFxName, FxModule> } | null = null;
let loading: Promise<void> | null = null;
/** pixelfx 전체를 한 번만 불러온다 */
export function loadPixelFx() {
  loading ??= (async () => {
    const names = Object.keys(LOADERS) as PixelFxName[];
    const [core, ...mods] = await Promise.all([import('pixelfx'), ...names.map((n) => LOADERS[n]())]);
    lib = { core, mods: Object.fromEntries(names.map((n, i) => [n, mods[i]])) as unknown as Record<PixelFxName, FxModule> };
  })();
  return loading;
}

/** 띄운 이펙트 손잡이: 불러오기 전에 받아도 나중에 실제 그림과 이어진다 */
export interface FxHandle {
  stop(): void;
  move(p: THREE.Vector3): void;
}

export interface SpawnOpts {
  /** 픽셀 1칸 = 몇 m (클수록 크게 보인다) */
  scale?: number;
  /** 팔레트를 이 색 중심으로 다시 칠한다 */
  tint?: string;
  /** 재생 속도 배율 (원래 길이가 긴 이펙트를 빨리 돌린다) */
  speed?: number;
  /** 이 시간(초)이 지나면 서서히 끈다 */
  maxLife?: number;
  flip?: boolean;
  /** 이펙트 고유 옵션 */
  extra?: Record<string, unknown>;
}

interface Live { fx: FxInstance; frame: Frame; ctx: CanvasRenderingContext2D; img: ImageData; tex: THREE.CanvasTexture; sprite: THREE.Sprite; speed: number; maxLife: number; age: number; loop: boolean }

/** 최대 동시 개수 (픽셀 합성은 CPU에서 하므로 너무 많이 띄우지 않는다) */
const MAX_LIVE = 20;

class Handle implements FxHandle {
  live: Live | null = null;
  stopped = false;
  constructor(public pos: THREE.Vector3) {}
  stop() {
    this.stopped = true;
    this.live?.fx.stop();
  }
  move(p: THREE.Vector3) {
    this.pos.copy(p);
    this.live?.sprite.position.copy(p);
  }
}

interface Pending { name: PixelFxName; o: SpawnOpts; handle: Handle; at: number }

export class PixelFx {
  private live: Live[] = [];
  private pending: Pending[] = [];

  constructor(private scene: THREE.Scene) {
    void loadPixelFx().then(() => this.flush());
  }

  spawn(name: PixelFxName, at: THREE.Vector3Tuple | THREE.Vector3, o: SpawnOpts = {}): FxHandle | null {
    const handle = new Handle(Array.isArray(at) ? new THREE.Vector3(...at) : at.clone());
    if (!lib) {
      this.pending.push({ name, o, handle, at: performance.now() });
      return handle;
    }
    return this.create(name, handle, o) ? handle : null;
  }

  /** 불러오기가 끝나면: 계속 떠 있는 것(회복약·출구 문)과 방금 띄운 것만 늦게라도 띄운다 */
  private flush() {
    const now = performance.now();
    for (const P of this.pending) {
      if (P.handle.stopped || !lib) continue;
      if (!lib.mods[P.name].meta.loop && now - P.at > 400) continue;
      this.create(P.name, P.handle, P.o);
    }
    this.pending = [];
  }

  private create(name: PixelFxName, handle: Handle, o: SpawnOpts): boolean {
    if (!lib) return false;
    if (this.live.length >= MAX_LIVE) this.kill(this.live.findIndex((l) => !l.loop)); // 오래된 일회성부터 정리
    if (this.live.length >= MAX_LIVE) return false;
    const { createFrame, createFx } = lib.core;
    const mod = lib.mods[name];
    const [w, h] = mod.meta.size, [ox, oy] = mod.meta.origin;
    const frame = createFrame(w, h);
    const opts: Record<string, unknown> = { x: ox, y: oy, flip: !!o.flip, seed: Math.floor(Math.random() * 1e6), ...o.extra };
    const def = mod.meta.options?.palette;
    if (o.tint && Array.isArray(def)) opts.palette = ramp(o.tint, def.length);
    const fx = createFx(mod, opts);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter; // 픽셀이 또렷하게
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    const s = o.scale ?? 0.05;
    sprite.scale.set(w * s, h * s, 1);
    sprite.center.set(ox / w, 1 - oy / h); // 기준점이 3D 위치에 오게
    sprite.position.copy(handle.pos);
    sprite.renderOrder = 5;
    this.scene.add(sprite);
    const L: Live = { fx, frame, ctx, img, tex, sprite, speed: o.speed ?? 1, maxLife: o.maxLife ?? Infinity, age: 0, loop: mod.meta.loop };
    this.live.push(L);
    this.paint(L);
    handle.live = L;
    return true;
  }

  update(dt: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const L = this.live[i];
      L.age += dt;
      if (L.age > L.maxLife) L.fx.stop();
      L.fx.update(dt * L.speed);
      if (L.fx.done()) { this.kill(i); continue; }
      this.paint(L);
    }
  }

  private paint(L: Live) {
    const { clearFrame, composite } = lib!.core;
    clearFrame(L.frame);
    L.fx.draw(L.frame);
    composite(L.frame, L.img.data, null);
    L.ctx.putImageData(L.img, 0, 0);
    L.tex.needsUpdate = true;
  }

  private kill(i: number) {
    if (i < 0) return;
    const L = this.live[i];
    this.scene.remove(L.sprite);
    L.tex.dispose();
    L.sprite.material.dispose();
    this.live.splice(i, 1);
  }

  clear() {
    while (this.live.length) this.kill(this.live.length - 1);
    this.pending = [];
  }
}

/** 어두운색 → 기준색 → 흰색으로 이어지는 n단계 팔레트 */
export function ramp(color: string, n: number): string[] {
  const c = new THREE.Color(color), dark = new THREE.Color('#0a0408'), white = new THREE.Color('#ffffff');
  return Array.from({ length: n }, (_, i) => {
    const t = i / Math.max(1, n - 1);
    const k = t < 0.6 ? dark.clone().lerp(c, t / 0.6) : c.clone().lerp(white, (t - 0.6) / 0.4);
    return `#${k.getHexString()}`;
  });
}

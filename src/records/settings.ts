// 설정: 멀미 줄이기(흔들림·시야 효과·카메라 움직임), 마우스 감도, 소리. 브라우저에 저장한다.
import { readJson, safeStorage, writeJson, type KV } from '../util/storage';

export interface Settings {
  /** 화면 흔들림 0~1 */
  shake: number;
  /** 걸을 때 화면·검 출렁임 */
  headBob: boolean;
  /** 시야각(도) */
  fov: number;
  /** 빛 번짐(블룸) 0~1 */
  bloom: number;
  /** 경계 시 붉은 테두리·피격 번쩍임 */
  flashes: boolean;
  /** 스킬 쓸 때 화면 확대·당김 */
  skillCamera: boolean;
  /** 마우스·터치 감도 배율 0.05~3 */
  sensitivity: number;
  invertY: boolean;
  /** 0~1 */
  volume: number;
  /** 효과음(칼·스킬) 0~1 */
  sfx: number;
  /** 비파(연출) 0~1 */
  music: number;
}

export const DEFAULT_SETTINGS: Settings = {
  shake: 1, headBob: true, fov: 75, bloom: 0.75, flashes: true, skillCamera: true,
  sensitivity: 1, invertY: false, volume: 0.5, sfx: 0.8, music: 0.5,
};

/** 멀미가 심할 때 한 번에 바꾸는 값 */
export const COMFORT_PRESET: Partial<Settings> = { shake: 0, headBob: false, fov: 85, bloom: 0.4, flashes: false, skillCamera: false };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function sanitize(s: Partial<Settings>): Settings {
  const d = DEFAULT_SETTINGS;
  const num = (v: unknown, def: number, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : def);
  const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
  return {
    shake: num(s.shake, d.shake, 0, 1),
    headBob: bool(s.headBob, d.headBob),
    fov: num(s.fov, d.fov, 60, 100),
    bloom: num(s.bloom, d.bloom, 0, 1.2),
    flashes: bool(s.flashes, d.flashes),
    skillCamera: bool(s.skillCamera, d.skillCamera),
    sensitivity: num(s.sensitivity, d.sensitivity, 0.05, 3),
    invertY: bool(s.invertY, d.invertY),
    volume: num(s.volume, d.volume, 0, 1),
    sfx: num(s.sfx, d.sfx, 0, 1),
    music: num(s.music, d.music, 0, 1),
  };
}

export class SettingsStore {
  private s: Settings;
  private listeners = new Set<(s: Settings) => void>();
  constructor(private readonly key: string, private readonly kv: KV | null = safeStorage()) {
    this.s = sanitize(readJson<Partial<Settings>>(kv, key) ?? {});
  }
  get value(): Readonly<Settings> {
    return this.s;
  }
  update(patch: Partial<Settings>) {
    this.s = sanitize({ ...this.s, ...patch });
    writeJson(this.kv, this.key, this.s);
    this.listeners.forEach((f) => f(this.s));
  }
  reset() {
    this.update(DEFAULT_SETTINGS);
  }
  onChange(f: (s: Settings) => void) {
    this.listeners.add(f);
    f(this.s);
  }
}

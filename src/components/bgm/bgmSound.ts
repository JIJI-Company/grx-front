export interface BgmSound {
  /** 0~100 */
  volume: number;
  muted: boolean;
}

const KEY = 'bgm.sound';
export const DEFAULT_SOUND: BgmSound = { volume: 20, muted: false };

export function loadSound(): BgmSound {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<BgmSound> | null;
    const volume = saved?.volume;
    return {
      volume: typeof volume === 'number' && volume >= 0 && volume <= 100 ? volume : DEFAULT_SOUND.volume,
      muted: saved?.muted === true,
    };
  } catch {
    return DEFAULT_SOUND;
  }
}

export function saveSound(sound: BgmSound): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(sound));
  } catch {
    // 저장소를 못 쓰면 이번 방문 동안만 유지
  }
}

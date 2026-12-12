// 플레이어 검 연계: 캐릭터의 공격 모션(swift·standard·heavy)마다 연계 횟수·위력·범위·속도가 다르다.
import type { MotionStyle } from '../data/characters';

export type SwingShape = 'rightToLeft' | 'leftToRight' | 'overhead' | 'thrust' | 'rising';

export interface ComboMove {
  shape: SwingShape;
  dmg: number;
  /** 사거리(m) */
  reach: number;
  /** 정면 좌우 각도(도) */
  arc: number;
  /** 휘두르는 시간(초) */
  dur: number;
  /** 휘두르기 시작 후 몇 초에 맞는가 */
  hitAt: number;
  /** 맞은 적을 미는 거리 */
  push: number;
}

export const COMBOS: Record<MotionStyle, ComboMove[]> = {
  swift: [
    { shape: 'rightToLeft', dmg: 8, reach: 2.6, arc: 55, dur: 0.2, hitAt: 0.08, push: 0.3 },
    { shape: 'leftToRight', dmg: 8, reach: 2.6, arc: 55, dur: 0.2, hitAt: 0.08, push: 0.3 },
    { shape: 'rising', dmg: 9, reach: 2.6, arc: 50, dur: 0.22, hitAt: 0.09, push: 0.3 },
    { shape: 'thrust', dmg: 16, reach: 3.3, arc: 25, dur: 0.3, hitAt: 0.12, push: 1.4 },
  ],
  standard: [
    { shape: 'rightToLeft', dmg: 11, reach: 2.8, arc: 60, dur: 0.28, hitAt: 0.11, push: 0.4 },
    { shape: 'leftToRight', dmg: 11, reach: 2.8, arc: 60, dur: 0.28, hitAt: 0.11, push: 0.4 },
    { shape: 'overhead', dmg: 20, reach: 3.1, arc: 35, dur: 0.36, hitAt: 0.16, push: 1.6 },
  ],
  heavy: [
    { shape: 'rightToLeft', dmg: 18, reach: 3.1, arc: 75, dur: 0.4, hitAt: 0.17, push: 0.9 },
    { shape: 'overhead', dmg: 32, reach: 3.4, arc: 40, dur: 0.5, hitAt: 0.24, push: 2.4 },
  ],
};

/** 마지막 공격 뒤 이 시간 안에 다시 누르면 다음 동작으로 이어진다 */
export const COMBO_WINDOW = 0.55;

export class ComboState {
  index = -1;
  /** 지금 휘두르는 중이면 그 동작 */
  move: ComboMove | null = null;
  t = 0;
  hitDone = false;
  private sinceEnd = 99;
  private queued = false;

  constructor(private style: MotionStyle) {}

  setStyle(style: MotionStyle) {
    this.style = style;
    this.reset();
  }

  reset() {
    this.index = -1;
    this.move = null;
    this.t = 0;
    this.sinceEnd = 99;
    this.queued = false;
  }

  /** 공격 입력. 휘두르는 중이면 다음 동작을 예약한다. 반환: 지금 바로 시작한 동작 */
  press(): ComboMove | null {
    if (this.move) {
      this.queued = true;
      return null;
    }
    this.start();
    return this.move;
  }

  private start() {
    const moves = COMBOS[this.style];
    this.index = this.sinceEnd < COMBO_WINDOW ? (this.index + 1) % moves.length : 0;
    this.move = moves[this.index];
    this.t = 0;
    this.hitDone = false;
    this.queued = false;
  }

  /** 반환: 이번 프레임에 '맞는 순간'이 온 동작 (없으면 null) + 새로 시작한 동작 */
  update(dt: number): { hit: ComboMove | null; started: ComboMove | null } {
    let hit: ComboMove | null = null, started: ComboMove | null = null;
    if (!this.move) {
      this.sinceEnd += dt;
      return { hit, started };
    }
    this.t += dt;
    if (!this.hitDone && this.t >= this.move.hitAt) {
      this.hitDone = true;
      hit = this.move;
    }
    if (this.t >= this.move.dur) {
      this.move = null;
      this.sinceEnd = 0;
      if (this.queued) { this.start(); started = this.move; }
    }
    return { hit, started };
  }
}

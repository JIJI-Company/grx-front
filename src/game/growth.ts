// 플레이어 성장 (한 판 안에서): 技(스킬) 레벨 1~5.
// 층을 하나 내려가면 경험 1, 문지기를 쓰러뜨리면 경험 2. 레벨마다 스킬 피해·재사용·최대 체력이 좋아진다.

export const GROWTH = {
  /** 레벨 1~5가 되는 누적 경험 */
  thresholds: [0, 2, 4, 7, 10],
  xpPerFloor: 1,
  xpPerGatekeeper: 2,
  /** 레벨 하나당 */
  skillPower: 0.12,
  skillCooldown: 0.06,
  maxHp: 0.05,
} as const;

export const MAX_LEVEL = GROWTH.thresholds.length;

export function levelOf(xp: number): number {
  let lv = 0;
  for (const t of GROWTH.thresholds) if (xp >= t) lv++;
  return lv;
}

/** 레벨에 따른 배율 */
export function growthBonus(level: number) {
  const n = Math.max(0, Math.min(MAX_LEVEL, level) - 1);
  return {
    skillPower: 1 + GROWTH.skillPower * n,
    skillCooldown: 1 - GROWTH.skillCooldown * n,
    maxHp: 1 + GROWTH.maxHp * n,
  };
}

/** 다음 레벨까지 남은 경험 (최고 레벨이면 null) */
export function xpToNext(xp: number): number | null {
  const lv = levelOf(xp);
  return lv >= MAX_LEVEL ? null : GROWTH.thresholds[lv] - xp;
}

export class Growth {
  xp = 0;
  get level() {
    return levelOf(this.xp);
  }
  get bonus() {
    return growthBonus(this.level);
  }
  reset() {
    this.xp = 0;
  }
  /** 경험을 더한다. 반환: 레벨이 올랐으면 새 레벨 */
  gain(n: number): number | null {
    const before = this.level;
    this.xp += n;
    return this.level > before ? this.level : null;
  }
}

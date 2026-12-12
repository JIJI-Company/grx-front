// 조정 가능한 수치는 전부 여기 (캐릭터·적 개별 수치는 data/characters.ts, game/enemies.ts).

export const PHYS = {
  STEP: 0.7, // 이만큼 높은 턱은 그냥 걸어 오른다
  BODY: 1.7,
  RADIUS: 0.35,
  GRAVITY: 26,
  JUMP: 9.5,
  CLIMB: 6, // 벽 타기 상승 속도
  WALK: 7,
  SPRINT: 12,
  CROUCH: 3.5,
  EYE: 1.65,
  EYE_CROUCH: 1.0,
} as const;

/** 저장 키. 저장 형식을 바꾸면 버전을 올린다 */
export const RANKING_KEY = 'muhan-ninja.daily.v2';
export const PROGRESS_KEY = 'muhan-ninja.progress.v1';
export const SETTINGS_KEY = 'muhan-ninja.settings.v1';
export const NAME_KEY = 'muhan-ninja.name';

export const PLAYER_HP = 100;
export const START_AMMO = 30;
export const FALL_DAMAGE = 20;
/** 층을 내려갈 때 회복하는 체력 비율 */
export const FLOOR_HEAL = 0.35;
/** 기록 = 걸린 시간 + 발각 1회당 벌점 */
export const ALERT_PENALTY_MS = 15_000;

/** 감지(잠입) 공통 수치 */
export const GUARD = {
  searchAt: 0.3, // 의심 게이지가 이 값을 넘으면 SEARCHING
  crouchRange: 0.6,
  sprintDetect: 1.4,
} as const;

/** 검 암살·베기 판정 */
export const ASSASSINATE = {
  range: 2.4, // m (수평)
  height: 1.2, // 높이 차
  facing: 40, // 정면에서 좌우 각도(도)
} as const;

/** 발소리: 달리면 이 반경 안의 혈귀가 듣고 돌아본다. 걷기·웅크리기는 조용하다 */
export const NOISE = { sprint: 8, rate: 0.7, max: 0.95 } as const;

/** 경계한 혈귀가 소리치면 이 반경 안 동료가 의심 상태로 돌아본다 */
export const SHOUT = { radius: 14, height: 5, susp: 0.65 } as const;

/** 회피(Shift 짧게 누르기): 거리·무적 시간·재사용 */
export const DASH = { distance: 6, time: 0.18, iframes: 0.3, cooldown: 0.9 } as const;

/** 혈귀를 쓰러뜨리면 회복약이 떨어질 확률 (문지기는 언제나 큰 회복약) */
export const POTION_DROP: Record<'grunt' | 'archer' | 'brute' | 'lookout' | 'shade' | 'spear' | 'poison' | 'bomber', number> = {
  grunt: 0.2,
  archer: 0.2,
  brute: 0.35,
  lookout: 0.2,
  shade: 0.2,
  spear: 0.25,
  poison: 0.2,
  bomber: 0, // 스스로 터지면 아무것도 남기지 않는다 (먼저 베면 확률 없음)
};

// 1인칭/3인칭 선택. 서버와 무관한 내 화면 설정이라 localStorage에만 둔다.
export type CameraView = 'first' | 'third';

const KEY = 'castle.view';
/** 1인칭 눈높이(m). 꾸로 키 ≈ 1.5m에 맞춘다 (1.4 → 1.5) */
export const EYE_HEIGHT = 1.5;

export function loadView(): CameraView {
  try {
    return localStorage.getItem(KEY) === 'first' ? 'first' : 'third';
  } catch {
    return 'third';
  }
}

export function saveView(view: CameraView): void {
  try {
    localStorage.setItem(KEY, view);
  } catch {
    // 저장소를 못 쓰면(사생활 보호 모드 등) 이번 입장 동안만 유지
  }
}

// 시점 회전 감도 배율. 마우스·모바일 드래그 감도에 곱한다 (기본 감도 자체는 input.ts에서 예전보다 30% 낮췄다)
const LOOK_SPEED_KEY = 'castle.lookSpeed';
export const LOOK_SPEED = { min: 0.3, max: 2, step: 0.1, default: 1 } as const;

export function loadLookSpeed(): number {
  try {
    const v = Number(localStorage.getItem(LOOK_SPEED_KEY));
    return v >= LOOK_SPEED.min && v <= LOOK_SPEED.max ? v : LOOK_SPEED.default;
  } catch {
    return LOOK_SPEED.default;
  }
}

export function saveLookSpeed(speed: number): void {
  try {
    localStorage.setItem(LOOK_SPEED_KEY, String(speed));
  } catch {
    // 저장소를 못 쓰면 이번 입장 동안만 유지
  }
}

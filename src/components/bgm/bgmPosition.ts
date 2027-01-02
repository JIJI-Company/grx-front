/** 화면 오른쪽·아래에서 떨어진 거리(px). 화면 밖으로 나가지 않게 막는 것은 CSS(.bgm-player)가 한다 */
export interface BgmPosition {
  right: number;
  bottom: number;
}

const KEY = 'bgm.position';
const OPENED_KEY = 'bgm.opened';

/** 옮긴 적이 없으면 null (기본 위치: 오른쪽 아래) */
export function loadPosition(): BgmPosition | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<BgmPosition> | null;
    const { right, bottom } = saved ?? {};
    return typeof right === 'number' && typeof bottom === 'number' ? { right, bottom } : null;
  } catch {
    return null;
  }
}

export function savePosition(position: BgmPosition): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(position));
  } catch {
    // 저장소를 못 쓰면 이번 방문 동안만 유지
  }
}

/** 펼쳐 본 적이 있으면 CD가 무엇인지 아는 것으로 보고 안내 말풍선을 띄우지 않는다 */
export function loadOpened(): boolean {
  try {
    return localStorage.getItem(OPENED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveOpened(): void {
  try {
    localStorage.setItem(OPENED_KEY, '1');
  } catch {
    // 저장소를 못 쓰면 이번 방문 동안만 유지
  }
}

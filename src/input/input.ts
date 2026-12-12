// 키보드·마우스와 터치를 같은 입력 상태로 모은다. 게임은 이 상태만 읽는다.
import type { MoveInput } from '../game/player';

type Once = 'slash' | 'throw' | 'skill' | 'dash';

export class InputState implements MoveInput {
  forward = 0;
  strafe = 0;
  sprint = false;
  crouch = false;
  jump = false;
  /** 프레임 사이에 쌓인 시점 이동량(픽셀). 읽으면 0으로 */
  private lookX = 0;
  private lookY = 0;
  private queued = new Set<Once>();

  addLook(dx: number, dy: number) {
    this.lookX += dx;
    this.lookY += dy;
  }
  takeLook() {
    const r = [this.lookX, this.lookY] as const;
    this.lookX = this.lookY = 0;
    return r;
  }
  /** 한 번 누르는 행동: 검(클릭·F·斬) / 표창(우클릭·Q·✦) / 스킬(E·技) / 회피(Shift 짧게·避) */
  queue(a: Once) {
    this.queued.add(a);
  }
  take(a: Once) {
    return this.queued.delete(a);
  }
  reset() {
    this.forward = this.strafe = 0;
    this.sprint = this.crouch = this.jump = false;
    this.takeLook();
    this.queued.clear();
  }
}

export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

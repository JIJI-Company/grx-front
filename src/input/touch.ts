// 모바일: 왼쪽 아래 가상 조이스틱(이동), 화면 나머지 드래그(시점), 오른쪽 버튼(점프·웅크리기·표창)
import type { InputState } from './input';

const STICK_R = 56; // 조이스틱이 움직일 수 있는 반지름(px)
const SPRINT_AT = 0.92; // 끝까지 밀면 달리기

/** 손가락이 버튼 밖으로 나가도 이벤트를 계속 받는다. 이미 끝난 포인터면 조용히 넘긴다 */
const capture = (el: HTMLElement, id: number) => {
  try {
    el.setPointerCapture(id);
  } catch {
    /* 무시 */
  }
};

export function bindTouch(input: InputState, root: HTMLElement, isActive: () => boolean) {
  const base = root.querySelector<HTMLElement>('#stick')!;
  const knob = root.querySelector<HTMLElement>('#knob')!;
  let stickId: number | null = null;
  let ox = 0, oy = 0;
  const looks = new Map<number, { x: number; y: number }>();

  const setStick = (dx: number, dy: number) => {
    const d = Math.hypot(dx, dy);
    const k = d > STICK_R ? STICK_R / d : 1;
    const x = dx * k, y = dy * k;
    knob.style.transform = `translate(${x}px, ${y}px)`;
    input.strafe = x / STICK_R;
    input.forward = -y / STICK_R;
    input.sprint = Math.min(d, STICK_R) / STICK_R > SPRINT_AT;
  };

  root.addEventListener('pointerdown', (e) => {
    if (!isActive() || (e.target as HTMLElement).closest('button')) return;
    capture(root, e.pointerId);
    // 화면 왼쪽 40% 아래쪽 절반 = 조이스틱 자리 (누른 곳에 조이스틱이 생긴다)
    if (stickId === null && e.clientX < innerWidth * 0.4 && e.clientY > innerHeight * 0.35) {
      stickId = e.pointerId;
      ox = e.clientX;
      oy = e.clientY;
      base.style.left = `${ox}px`;
      base.style.top = `${oy}px`;
      base.classList.add('on');
      setStick(0, 0);
    } else {
      looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
  });
  root.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) setStick(e.clientX - ox, e.clientY - oy);
    const l = looks.get(e.pointerId);
    if (l) {
      input.addLook((e.clientX - l.x) * 2.2, (e.clientY - l.y) * 2.2);
      l.x = e.clientX;
      l.y = e.clientY;
    }
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId === stickId) {
      stickId = null;
      base.classList.remove('on');
      knob.style.transform = '';
      input.forward = input.strafe = 0;
      input.sprint = false;
    }
    looks.delete(e.pointerId);
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);

  const hold = (id: string, set: (v: boolean) => void) => {
    const b = root.querySelector<HTMLElement>(id)!;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); capture(b, e.pointerId); set(true); b.classList.add('on'); });
    const off = () => { set(false); b.classList.remove('on'); };
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
  };
  hold('#btnJump', (v) => (input.jump = v));
  const crouchBtn = root.querySelector<HTMLElement>('#btnCrouch')!;
  crouchBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    input.crouch = !input.crouch; // 웅크리기는 켜고 끄는 방식
    crouchBtn.classList.toggle('on', input.crouch);
  });
  // 한 번 누르는 버튼: 斬 검 / ✦ 표창 / 技 스킬 / 避 회피 (技·避 버튼은 index.html에 추가 예정)
  const tap = (id: string, a: 'slash' | 'throw' | 'skill' | 'dash') =>
    root.querySelector<HTMLElement>(id)?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      input.queue(a);
    });
  tap('#btnSlash', 'slash');
  tap('#btnThrow', 'throw');
  tap('#btnSkill', 'skill');
  tap('#btnDash', 'dash');

  return {
    reset() {
      stickId = null;
      looks.clear();
      base.classList.remove('on');
      crouchBtn.classList.remove('on');
      knob.style.transform = '';
    },
  };
}

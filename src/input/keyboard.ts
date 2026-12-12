// 데스크톱: WASD + 마우스(포인터 잠금)
import type { InputState } from './input';

/** Shift를 이보다 짧게 눌렀다 떼면 회피, 길게 누르면 달리기 */
const DASH_TAP_MS = 200;

export function bindKeyboardMouse(input: InputState, canvas: HTMLElement, isActive: () => boolean, onKey: (code: string) => void) {
  const keys = new Set<string>();
  let shiftAt = 0;
  const apply = () => {
    input.forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    input.strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    input.crouch = keys.has('KeyC') || keys.has('ControlLeft');
    input.jump = keys.has('Space');
  };
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
    keys.add(e.code);
    apply();
    if (e.repeat) return;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shiftAt = performance.now();
    if (isActive()) {
      if (e.code === 'KeyF') input.queue('slash');
      if (e.code === 'KeyQ') input.queue('throw');
      if (e.code === 'KeyE') input.queue('skill');
    }
    onKey(e.code);
  });
  addEventListener('keyup', (e) => {
    keys.delete(e.code);
    apply();
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && performance.now() - shiftAt < DASH_TAP_MS && isActive()) input.queue('dash');
  });
  addEventListener('blur', () => {
    keys.clear();
    apply();
  });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas && isActive()) input.addLook(e.movementX, e.movementY);
  });
  // 왼쪽 클릭 = 검, 오른쪽 클릭 = 표창
  addEventListener('mousedown', (e) => {
    if (document.pointerLockElement !== canvas || !isActive()) return;
    if (e.button === 0) input.queue('slash');
    else if (e.button === 2) input.queue('throw');
  });
  addEventListener('contextmenu', (e) => {
    if (document.pointerLockElement === canvas) e.preventDefault();
  });
}

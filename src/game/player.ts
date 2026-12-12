// 플레이어 물리: 입력 → 위치. 화면(three)과 무관한 순수 로직.
import { PHYS } from '../config';
import type { CollisionWorld } from '../world/collision';

export interface MoveInput {
  /** 앞(+1)/뒤(-1) */
  forward: number;
  /** 오른쪽(+1)/왼쪽(-1) */
  strafe: number;
  sprint: boolean;
  crouch: boolean;
  jump: boolean;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vy: number;
  onGround: boolean;
  crouch: boolean;
  sprint: boolean;
  /** 카메라 좌우 회전(라디안). 0이면 -z를 본다 */
  yaw: number;
  pitch: number;
}

export const eyeHeight = (p: PlayerState) => (p.crouch ? PHYS.EYE_CROUCH : PHYS.EYE);

/** speedMul: 캐릭터 이동 속도 배율 */
export function stepPlayer(p: PlayerState, inp: MoveInput, world: CollisionWorld, dt: number, speedMul = 1) {
  p.crouch = inp.crouch;
  const moving = Math.abs(inp.forward) + Math.abs(inp.strafe) > 0.05;
  p.sprint = inp.sprint && moving && !inp.crouch;
  const speed = (p.crouch ? PHYS.CROUCH : p.sprint ? PHYS.SPRINT : PHYS.WALK) * speedMul;

  // yaw 기준 앞·오른쪽
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  let mx = fx * inp.forward + rx * inp.strafe;
  let mz = fz * inp.forward + rz * inp.strafe;
  const len = Math.hypot(mx, mz);

  let climbing = false;
  if (len > 0.05) {
    const k = (Math.min(len, 1) * speed * dt) / len;
    mx *= k;
    mz *= k;
    const bx = world.blockedAt(p.x + mx, p.z, p.y);
    const bz = world.blockedAt(p.x, p.z + mz, p.y);
    if (!bx) p.x += mx;
    if (!bz) p.z += mz;
    // 벽을 향해 앞으로 밀고 있으면 벽을 탄다
    if ((bx || bz) && inp.forward > 0.5) climbing = true;
  }

  if (climbing) {
    p.vy = PHYS.CLIMB;
    p.onGround = false;
  } else if (inp.jump && p.onGround) {
    p.vy = PHYS.JUMP;
    p.onGround = false;
  }
  p.vy -= PHYS.GRAVITY * dt;
  p.y += p.vy * dt;

  const floor = world.groundAt(p.x, p.z, p.y);
  // 내리막 경사에서 붕 뜨지 않게, 땅에 있었다면 0.6m 안쪽 바닥에 붙인다
  if (p.y <= floor || (p.onGround && p.y - floor < 0.6 && p.vy <= 0)) {
    p.y = floor;
    p.vy = 0;
    p.onGround = true;
  } else {
    p.onGround = false;
  }
  return { climbing };
}

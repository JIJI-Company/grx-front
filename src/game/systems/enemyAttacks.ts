// 혈귀 공격 처리: 근접은 앞쪽 부채꼴, 내려치기는 원, 원거리는 화살을 쏜다. 회피 중 무적은 damagePlayer가 따진다.
import * as THREE from 'three';
import type { V3 } from '../../world/collision';
import type { EnemyAction } from '../enemies';
import type { Fx } from '../fx';
import type { PixelFx } from '../pixelFx';

export interface AttackEnv {
  player: { x: number; y: number; z: number };
  damagePlayer(dmg: number): void;
  fireBolt(from: THREE.Vector3, to: THREE.Vector3, dmg: number): void;
  lob(from: V3, to: V3, radius: number, dps: number, duration: number): void;
  fx: Fx;
  pixel: PixelFx;
  shake(a: number): void;
}

export function resolveEnemyAction(a: EnemyAction, env: AttackEnv) {
  const p = env.player;
  if (a.type === 'melee') {
    const dx = p.x - a.from[0], dz = p.z - a.from[2], d = Math.hypot(dx, dz);
    const facing = d < 0.8 || (dx * Math.sin(a.heading) + dz * Math.cos(a.heading)) / d > Math.cos((70 * Math.PI) / 180);
    if (d < a.reach && facing && Math.abs(p.y - a.from[1]) < 2) env.damagePlayer(a.dmg);
  } else if (a.type === 'slam') {
    const at = new THREE.Vector3(...a.at);
    env.fx.ring(at, '#ff4a1a', 0.5, a.radius, 0.4, 0.5);
    env.pixel.spawn('groundSlam', at, { scale: a.radius / 104, speed: 1.8, maxLife: 1.6 });
    env.fx.burst(at.clone().setY(at.y + 0.3), '#5a2a1a', 40, { speed: 6, up: 3, life: 0.6 });
    env.shake(0.4);
    if (Math.hypot(p.x - a.at[0], p.z - a.at[2]) < a.radius && Math.abs(p.y - a.at[1]) < 2) env.damagePlayer(a.dmg);
  } else if (a.type === 'explode') {
    // 자폭: 큰 폭발, 범위 안이면 피해
    const at = new THREE.Vector3(...a.at);
    env.pixel.spawn('explosion', at, { scale: a.radius / 120, speed: 2, maxLife: 1.6, tint: '#ff7a2a' });
    env.fx.ring(at, '#ff7a2a', 0.5, a.radius, 0.4, 0.5);
    env.fx.burst(at.clone().setY(at.y + 1), '#ff8a3a', 120, { speed: 10, up: 4, life: 0.8, spread: 0.6 });
    env.fx.flash(at.clone().setY(at.y + 1.5), '#ff7a2a', 120, 20, 0.4);
    env.shake(0.7);
    if (Math.hypot(p.x - a.at[0], p.z - a.at[2]) < a.radius && Math.abs(p.y - a.at[1]) < 2.5) env.damagePlayer(a.dmg);
  } else if (a.type === 'lob') {
    env.lob(a.from, a.to, a.radius, a.dps, a.duration);
  } else {
    env.fireBolt(new THREE.Vector3(...a.from), new THREE.Vector3(...a.to), a.dmg);
  }
}

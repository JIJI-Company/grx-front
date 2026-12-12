// 스킬 시뮬레이션: 실제 스킬 코드(castSkill)를 화면 없이 돌려 피해를 잰다. 밸런스 테스트와 수치 확인에 쓴다.
// 조건: 평평한 바닥, 앞쪽에 경계 중인 혈귀 5마리(5m에 셋, 9m에 둘), 체력은 넉넉해서 죽지 않는다.
import * as THREE from 'three';
import type { CharacterDef } from '../src/data/characters';
import { createEnemy, damageEnemy, vulnerability, type EnemyState } from '../src/game/enemies';
import type { Fx } from '../src/game/fx';
import type { PlayerState } from '../src/game/player';
import { castSkill, type SkillCtx } from '../src/game/skills';
import { CollisionWorld } from '../src/world/collision';

export interface SimResult {
  /** 한 번 쓸 때 준 피해 합 */
  damage: number;
  /** 맞은 혈귀 수 */
  targets: number;
  /** 묶기·느리게 하기 같은 제어를 받은 혈귀 수 */
  controlled: number;
  /** 재사용 1초당 피해 */
  perSecond: number;
}

const noop = () => {};
const fxStub = new Proxy({}, { get: () => noop }) as unknown as Fx;

export function simulateSkill(ch: CharacterDef): SimResult {
  const world = new CollisionWorld([{ x: 0, z: 0, y0: -1, h: 0, rh: 0, rx: 100, rz: 100 }]);
  // 플레이어는 원점에서 -z를 본다. 혈귀는 그 앞
  const spots: [number, number][] = [[-2.5, -5], [0, -5], [2.5, -5], [-1.5, -9], [1.5, -9]];
  const enemies: EnemyState[] = spots.map(([x, z]) => {
    const e = createEnemy({ kind: 'grunt', points: [[x, 0, z]], heading: 0, spin: 0 }, 0);
    e.hp = e.maxHp = 10_000;
    e.mode = 'alert';
    e.susp = 1.2;
    return e;
  });
  const player: PlayerState = { x: 0, y: 0, z: 0, vy: 0, onGround: true, crouch: false, sprint: false, yaw: 0, pitch: 0 };
  const hitSet = new Set<EnemyState>();
  let damage = 0;
  const controlledSet = new Set<EnemyState>();
  const effects: ((dt: number) => boolean)[] = [];
  const stars: { p: THREE.Vector3; v: THREE.Vector3; dmg: number; done: boolean }[] = [];
  const ctx: SkillCtx = {
    player,
    eye: new THREE.Vector3(0, 1.65, 0),
    forward: new THREE.Vector3(0, -0.06, -1).normalize(),
    color: new THREE.Color(ch.color),
    power: ch.stats.power,
    enemies,
    world,
    fx: fxStub,
    hit: (e, dmg, o) => {
      if (e.mode === 'down') return;
      hitSet.add(e);
      const d = dmg * vulnerability(e); // 게임(Game.hitEnemy)과 같은 규칙
      damage += d;
      damageEnemy(e, d, o?.push ? { ...o.push, world } : undefined);
    },
    addEffect: (f) => effects.push(f),
    shake: noop,
    kick: noop,
    throwStar: (dir, dmg) => stars.push({ p: new THREE.Vector3(0, 1.65, 0), v: dir.clone().normalize().multiplyScalar(45), dmg, done: false }),
    sound: noop,
    pixel: noop,
    screen: noop,
  };
  if (!castSkill(ch.skill.kind, ctx)) return { damage: 0, targets: 0, controlled: 0, perSecond: 0 };
  // 4초 동안 이어지는 효과·표창을 돌린다 (혈귀는 제자리)
  const dt = 1 / 60;
  for (let t = 0; t < 4; t += dt) {
    for (let i = effects.length - 1; i >= 0; i--) if (!effects[i](dt)) effects.splice(i, 1);
    for (const s of stars) {
      if (s.done) continue;
      const seg = new THREE.Line3(s.p.clone(), s.p.clone().addScaledVector(s.v, dt));
      s.p.copy(seg.end);
      for (const e of enemies) {
        const c = new THREE.Vector3(e.x, e.y + 1.1, e.z);
        if (seg.closestPointToPoint(c, true, new THREE.Vector3()).distanceTo(c) < 0.9) { ctx.hit(e, s.dmg); s.done = true; break; }
      }
      if (s.p.length() > 40) s.done = true;
    }
    for (const e of enemies) {
      if (e.slow > 0 || e.frozen > 0) controlledSet.add(e);
      e.frozen = Math.max(0, e.frozen - dt);
      e.slow = Math.max(0, e.slow - dt);
    }
  }
  const controlled = controlledSet.size;
  return { damage: Math.round(damage), targets: hitSet.size, controlled, perSecond: +(damage / ch.skill.cooldown).toFixed(1) };
}

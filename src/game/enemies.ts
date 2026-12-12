// 혈귀: 잠입(순찰 → 의심 → 경계)과 전투(체력·예비 동작·공격)를 함께 가진다. 화면과 무관한 순수 로직.
// 공격은 직접 피해를 주지 않고 '공격 행동'을 돌려준다 → Game이 플레이어 회피·무적과 맞춰 처리한다.
import { ASSASSINATE, GUARD, NOISE, SHOUT } from '../config';
import { enemyScale } from '../data/floors';
import type { CollisionWorld, V3 } from '../world/collision';

export type EnemyKind = 'grunt' | 'archer' | 'brute' | 'lookout' | 'shade' | 'gatekeeper' | 'spear' | 'poison' | 'bomber';
export type EnemyMode = 'patrol' | 'search' | 'alert' | 'down';
export type EnemyEvent = 'search' | 'alert' | 'lost' | 'blink' | null;

export interface EnemyDef {
  name: string;
  hp: number;
  dmg: number;
  speed: number;
  chase: number;
  vision: number;
  fov: number;
  /** 근접 공격 거리 (원거리는 시야 안이면 쏜다) */
  reach: number;
  /** 공격 전 예비 동작 시간 — 이때 피하거나 끊는다 */
  windup: number;
  recover: number;
  /** melee 근접 / ranged 화살 / slam 내려치기 / lob 독 웅덩이 던지기 / explode 달려와 자폭 */
  attack: 'melee' | 'ranged' | 'slam' | 'lob' | 'explode';
  /** lob: 떨어진 자리에 남는 독 웅덩이 */
  puddle?: { radius: number; dps: number; duration: number };
  /** 내려칠 때 범위 반경 */
  slamRadius?: number;
  /** 한 번에 최대 체력의 이 비율 이상 맞으면 움찔해서 공격이 끊긴다 */
  flinchAt: number;
  scale: number;
  /** 이 층부터 나온다 */
  minFloor: number;
  body: string;
  /** 경계 중 멀면 플레이어 등 뒤로 순간이동 */
  blink?: boolean;
  /** 제자리에서 움직이지 않는다 */
  fixed?: boolean;
  /** 암살해도 한 번에 안 죽는다 (최대 체력의 이 비율만 깎인다) */
  assassinResist?: number;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  grunt: { name: '졸개 혈귀', hp: 34, dmg: 12, speed: 2.3, chase: 5, vision: 15, fov: 40, reach: 2.1, windup: 0.5, recover: 1.1, attack: 'melee', flinchAt: 0.2, scale: 1, minFloor: 0, body: '#1a0d0f' },
  archer: { name: '궁수 혈귀', hp: 24, dmg: 9, speed: 2.1, chase: 4.2, vision: 22, fov: 35, reach: 0, windup: 0.75, recover: 1.9, attack: 'ranged', flinchAt: 0.15, scale: 0.95, minFloor: 0, body: '#20140c' },
  brute: { name: '거구 혈귀', hp: 80, dmg: 24, speed: 1.6, chase: 3.4, vision: 13, fov: 45, reach: 3.2, windup: 0.95, recover: 2.0, attack: 'slam', slamRadius: 3.6, flinchAt: 0.35, scale: 1.55, minFloor: 1, body: '#2a0c0c' },
  lookout: { name: '망루 감시자', hp: 40, dmg: 8, speed: 0, chase: 0, vision: 24, fov: 28, reach: 0, windup: 0.8, recover: 2.2, attack: 'ranged', flinchAt: 0.2, scale: 1.25, minFloor: 0, body: '#14100c', fixed: true },
  shade: { name: '그림자 혈귀', hp: 42, dmg: 14, speed: 3, chase: 6.5, vision: 16, fov: 50, reach: 2.2, windup: 0.38, recover: 0.9, attack: 'melee', flinchAt: 0.2, scale: 1.05, minFloor: 3, body: '#0a0610', blink: true },
  spear: { name: '창병 혈귀', hp: 46, dmg: 18, speed: 2.2, chase: 4.6, vision: 16, fov: 40, reach: 3.8, windup: 0.7, recover: 1.3, attack: 'melee', flinchAt: 0.2, scale: 1.1, minFloor: 2, body: '#2a1a10' },
  poison: { name: '독 혈귀', hp: 30, dmg: 10, speed: 2, chase: 4, vision: 18, fov: 40, reach: 0, windup: 0.8, recover: 2.6, attack: 'lob', puddle: { radius: 2.6, dps: 9, duration: 4 }, flinchAt: 0.15, scale: 1, minFloor: 3, body: '#18240e' },
  bomber: { name: '자폭 혈귀', hp: 20, dmg: 34, speed: 2.4, chase: 7, vision: 15, fov: 50, reach: 2.2, windup: 0.8, recover: 0, attack: 'explode', slamRadius: 3.4, flinchAt: 0.5, scale: 0.9, minFloor: 4, body: '#3a1404' },
  gatekeeper: { name: '문지기', hp: 260, dmg: 28, speed: 1.8, chase: 3.8, vision: 16, fov: 40, reach: 3.4, windup: 0.9, recover: 1.4, attack: 'slam', slamRadius: 4.2, flinchAt: 0.5, scale: 1.9, minFloor: 2, body: '#3a0606', assassinResist: 0.45 },
};

export interface EnemyState {
  def: EnemyDef;
  kind: EnemyKind;
  points: V3[];
  spin: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  susp: number;
  mode: EnemyMode;
  wp: number;
  lostT: number;
  hp: number;
  maxHp: number;
  dmg: number;
  /** 공격 단계: 예비 동작 중이면 windup > 0 */
  windup: number;
  cooldown: number;
  flinch: number;
  frozen: number;
  slow: number;
  blinkCd: number;
  /** 맞은 직후 번쩍임 */
  hitFlash: number;
  /** 재가 되어 사라졌다 */
  gone: boolean;
}

export interface Target {
  x: number;
  y: number;
  z: number;
  eye: number;
  crouch: boolean;
  sprint: boolean;
  /** 발소리가 들리는 반경(m). 0이면 조용 */
  noise: number;
}

export type EnemyAction =
  | { type: 'melee'; from: V3; heading: number; reach: number; dmg: number }
  | { type: 'ranged'; from: V3; to: V3; dmg: number }
  | { type: 'slam'; at: V3; radius: number; dmg: number }
  | { type: 'lob'; from: V3; to: V3; radius: number; dps: number; duration: number }
  | { type: 'explode'; at: V3; radius: number; dmg: number };

export function createEnemy(spec: { kind: EnemyKind; points: V3[]; heading: number; spin: number }, level: number): EnemyState {
  const def = ENEMIES[spec.kind];
  const sc = enemyScale(level);
  const [x, y, z] = spec.points[0];
  const hp = Math.round(def.hp * sc.hp);
  return {
    def, kind: spec.kind, points: spec.points, spin: spec.spin,
    x, y, z, heading: spec.heading, susp: 0, mode: 'patrol', wp: 1 % spec.points.length, lostT: 0,
    hp, maxHp: hp, dmg: def.dmg * sc.dmg, windup: 0, cooldown: 0, flinch: 0, frozen: 0, slow: 0, blinkCd: 0, hitFlash: 0, gone: false,
  };
}

const angleDiff = (a: number, b: number) => Math.abs(((((a - b + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI);
const eyeOf = (e: EnemyState): V3 => [e.x, e.y + 1.6 * e.def.scale, e.z];

export function canSee(e: EnemyState, t: Target, world: CollisionWorld): { seen: boolean; dist: number; range: number } {
  const eye = eyeOf(e);
  const chest: V3 = [t.x, t.y + t.eye * 0.7, t.z];
  const dist = Math.hypot(chest[0] - eye[0], chest[1] - eye[1], chest[2] - eye[2]);
  // 경계 중에는 시야가 넓어진다 (싸우는 중에 등 뒤로 돌았다고 바로 놓치지 않게)
  const range = e.def.vision * (t.crouch && e.mode !== 'alert' ? GUARD.crouchRange : 1) * (e.mode === 'alert' ? 1.4 : 1);
  if (dist >= range) return { seen: false, dist, range };
  const fov = e.mode === 'alert' ? 110 : e.def.fov;
  const inFov = angleDiff(Math.atan2(t.x - e.x, t.z - e.z), e.heading) < (fov * Math.PI) / 180 || dist < 3;
  return { seen: inFov && world.lineOfSight(eye, chest), dist, range };
}

/** 한 프레임 진행. 상태 변화 사건과 이번 프레임의 공격 행동을 돌려준다 */
export function updateEnemy(e: EnemyState, t: Target, world: CollisionWorld, dt: number, detectMul = 1): { event: EnemyEvent; action: EnemyAction | null } {
  if (e.mode === 'down') return { event: null, action: null };
  const d = e.def;
  e.hitFlash = Math.max(0, e.hitFlash - dt);
  e.cooldown = Math.max(0, e.cooldown - dt);
  e.blinkCd = Math.max(0, e.blinkCd - dt);
  e.slow = Math.max(0, e.slow - dt);
  if (e.frozen > 0) {
    e.frozen = Math.max(0, e.frozen - dt);
    e.windup = 0;
    return { event: null, action: null };
  }
  if (e.flinch > 0) {
    e.flinch = Math.max(0, e.flinch - dt);
    return { event: null, action: null };
  }
  const speedMul = e.slow > 0 ? 0.45 : 1;
  const dx = t.x - e.x, dz = t.z - e.z, flat = Math.hypot(dx, dz);
  let event: EnemyEvent = null;
  let action: EnemyAction | null = null;

  // ── 이동
  if (e.mode === 'alert' && !d.fixed && e.windup <= 0) {
    if (d.blink && flat > 6 && e.blinkCd <= 0) {
      // 등 뒤로 순간이동 (발판이 있을 때만)
      const bx = t.x - (dx / flat) * -2.5, bz = t.z - (dz / flat) * -2.5;
      const by = world.groundAt(bx, bz, t.y + 0.5);
      if (Math.abs(by - t.y) < 1.5) { e.x = bx; e.z = bz; e.y = by; e.blinkCd = 4.5; event = 'blink'; }
      else e.blinkCd = 1;
    }
    const keepAway = d.attack === 'ranged' || d.attack === 'lob';
    const want = keepAway ? (flat < 8 ? -1 : flat > 14 ? 1 : 0) : flat > d.reach * 0.8 ? 1 : 0;
    if (want !== 0 && flat > 0.01) {
      const step = d.chase * speedMul * dt * want;
      const nx = e.x + (dx / flat) * step, nz = e.z + (dz / flat) * step;
      const ny = world.groundAt(nx, nz, e.y);
      if (Math.abs(ny - e.y) < 0.6 && !world.blockedAt(nx, nz, e.y)) { e.x = nx; e.z = nz; e.y = ny; } // 자기 발판 밖으로는 안 나간다
    }
  } else if (e.mode === 'patrol' && e.points.length > 1 && !d.fixed) {
    const [tx, , tz] = e.points[e.wp];
    const px = tx - e.x, pz = tz - e.z, pd = Math.hypot(px, pz);
    if (pd < 0.5) e.wp = (e.wp + 1) % e.points.length;
    else {
      e.x += (px / pd) * d.speed * speedMul * dt;
      e.z += (pz / pd) * d.speed * speedMul * dt;
      e.heading = Math.atan2(px, pz);
      const ny = world.groundAt(e.x, e.z, e.y + 0.6);
      if (ny > -Infinity) e.y = ny;
    }
  }
  if (e.spin && e.mode === 'patrol') e.heading += e.spin * dt;

  // ── 감지
  const { seen, dist, range } = canSee(e, t, world);
  if (seen) {
    let rate = ((1 - dist / range) * 1.1 + 0.2) * detectMul;
    if (t.sprint) rate *= GUARD.sprintDetect;
    e.susp = Math.min(1.2, e.susp + rate * dt);
    if (e.mode !== 'patrol' || e.susp > GUARD.searchAt) e.heading = Math.atan2(dx, dz);
    e.lostT = 0;
  } else if (t.noise > 0 && flat < t.noise && Math.abs(t.y - e.y) < 4) {
    if (e.susp < NOISE.max) e.susp = Math.min(NOISE.max, e.susp + NOISE.rate * dt);
    if (e.susp > GUARD.searchAt) e.heading = Math.atan2(dx, dz);
  } else {
    e.lostT += dt;
    if (e.mode !== 'alert' || e.lostT > 5) e.susp = Math.max(0, e.susp - 0.25 * dt);
  }
  const prev = e.mode;
  e.mode = e.susp >= 1 ? 'alert' : e.susp > GUARD.searchAt ? 'search' : 'patrol';
  if (prev === 'alert' && e.mode !== 'alert') e.susp = 0.6;
  if (!event && e.mode !== prev) {
    if (e.mode === 'search' && prev === 'patrol') event = 'search';
    else if (e.mode === 'alert') event = 'alert';
    else if (e.mode === 'patrol' && prev === 'search') event = 'lost';
  }

  // ── 공격: 예비 동작 → 실행 → 쉬기
  if (e.mode !== 'alert') {
    e.windup = 0;
  } else if (e.windup > 0) {
    if (d.attack === 'melee') e.heading = Math.atan2(dx, dz); // 근접은 예비 동작 중에도 따라 돈다
    e.windup -= dt * speedMul;
    if (e.windup <= 0) {
      e.windup = 0;
      e.cooldown = d.recover;
      if (d.attack === 'melee') action = { type: 'melee', from: [e.x, e.y, e.z], heading: e.heading, reach: d.reach + 0.5, dmg: e.dmg };
      else if (d.attack === 'slam') {
        const f = d.reach * 0.6; // enemyView의 바닥 표시와 같은 자리
        action = { type: 'slam', at: [e.x + Math.sin(e.heading) * f, e.y, e.z + Math.cos(e.heading) * f], radius: d.slamRadius ?? 3, dmg: e.dmg };
      } else if (d.attack === 'explode') {
        // 자폭: 그 자리에서 터지고 사라진다
        action = { type: 'explode', at: [e.x, e.y, e.z], radius: d.slamRadius ?? 3, dmg: e.dmg };
        e.hp = 0;
        e.mode = 'down';
        e.gone = true;
      } else if (d.attack === 'lob' && d.puddle) {
        action = { type: 'lob', from: eyeOf(e), to: [t.x, t.y, t.z], radius: d.puddle.radius, dps: d.puddle.dps * (e.dmg / d.dmg), duration: d.puddle.duration };
      } else if (seen) action = { type: 'ranged', from: eyeOf(e), to: [t.x, t.y + t.eye * 0.6, t.z], dmg: e.dmg };
    }
  } else if (e.cooldown <= 0 && seen) {
    const inReach = d.attack === 'ranged' || d.attack === 'lob' ? dist < range : flat < d.reach && Math.abs(t.y - e.y) < 2;
    if (inReach) { e.windup = d.windup; e.heading = Math.atan2(dx, dz); }
  }
  return { event, action };
}

/** 묶이거나 시간이 멈춘(frozen) 혈귀는 피해를 1.5배 받는다 (윤타미 '큰 항아리', 꾸티뉴 '무한 연산'과 어울린다) */
export const vulnerability = (e: EnemyState) => (e.frozen > 0 ? 1.5 : 1);

/** 피해를 준다. 맞으면 경계 상태가 되고, 세게 맞으면 움찔한다. 반환: 쓰러졌는가 */
export function damageEnemy(e: EnemyState, amount: number, push?: { x: number; z: number; world: CollisionWorld }): boolean {
  if (e.mode === 'down') return false;
  e.hp -= amount;
  e.hitFlash = 0.15;
  if (e.hp <= 0) {
    e.hp = 0;
    e.mode = 'down';
    e.windup = 0;
    return true;
  }
  e.susp = 1.2;
  e.mode = 'alert';
  if (amount >= e.maxHp * e.def.flinchAt) { e.flinch = 0.32; e.windup = 0; }
  if (push && !e.def.fixed) {
    // 밀려나다 발판 끝을 넘으면 허공으로 떨어진다 → 쓰러짐
    const nx = e.x + push.x, nz = e.z + push.z;
    const ny = push.world.groundAt(nx, nz, e.y);
    if (ny === -Infinity || e.y - ny > 6) { e.x = nx; e.z = nz; e.hp = 0; e.mode = 'down'; return true; }
    if (!push.world.blockedAt(nx, nz, e.y)) { e.x = nx; e.z = nz; e.y = ny; }
  }
  return false;
}

/** 검이 닿는가: 가까움 + 바라보고 있음 */
export function inSwordReach(e: EnemyState, p: { x: number; y: number; z: number; yaw: number }, reach: number = ASSASSINATE.range, arcDeg: number = ASSASSINATE.facing): boolean {
  if (e.mode === 'down') return false;
  const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
  const r = reach + 0.35 * (e.def.scale - 1);
  if (d > r || Math.abs(e.y - p.y) > ASSASSINATE.height + 0.5 * (e.def.scale - 1)) return false;
  if (d < 0.8) return true;
  const cos = (dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw)) / d;
  return cos > Math.cos((arcDeg * Math.PI) / 180);
}

/** 들키기 전이면 암살 가능 */
export const canAssassinate = (e: EnemyState, p: { x: number; y: number; z: number; yaw: number }) => e.mode !== 'alert' && inSwordReach(e, p);

/** 경계한 혈귀가 소리친다: 가까운 동료가 의심 상태로 플레이어 쪽을 돌아본다 */
export function shout(src: EnemyState, all: EnemyState[], t: { x: number; z: number }) {
  for (const o of all) {
    if (o === src || o.mode === 'down' || o.susp >= SHOUT.susp) continue;
    if (Math.hypot(o.x - src.x, o.z - src.z) > SHOUT.radius || Math.abs(o.y - src.y) > SHOUT.height) continue;
    o.susp = SHOUT.susp;
    o.heading = Math.atan2(t.x - o.x, t.z - o.z);
  }
}

export const BARKS: Record<'search' | 'alert' | 'lost' | 'blink', string[]> = {
  search: ['…인간 냄새가 난다.', '방금 뭔가 지나갔나?', '거기 누구냐?'],
  alert: ['침입자다! 붙잡아라!', '저기다, 지붕 위!', '성 안으로 들이지 마라!'],
  lost: ['…착각인가.', '비파 소리에 놀랐군.'],
  blink: ['뒤를 조심해라.', '도망칠 곳은 없다.'],
};

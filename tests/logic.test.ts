import { describe, expect, it } from 'vitest';
import { ALERT_PENALTY_MS, NOISE, PHYS } from '../src/config';
import { CHARACTERS, TIERS, characterById, mix } from '../src/data/characters';
import { enemyScale, floorDef } from '../src/data/floors';
import { COMBOS, ComboState } from '../src/game/combat';
import { canAssassinate, canSee, createEnemy, damageEnemy, ENEMIES, inSwordReach, shout, updateEnemy, type EnemyKind, type EnemyState } from '../src/game/enemies';
import { stepPlayer, type PlayerState } from '../src/game/player';
import { ProgressStore } from '../src/records/progress';
import { LocalRankingStore, scoreOf, seedOf, todayKey, type RunRecord } from '../src/records/ranking';
import { COMFORT_PRESET, DEFAULT_SETTINGS, sanitize, SettingsStore } from '../src/records/settings';
import { CollisionWorld, surfaceOf } from '../src/world/collision';
import { bfs, generateFloor, maxStepRise } from '../src/world/floorgen';

const memKV = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const idle = { forward: 0, strafe: 0, sprint: false, crouch: false, jump: false };

describe('캐릭터·등급', () => {
  it('멤버 10명, 등급 4단계, 꾸잔은 끝없이', () => {
    expect(CHARACTERS).toHaveLength(10);
    expect(TIERS.map((t) => t.name)).toEqual(['항아리', '하현', '상현', '꾸잔']);
    expect(TIERS.map((t) => t.maxFloor)).toEqual([2, 3, 4, Infinity]);
    // 운영 DB 기준: 항아리(new) 1 / 하현 4 / 상현 4 / 꾸잔 1
    const count = (t: string) => CHARACTERS.filter((c) => c.tier === t).length;
    expect([count('new'), count('lower'), count('upper'), count('master')]).toEqual([1, 4, 4, 1]);
    expect(characterById('moya').tier).toBe('new');
    expect(characterById('gguu').tier).toBe('master');
  });
  it('스킬 종류가 모두 다르다', () => {
    expect(new Set(CHARACTERS.map((c) => c.skill.kind)).size).toBe(10);
  });
  it('색 섞기', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});

describe('층 생성', () => {
  const ch = CHARACTERS[0];
  for (const idx of [0, 1, 2, 5]) {
    const def = floorDef(idx);
    const L = generateFloor(seedOf(`2026-11-28:${idx}`), def, ch);
    it(`${def.name}: 방이 모두 이어져 있고, 출구는 시작에서 가장 먼 방`, () => {
      if (!def.outside) expect(L.rooms).toHaveLength(def.rooms);
      const d = bfs(L.rooms.length, L.edges, 0);
      expect(d.every((x) => Number.isFinite(x))).toBe(true);
      const exitRoom = L.rooms.find((r) => r.type === 'exit')!;
      expect(exitRoom.id).not.toBe(0);
      expect(d[exitRoom.id]).toBe(Math.max(...d));
    });
    it(`${def.name}: 다리는 걸어서 오를 수 있다`, () => expect(maxStepRise(L)).toBeLessThan(PHYS.STEP));
    it(`${def.name}: 시작과 출구 모두 바닥 위`, () => {
      const w = new CollisionWorld(L.blocks);
      expect(w.groundAt(L.start[0], L.start[2], L.start[1])).toBeCloseTo(L.start[1]);
      expect(w.groundAt(L.exit[0], L.exit[2], L.exit[1])).toBeCloseTo(L.exit[1]);
    });
  }
  it('성 밖: 큰길 끝 성문이 출구 (시작에서 앞쪽 -z로 멀리)', () => {
    const L = generateFloor(seedOf('d:0'), floorDef(0), ch);
    expect(L.exit[2]).toBeLessThan(L.start[2] - 150);
    expect(L.ground).toBe(0);
    // 성문 사이는 지나갈 수 있다
    const w = new CollisionWorld(L.blocks);
    expect(w.blockedAt(L.exit[0], L.exit[2], 0)).toBe(false);
    expect(w.blockedAt(L.exit[0] + 8, L.exit[2], 0)).toBe(true); // 문 옆은 성벽
  });
  it('성 입구: 계단으로 돌 기단을 올라 천수각 문(출구)에 닿는다', () => {
    const L = generateFloor(seedOf('d:1'), floorDef(1), ch);
    const w = new CollisionWorld(L.blocks);
    const [ex, ey, ez] = L.exit;
    expect(ey).toBeGreaterThan(5);
    const p: PlayerState = { x: ex, y: 0, z: ez + 32, vy: 0, onGround: true, crouch: false, sprint: false, yaw: 0, pitch: 0 };
    for (let i = 0; i < 600 && Math.hypot(p.x - ex, p.z - ez) > 2; i++) stepPlayer(p, { ...idle, forward: 1 }, w, 1 / 60);
    expect(Math.hypot(p.x - ex, p.z - ez)).toBeLessThan(2.6);
    expect(p.y).toBeCloseTo(ey, 0);
  });
  it('같은 날짜면 같은 배치, 날짜가 다르면 다른 배치', () => {
    const a = generateFloor(seedOf('2026-11-28:2'), floorDef(2), ch);
    const b = generateFloor(seedOf('2026-11-28:2'), floorDef(2), ch);
    const c = generateFloor(seedOf('2026-11-29:2'), floorDef(2), ch);
    expect(a.rooms).toEqual(b.rooms);
    expect(c.rooms).not.toEqual(a.rooms);
  });
  it('같은 날이면 캐릭터가 달라도 방 배치는 같다 (적 구성만 다름)', () => {
    const a = generateFloor(seedOf('d:3'), floorDef(3), characterById('yuntami'));
    const b = generateFloor(seedOf('d:3'), floorDef(3), characterById('okdok'));
    expect(a.rooms.map((r) => [r.x, r.z])).toEqual(b.rooms.map((r) => [r.x, r.z]));
  });
  it('지하 1층부터 문지기, 깊을수록 방이 많고 적이 세다', () => {
    expect(generateFloor(1, floorDef(1), ch).enemies.some((e) => e.kind === 'gatekeeper')).toBe(false);
    expect(generateFloor(1, floorDef(2), ch).enemies.some((e) => e.kind === 'gatekeeper')).toBe(true);
    expect(floorDef(6).rooms).toBeGreaterThan(floorDef(2).rooms);
    expect(enemyScale(4).hp).toBeGreaterThan(enemyScale(1).hp);
  });
  it('그림자 혈귀는 지하 2층(3번 층)부터', () => {
    const okdok = characterById('okdok');
    expect(generateFloor(9, floorDef(2), okdok).enemies.some((e) => e.kind === 'shade')).toBe(false);
  });
});

describe('충돌', () => {
  it('지붕 윗면은 가운데가 가장 높다', () => {
    const b = { x: 0, z: 0, y0: 0, h: 5, rh: 2, rx: 4, rz: 4 };
    expect(surfaceOf(b, 0, 0)).toBe(7);
    expect(surfaceOf(b, 5, 0)).toBe(-Infinity);
  });
  it('격자에 나눠 담아도 판정이 같다 (먼 블록·아주 큰 땅 포함)', () => {
    const w = new CollisionWorld([
      { x: 0, z: 0, y0: -2, h: 0, rh: 0, rx: 2000, rz: 2000 },
      { x: 300, z: -500, y0: 0, h: 6, rh: 0, rx: 3, rz: 3 },
    ]);
    expect(w.groundAt(10, 10, 0)).toBe(0);
    expect(w.groundAt(300, -500, 6)).toBe(6);
    expect(w.blockedAt(300, -500, 0)).toBe(true);
  });
});

describe('플레이어', () => {
  const wall = new CollisionWorld([
    { x: 0, z: 0, y0: -1, h: 0, rh: 0, rx: 30, rz: 30 },
    { x: 0, z: -10, y0: 0, h: 6, rh: 0, rx: 5, rz: 3 },
  ]);
  const at = (z: number): PlayerState => ({ x: 0, y: 0, z, vy: 0, onGround: true, crouch: false, sprint: false, yaw: 0, pitch: 0 });
  it('벽을 향해 밀면 벽을 타고 올라선다', () => {
    const p = at(0);
    for (let i = 0; i < 240 && p.z > -10; i++) stepPlayer(p, { ...idle, forward: 1 }, wall, 1 / 60);
    expect(p.y).toBeCloseTo(6, 1);
  });
  it('캐릭터 속도 배율이 이동에 반영된다', () => {
    const a = at(20), b = at(20);
    for (let i = 0; i < 30; i++) { stepPlayer(a, { ...idle, forward: 1 }, wall, 1 / 60, 1); stepPlayer(b, { ...idle, forward: 1 }, wall, 1 / 60, 1.2); }
    expect(20 - b.z).toBeCloseTo((20 - a.z) * 1.2, 1);
  });
});

describe('혈귀', () => {
  const flat = new CollisionWorld([{ x: 0, z: 0, y0: -1, h: 0, rh: 0, rx: 60, rz: 60 }]);
  const mk = (kind: EnemyKind = 'grunt', level = 0): EnemyState => createEnemy({ kind, points: [[0, 0, 0]], heading: 0, spin: 0 }, level);
  const tgt = (z: number, o: Partial<{ crouch: boolean; sprint: boolean; noise: number; x: number }> = {}) => ({ x: o.x ?? 0, y: 0, z, eye: o.crouch ? 1 : 1.65, crouch: !!o.crouch, sprint: !!o.sprint, noise: o.noise ?? 0 });
  const runUntil = (e: EnemyState, t: ReturnType<typeof tgt>, secs: number, stop: (e: EnemyState) => boolean) => {
    for (let i = 0; i < secs * 60; i++) { updateEnemy(e, t, flat, 1 / 60); if (stop(e)) return i / 60; }
    return null;
  };

  it('정면 6m면 경계, 뒤·범위 밖은 모른다', () => {
    expect(runUntil(mk(), tgt(6), 5, (e) => e.mode === 'alert')).not.toBeNull();
    expect(runUntil(mk(), tgt(-6), 3, (e) => e.mode !== 'patrol')).toBeNull();
    expect(runUntil(mk(), tgt(20), 3, (e) => e.mode !== 'patrol')).toBeNull();
  });
  it('뒤에서 달리면 소리를 듣고 돌아본다', () => {
    expect(runUntil(mk(), tgt(-5, { sprint: true, noise: NOISE.sprint }), 5, (e) => e.mode === 'alert')).not.toBeNull();
  });
  it('경계하면 예비 동작 뒤에 공격한다 (근접)', () => {
    const e = mk();
    let windupSeen = false, action = null as ReturnType<typeof updateEnemy>['action'];
    for (let i = 0; i < 600 && !action; i++) {
      const r = updateEnemy(e, tgt(1.6), flat, 1 / 60);
      if (e.windup > 0) windupSeen = true;
      action = r.action;
    }
    expect(windupSeen).toBe(true);
    expect(action?.type).toBe('melee');
  });
  it('궁수는 쏘고, 거구는 내려친다', () => {
    const first = (kind: EnemyKind, z: number) => {
      const e = mk(kind);
      for (let i = 0; i < 900; i++) { const r = updateEnemy(e, tgt(z), flat, 1 / 60); if (r.action) return r.action.type; }
      return null;
    };
    expect(first('archer', 10)).toBe('ranged');
    expect(first('brute', 2)).toBe('slam');
  });
  it('세게 맞으면 움찔해서 예비 동작이 끊긴다', () => {
    const e = mk();
    e.mode = 'alert'; e.susp = 1.2; e.windup = 0.3;
    damageEnemy(e, e.maxHp * 0.5);
    expect(e.windup).toBe(0);
    expect(e.flinch).toBeGreaterThan(0);
  });
  it('체력이 다 닳으면 쓰러진다 / 깊은 층은 체력이 많다', () => {
    const e = mk();
    expect(damageEnemy(e, 999)).toBe(true);
    expect(e.mode).toBe('down');
    expect(mk('grunt', 4).maxHp).toBeGreaterThan(mk('grunt', 0).maxHp);
  });
  it('발판 끝에서 밀려나면 허공으로 떨어진다', () => {
    const small = new CollisionWorld([{ x: 0, z: 0, y0: -1, h: 0, rh: 0, rx: 3, rz: 3 }]);
    const e = mk();
    expect(damageEnemy(e, 1, { x: 6, z: 0, world: small })).toBe(true);
  });
  it('얼면 움직이지도 공격하지도 않는다', () => {
    const e = mk();
    e.mode = 'alert'; e.susp = 1.2; e.frozen = 1;
    const r = updateEnemy(e, tgt(1.5), flat, 1 / 60);
    expect(r.action).toBeNull();
    expect(e.windup).toBe(0);
  });
  it('검: 바라보고 가까우면 닿고, 들키기 전이면 암살', () => {
    const e = mk();
    expect(inSwordReach(e, { x: 0, y: 0, z: 2, yaw: 0 })).toBe(true);
    expect(inSwordReach(e, { x: 0, y: 0, z: 2, yaw: Math.PI })).toBe(false);
    expect(canAssassinate(e, { x: 0, y: 0, z: 2, yaw: 0 })).toBe(true);
    e.mode = 'alert';
    expect(canAssassinate(e, { x: 0, y: 0, z: 2, yaw: 0 })).toBe(false);
    expect(ENEMIES.gatekeeper.assassinResist).toBeGreaterThan(0);
  });
  it('비명은 14m 안 동료만 돌아보게 한다', () => {
    const src = mk(), near = mk(), far = mk();
    near.x = 10; far.x = 20;
    shout(src, [src, near, far], { x: 0, z: 5 });
    expect(near.susp).toBeGreaterThan(0.3);
    expect(far.susp).toBe(0);
  });
});

describe('검 연계', () => {
  it('모션마다 연계 횟수가 다르다', () => {
    expect(COMBOS.swift).toHaveLength(4);
    expect(COMBOS.standard).toHaveLength(3);
    expect(COMBOS.heavy).toHaveLength(2);
  });
  it('연타하면 다음 동작으로 이어지고, 쉬면 처음부터', () => {
    const c = new ComboState('standard');
    const order: number[] = [];
    c.press(); order.push(c.index);
    for (let k = 0; k < 2; k++) {
      c.press(); // 휘두르는 중 → 예약
      for (let i = 0; i < 40; i++) { const r = c.update(1 / 60); if (r.started) { order.push(c.index); break; } }
    }
    expect(order).toEqual([0, 1, 2]);
    for (let i = 0; i < 120; i++) c.update(1 / 60);
    c.press();
    expect(c.index).toBe(0);
  });
  it('맞는 순간은 동작마다 한 번', () => {
    const c = new ComboState('heavy');
    c.press();
    let hits = 0;
    for (let i = 0; i < 60; i++) if (c.update(1 / 60).hit) hits++;
    expect(hits).toBe(1);
  });
});

describe('해금', () => {
  it('항아리로 지하 1층을 깨면 하현이 열린다. 못 깨면 안 열린다', () => {
    const p = new ProgressStore('k', memKV());
    expect(p.isUnlocked('new')).toBe(true);
    expect(p.isUnlocked('lower')).toBe(false);
    expect(p.record('moya', 'new', 2, false)).toBeNull();
    expect(p.record('moya', 'new', 2, true)).toBe('lower');
    expect(p.isUnlocked('lower')).toBe(true);
    expect(p.record('moya', 'new', 2, true)).toBeNull(); // 이미 열림
    expect(p.value.deepest.moya).toBe(2);
  });
  it('전체 해금', () => {
    const p = new ProgressStore('k', memKV());
    p.unlockAll();
    expect(TIERS.every((t) => p.isUnlocked(t.id))).toBe(true);
  });
  it('저장했다 다시 읽는다', () => {
    const kv = memKV();
    new ProgressStore('k', kv).record('yamuza', 'lower', 3, true);
    expect(new ProgressStore('k', kv).isUnlocked('upper')).toBe(true);
  });
});

describe('설정', () => {
  it('범위 밖 값은 잘리고, 이상한 값은 기본값', () => {
    const s = sanitize({ fov: 300, shake: -1, headBob: 'x' as unknown as boolean });
    expect(s.fov).toBe(100);
    expect(s.shake).toBe(0);
    expect(s.headBob).toBe(DEFAULT_SETTINGS.headBob);
  });
  it('멀미 줄이기는 흔들림·출렁임을 끈다', () => {
    const st = new SettingsStore('s', memKV());
    st.update(COMFORT_PRESET);
    expect(st.value.shake).toBe(0);
    expect(st.value.headBob).toBe(false);
  });
});

describe('오늘의 랭킹', () => {
  const rec = (name: string, floor: number, timeMs: number, alerts = 0): RunRecord => ({ name, characterId: 'moya', floor, cleared: false, timeMs, alerts, kills: 0, assassinations: 0, at: new Date(2026, 10, 28, 0, 0, timeMs / 1000).toISOString() });
  it('깊이 간 순, 같은 층이면 빠른 순 (발각 벌점 포함)', async () => {
    const s = new LocalRankingStore('r', 20, memKV());
    await s.add('d', rec('a', 2, 100_000, 1));
    await s.add('d', rec('b', 2, 110_000));
    await s.add('d', rec('c', 3, 999_000));
    const list = await s.list('d');
    expect(list.map((r) => r.name)).toEqual(['c', 'b', 'a']);
    expect(scoreOf(list[2])).toBe(100_000 + ALERT_PENALTY_MS);
  });
  it('날짜마다 따로', async () => {
    const s = new LocalRankingStore('r', 20, memKV());
    await s.add('d1', rec('a', 1, 1000));
    expect(await s.list('d2')).toEqual([]);
  });
  it('날짜 키와 시드', () => {
    expect(todayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(seedOf('a')).not.toBe(seedOf('b'));
  });
});

describe('스킬 밸런스 (같은 조건 시뮬레이션: 앞쪽 혈귀 5마리)', async () => {
  const { simulateSkill } = await import('./skillSim');
  const perSec = (tier: string) => CHARACTERS.filter((c) => c.tier === tier).map((c) => ({ name: c.name, ...simulateSkill(c) }));
  const lower = perSec('lower'), upper = perSec('upper'), master = perSec('master');
  const ps = (xs: { perSecond: number }[]) => xs.map((x) => x.perSecond);

  it('모든 스킬이 적을 맞힌다', () => {
    for (const r of [...lower, ...upper, ...master]) expect(r.targets, r.name).toBeGreaterThan(0);
  });
  it('하현끼리 비슷하다 (재사용 1초당 피해 차이 1.5배 이내)', () => {
    expect(Math.max(...ps(lower)) / Math.min(...ps(lower))).toBeLessThan(1.5);
  });
  it('상현끼리 비슷하다 (1.5배 이내)', () => {
    expect(Math.max(...ps(upper)) / Math.min(...ps(upper))).toBeLessThan(1.5);
  });
  it('등급이 높을수록 세다: 하현 < 상현 < 꾸잔(상현의 1.5배 이상)', () => {
    expect(Math.max(...ps(lower))).toBeLessThan(Math.min(...ps(upper)));
    expect(master[0].perSecond).toBeGreaterThan(Math.max(...ps(upper)) * 1.5);
  });
  it('꾸티뉴 무한 연산은 범위 안 모두를 멈춘다', () => {
    expect(master[0].controlled).toBe(5);
  });
});

describe('회복약', () => {
  const ch = CHARACTERS[0];
  for (const idx of [0, 1, 2, 5]) {
    it(`${floorDef(idx).name}: 회복약이 있고, 모두 설 수 있는 자리에 있다`, () => {
      const L = generateFloor(seedOf(`2026-11-28:${idx}`), floorDef(idx), ch);
      const w = new CollisionWorld(L.blocks);
      expect(L.items.length).toBeGreaterThanOrEqual(2);
      for (const it of L.items) {
        expect(w.groundAt(it.p[0], it.p[2], it.p[1] + 0.5)).toBeCloseTo(it.p[1], 1);
        expect(w.blockedAt(it.p[0], it.p[2], it.p[1])).toBe(false);
      }
    });
  }
});

describe('출구 앞에는 몰래 지나갈 틈이 있다', () => {
  // 출구 바로 앞(1.5m)에 서 있다고 치고, 혈귀들이 평소처럼 순찰하는 40초 동안
  // 아무도 그 자리를 못 보는 시간이 2.5초 이상 이어지는 순간이 있어야 한다
  const ch = CHARACTERS[0];
  for (const idx of [0, 1, 2, 3, 5]) {
    it(floorDef(idx).name, () => {
      const L = generateFloor(seedOf(`2026-11-28:${idx}`), floorDef(idx), ch);
      const w = new CollisionWorld(L.blocks);
      const enemies = L.enemies.map((s) => createEnemy(s, floorDef(idx).level));
      const [ex, ey, ez] = L.exit;
      const spot = { x: ex + 1.5, y: ey, z: ez + 1.5, eye: 1.0, crouch: true, sprint: false, noise: 0 };
      const far = { ...spot, x: ex + 5000 }; // 순찰만 하게: 플레이어는 멀리
      let unseen = 0, best = 0;
      for (let i = 0; i < 40 * 30; i++) {
        for (const e of enemies) updateEnemy(e, far, w, 1 / 30);
        const seen = enemies.some((e) => canSee(e, spot, w).seen);
        unseen = seen ? 0 : unseen + 1 / 30;
        best = Math.max(best, unseen);
      }
      expect(best).toBeGreaterThan(2.5);
    });
  }
});

describe('技 레벨 (플레이어 성장)', async () => {
  const { Growth, growthBonus, levelOf, MAX_LEVEL } = await import('../src/game/growth');
  it('경험에 따라 1~5레벨', () => {
    expect([0, 1, 2, 3, 4, 7, 10, 99].map(levelOf)).toEqual([1, 1, 2, 2, 3, 4, 5, 5]);
    expect(MAX_LEVEL).toBe(5);
  });
  it('층 하나 = 경험 1, 문지기 = 경험 2', () => {
    const g = new Growth();
    expect(g.gain(1)).toBeNull(); // 1 → 아직 Lv1
    expect(g.gain(1)).toBe(2); // 2 → Lv2
    expect(g.gain(2)).toBe(3); // 문지기 → 4 → Lv3
  });
  it('레벨마다 스킬 피해↑·재사용↓·체력↑, 1레벨은 그대로', () => {
    expect(growthBonus(1)).toEqual({ skillPower: 1, skillCooldown: 1, maxHp: 1 });
    const b5 = growthBonus(5);
    expect(b5.skillPower).toBeCloseTo(1.48);
    expect(b5.skillCooldown).toBeCloseTo(0.76);
    expect(b5.maxHp).toBeCloseTo(1.2);
  });
});

describe('새 방 (구멍·장지문·단차)', () => {
  const ch = CHARACTERS[0];
  const floors = Array.from({ length: 30 }, (_, i) => generateFloor(seedOf(`room-${i}`), floorDef(4), ch));
  const all = floors.flatMap((L) => L.rooms.map((R) => ({ L, R })));
  it('세 종류 모두 나온다', () => {
    for (const t of ['pit', 'shoji', 'terrace']) expect(all.some((x) => x.R.type === t), t).toBe(true);
  });
  it('구멍 방: 가운데는 허공, 가장자리는 설 수 있다', () => {
    const { L, R } = all.find((x) => x.R.type === 'pit')!;
    const w = new CollisionWorld(L.blocks);
    expect(w.groundAt(R.x, R.z, R.y + 0.5)).toBe(-Infinity);
    expect(w.groundAt(R.x + R.w / 2 - 1, R.z, R.y + 0.5)).toBeCloseTo(R.y);
  });
  it('단차 방: 계단으로 높은 단에 오른다', () => {
    const { L, R } = all.find((x) => x.R.type === 'terrace')!;
    const w = new CollisionWorld(L.blocks);
    // 가운데에서 왼쪽 뒤 단(-x, -z) 쪽 계단을 향해 걷는다
    const tw = R.w * 0.36, td = R.d * 0.36;
    const cx = R.x - (R.w / 2 - 1 - tw / 2), cz = R.z - (R.d / 2 - 1 - td / 2);
    const p: PlayerState = { x: cx + tw / 2 + 6, y: R.y, z: cz, vy: 0, onGround: true, crouch: false, sprint: false, yaw: Math.PI / 2, pitch: 0 };
    for (let i = 0; i < 180; i++) stepPlayer(p, { ...idle, forward: 1 }, w, 1 / 60);
    expect(p.y).toBeGreaterThan(R.y + 2.2);
  });
  it('다리 입구(가장자리 가운데)는 막히지 않는다', () => {
    for (const { L, R } of all.filter((x) => ['pit', 'shoji', 'terrace'].includes(x.R.type))) {
      const w = new CollisionWorld(L.blocks);
      for (const [dx, dz] of [[R.w / 2 - 1, 0], [-(R.w / 2 - 1), 0], [0, R.d / 2 - 1], [0, -(R.d / 2 - 1)]]) {
        expect(w.blockedAt(R.x + dx, R.z + dz, R.y), `${R.type}`).toBe(false);
        expect(w.groundAt(R.x + dx, R.z + dz, R.y + 0.5)).toBeCloseTo(R.y);
      }
    }
  });
});

describe('새 혈귀 (창병·독·자폭)', () => {
  const flat = new CollisionWorld([{ x: 0, z: 0, y0: -1, h: 0, rh: 0, rx: 60, rz: 60 }]);
  const mk = (kind: EnemyKind) => { const e = createEnemy({ kind, points: [[0, 0, 0]], heading: 0, spin: 0 }, 4); e.mode = 'alert'; e.susp = 1.2; return e; };
  const first = (kind: EnemyKind, z: number) => {
    const e = mk(kind);
    for (let i = 0; i < 900; i++) { const r = updateEnemy(e, { x: 0, y: 0, z, eye: 1.65, crouch: false, sprint: false, noise: 0 }, flat, 1 / 60); if (r.action) return { a: r.action, e }; }
    return null;
  };
  it('창병은 3.5m 밖에서도 찌른다', () => expect(first('spear', 3.5)?.a.type).toBe('melee'));
  it('독 혈귀는 떨어져서 독 웅덩이를 던진다', () => {
    const r = first('poison', 10)!;
    expect(r.a.type).toBe('lob');
  });
  it('자폭 혈귀는 다가와 터지고 사라진다', () => {
    const r = first('bomber', 8)!;
    expect(r.a.type).toBe('explode');
    expect(r.e.gone).toBe(true);
  });
  it('깊은 층에서 새 혈귀가 나온다 (얕은 층에는 없다)', () => {
    const deep = Array.from({ length: 10 }, (_, i) => generateFloor(seedOf(`e-${i}`), floorDef(6), CHARACTERS[0])).flatMap((L) => L.enemies.map((e) => e.kind));
    for (const k of ['spear', 'poison', 'bomber']) expect(deep, k).toContain(k);
    const shallow = generateFloor(seedOf('e-0'), floorDef(2), CHARACTERS[0]).enemies.map((e) => e.kind);
    expect(shallow).not.toContain('bomber');
  });
});

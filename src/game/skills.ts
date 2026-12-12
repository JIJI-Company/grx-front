// 캐릭터 전용 스킬 10종. 각 스킬은 SkillCtx로 게임과 이야기한다 (적 찾기·피해·이펙트·이동).
import * as THREE from 'three';
import type { SkillKind } from '../data/characters';
import type { CollisionWorld } from '../world/collision';
import type { EnemyState } from './enemies';
import type { Fx } from './fx';
import type { PixelFxName, SpawnOpts } from './pixelFx';
import type { PlayerState } from './player';

export interface HitOpts {
  /** 맞은 적을 이 방향·거리로 민다 */
  push?: { x: number; z: number };
  /** 들키기 전이면 한 번에 쓰러뜨린다 */
  assassinate?: boolean;
  /** 피격 효과 색 */
  color?: THREE.ColorRepresentation;
}

export interface SkillCtx {
  player: PlayerState;
  eye: THREE.Vector3;
  /** 시선 방향 (단위 벡터) */
  forward: THREE.Vector3;
  color: THREE.Color;
  power: number;
  enemies: EnemyState[];
  world: CollisionWorld;
  fx: Fx;
  hit(e: EnemyState, dmg: number, o?: HitOpts): void;
  /** 매 프레임 불리는 이어지는 효과. false를 돌려주면 끝 */
  addEffect(update: (dt: number) => boolean): void;
  shake(amount: number): void;
  /** 스킬 연출용 시야각 순간 변화 (+면 넓어짐) */
  kick(fovDelta: number): void;
  throwStar(dir: THREE.Vector3, dmg: number): void;
  sound(kind: 'boom' | 'shing' | 'whoosh' | 'chime' | 'ice' | 'biwa'): void;
  /** 화면 연출: 번쩍임 / 장지문 / 시간 정지 흑백 */
  screen(kind: 'flash' | 'shoji' | 'gray', color?: string): void;
  /** 픽셀아트 이펙트 (pixelfx). 색은 기본으로 캐릭터 색 */
  pixel(name: PixelFxName, at: THREE.Vector3, o?: SpawnOpts): void;
}

const alive = (e: EnemyState) => e.mode !== 'down';
const flatDist = (e: EnemyState, x: number, z: number) => Math.hypot(e.x - x, e.z - z);
const chest = (e: EnemyState) => new THREE.Vector3(e.x, e.y + 1.1 * e.def.scale, e.z);

function near(ctx: SkillCtx, x: number, y: number, z: number, r: number) {
  return ctx.enemies.filter((e) => alive(e) && flatDist(e, x, z) <= r && Math.abs(e.y - y) < 4).sort((a, b) => flatDist(a, x, z) - flatDist(b, x, z));
}

/** 반환: 스킬을 썼는가 (대상이 없어 못 쓴 경우 false → 재사용 대기 안 함) */
export function castSkill(kind: SkillKind, ctx: SkillCtx): boolean {
  const p = ctx.player;
  const yawDir = new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
  const pos = new THREE.Vector3(p.x, p.y, p.z);
  const C = ctx.color;
  const ahead = (m: number) => pos.clone().addScaledVector(yawDir, m);
  const feet = (e: EnemyState) => new THREE.Vector3(e.x, e.y, e.z);
  switch (kind) {
    // ── 난워니 '황금 일섬': 번쩍하는 순간 10m를 지나간다 → 잔상과 노란 번개가 남고 → 한 박자 뒤 베인 자국이 터진다
    case 'goldDash': {
      const start = pos.clone();
      let travelled = 0;
      const air = !p.onGround;
      for (let s = 0.5; s <= 10; s += 0.5) {
        const nx = start.x + yawDir.x * s, nz = start.z + yawDir.z * s;
        if (air) {
          // 공중: 그 높이 그대로 앞으로 돌진한다 (벽만 막는다)
          if (ctx.world.blockedAt(nx, nz, p.y)) break;
          travelled = s;
          p.x = nx; p.z = nz;
          continue;
        }
        const g = ctx.world.groundAt(nx, nz, p.y + 0.6);
        if (ctx.world.blockedAt(nx, nz, p.y) || g === -Infinity || p.y - g > 2) break; // 땅: 벽이나 낭떠러지 앞에서 멈춘다
        travelled = s;
        p.x = nx; p.z = nz; p.y = Math.max(g, p.y - 0.6);
      }
      if (air) p.vy = Math.max(p.vy, 0); // 돌진 끝에서 바로 떨어지지 않고 잠깐 떠 있는다
      const end = new THREE.Vector3(p.x, p.y, p.z);
      const seg = new THREE.Line3(start, end);
      const cut = ctx.enemies.filter((e) => alive(e) && Math.abs(e.y - start.y) < 3.5 && seg.closestPointToPoint(new THREE.Vector3(e.x, p.y, e.z), true, new THREE.Vector3()).distanceTo(new THREE.Vector3(e.x, p.y, e.z)) < 1.9);
      ctx.screen('flash', '#fff6a0');
      for (let i = 0; i < 5; i++) afterimage(ctx, start.clone().lerp(end, i / 5), C, 0.25 + i * 0.06);
      for (let k = 0; k < 3; k++) bolt(ctx, start.clone().add(new THREE.Vector3(0, 0.5 + Math.random() * 1.4, 0)), end.clone().add(new THREE.Vector3(0, 0.5 + Math.random() * 1.4, 0)), C);
      for (let s = 0; s <= travelled; s += 0.35) {
        for (let k = 0; k < 6; k++) ctx.fx.emit(start.x + yawDir.x * s, p.y + 0.4 + Math.random() * 1.6, start.z + yawDir.z * s, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, C, 0.5 + Math.random() * 0.4, -2, 2);
      }
      ctx.fx.ring(end, C, 0.5, 4, 0.45);
      ctx.fx.flash(end.clone().setY(p.y + 1.5), C, 50, 16, 0.35);
      ctx.kick(14); ctx.shake(0.3); ctx.sound('whoosh');
      // 한 박자 뒤: 지나온 길의 혈귀에게 베인 자국이 터진다
      let t = 0;
      ctx.addEffect((dt) => {
        t += dt;
        if (t < 0.24) return true;
        for (const e of cut) {
          if (!alive(e)) continue;
          ctx.pixel('swordSlash', chest(e), { scale: 0.024 });
          ctx.fx.burst(chest(e), C, 30, { speed: 7, life: 0.4 });
          ctx.hit(e, 28 * ctx.power, { assassinate: true, color: C });
        }
        ctx.fx.arc(end.clone().add(new THREE.Vector3(0, 1.2, 0)), p.yaw + Math.PI, 0, 0.2, 3.4, '#fff6a0', 0.3, Math.PI * 1.2);
        ctx.sound('shing'); ctx.shake(0.4);
        return false;
      });
      return true;
    }
    // ── 윤타미 '큰 항아리': 거대한 항아리가 하늘에서 떨어져 꽂힌다 → 주변 혈귀를 빨아들여 가둔다 → 금이 가며 터진다
    case 'giantJar': {
      const at = aimPoint(ctx, 18);
      const jar = makeJar(C);
      const drop = 24;
      jar.position.set(at.x, at.y + drop, at.z);
      const glass = jar.userData.body as THREE.MeshStandardMaterial;
      let t = 0, landed = false, bound = false, burst = false;
      const caught = new Set<EnemyState>();
      ctx.fx.add(jar, 3.2, () => {});
      ctx.fx.ring(at, C, 2.5, 2.5, 0.5, 0.5); // 떨어질 자리 표시
      ctx.addEffect((dt) => {
        t += dt;
        if (t < 0.45) {
          // 떨어진다 (점점 빠르게)
          const k = t / 0.45;
          jar.position.y = at.y + drop * (1 - k * k);
          jar.rotation.y += dt * 6;
          return true;
        }
        if (!landed) {
          landed = true;
          jar.position.y = at.y;
          for (const e of near(ctx, at.x, at.y, at.z, 4)) ctx.hit(e, 11 * ctx.power, { color: C });
          ctx.pixel('groundSlam', at, { scale: 0.05, speed: 1.6, maxLife: 1.5 });
          ctx.fx.ring(at, C, 0.5, 9, 0.5, 0.4);
          ctx.fx.burst(at.clone().setY(at.y + 0.5), '#5a4a40', 80, { speed: 9, up: 4, life: 0.8 });
          ctx.shake(0.7); ctx.kick(8); ctx.sound('boom');
        }
        if (t < 1.3) {
          // 빨아들인다: 9m 안의 혈귀가 항아리 쪽으로 끌려온다
          for (const e of near(ctx, at.x, at.y, at.z, 9)) {
            const dx = at.x - e.x, dz = at.z - e.z, d = Math.hypot(dx, dz);
            if (d > 1.6) {
              const step = Math.min(d - 1.6, 9 * dt);
              const nx = e.x + (dx / d) * step, nz = e.z + (dz / d) * step;
              const ny = ctx.world.groundAt(nx, nz, e.y + 0.5);
              if (Math.abs(ny - e.y) < 0.8 && !ctx.world.blockedAt(nx, nz, e.y)) { e.x = nx; e.z = nz; e.y = ny; }
            }
            caught.add(e);
          }
          for (let k = 0; k < 10; k++) {
            const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 6;
            ctx.fx.emit(at.x + Math.cos(a) * r, at.y + 0.3 + Math.random() * 2, at.z + Math.sin(a) * r, -Math.cos(a) * r * 1.6, 0.5, -Math.sin(a) * r * 1.6, new THREE.Color(Math.random() < 0.5 ? C : '#ffffff'), 0.5, 0, 0);
          }
          return true;
        }
        if (!bound) {
          // 가둔다: 묶인 혈귀는 받는 피해 1.5배
          bound = true;
          for (const e of caught) if (alive(e)) { e.frozen = Math.max(e.frozen, 2.2); ctx.pixel('rootSnare', feet(e), { scale: 0.022, maxLife: 2 }); }
          ctx.sound('ice');
        }
        if (t < 2.5) {
          // 금이 가며 달아오른다
          const k = (t - 1.3) / 1.2;
          glass.emissiveIntensity = k * k * 2.5;
          jar.rotation.z = Math.sin(t * 40) * 0.04 * k;
          return true;
        }
        if (!burst) {
          burst = true;
          jar.visible = false;
          for (const e of near(ctx, at.x, at.y, at.z, 5.5)) ctx.hit(e, 15 * ctx.power, { color: C });
          ctx.pixel('explosion', at, { scale: 0.028, speed: 2, maxLife: 2 });
          ctx.fx.burst(at.clone().setY(at.y + 2), C, 140, { speed: 12, up: 4, life: 0.9, spread: 1.5 });
          ctx.fx.burst(at.clone().setY(at.y + 2), '#f0e0c0', 60, { speed: 8, up: 5, life: 1.2, gravity: -12 }); // 항아리 조각
          ctx.fx.ring(at, C, 0.5, 7, 0.5, 0.5);
          ctx.fx.flash(at.clone().setY(at.y + 2), C, 120, 26, 0.5);
          ctx.screen('flash', `#${C.getHexString()}`);
          ctx.shake(0.8); ctx.sound('boom');
        }
        return false;
      });
      ctx.sound('whoosh');
      return true;
    }
    // ── 하루노츠키 '봄달': 하늘에 창백한 보름달이 떠오르고 벚꽃잎이 흩날린다 → 18m 안의 적 다섯에게 달빛 기둥
    case 'moonBeams': {
      const targets = near(ctx, p.x, p.y, p.z, 18).slice(0, 5);
      if (!targets.length) return false;
      const moon = skyMoon('#f6f0e0', 16);
      moon.position.copy(pos).addScaledVector(yawDir, 14).add(new THREE.Vector3(0, 20, 0));
      ctx.fx.add(moon, 2.6, (k) => {
        moon.material.opacity = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
        moon.position.y += 0.01;
      });
      let tp = 0;
      ctx.addEffect((dt) => {
        tp += dt;
        // 벚꽃잎: 머리 위에서 비스듬히 흩날린다
        for (let k = 0; k < 14; k++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * 15;
          ctx.fx.emit(p.x + Math.cos(a) * r, p.y + 6 + Math.random() * 8, p.z + Math.sin(a) * r, 1.2, -1.6 - Math.random(), 0.4, new THREE.Color(Math.random() < 0.7 ? '#ffc0d8' : '#ffffff'), 2.2, -0.3, 0);
        }
        return tp < 2.2;
      });
      targets.forEach((e, i) => {
        let t = -0.35 - i * 0.14; // 달이 뜬 뒤에 차례로
        ctx.addEffect((dt) => {
          t += dt;
          if (t < 0) return true;
          const at = new THREE.Vector3(e.x, e.y, e.z);
          ctx.fx.pillar(at, '#f6f0d0', 0.9, 22, 0.55);
          ctx.pixel('holyPillar', at, { scale: 0.035, speed: 1.6, maxLife: 1.8 });
          ctx.fx.ring(at, C, 0.3, 3, 0.5);
          ctx.fx.burst(chest(e), '#fff6d8', 40, { speed: 7, up: 3, life: 0.7 });
          ctx.fx.burst(chest(e), '#ffc0d8', 30, { speed: 5, up: 2, life: 1.1, gravity: -1 }); // 꽃잎이 터진다
          ctx.fx.flash(chest(e), '#fff2c8', 40, 12, 0.3);
          ctx.hit(e, 28 * ctx.power, { color: '#fff6d8' });
          ctx.sound('chime');
          return false;
        });
      });
      ctx.kick(-6); ctx.sound('chime');
      return true;
    }
    // ── 야뿌 '회전 표창': 거대한 표창이 앞으로 18m 날아가며 베고, 돌아오며 한 번 더 벤다
    case 'boomerang': {
      const star = makeGiantStar(C);
      const start = pos.clone().add(new THREE.Vector3(0, 1.3, 0));
      const out = start.clone().addScaledVector(yawDir, 18);
      // 벽에 막히면 그 앞에서 돌아온다
      for (let s = 1; s <= 18; s += 0.5) {
        const q = start.clone().addScaledVector(yawDir, s);
        if (ctx.world.insideSolid(q.x, q.y, q.z)) { out.copy(start).addScaledVector(yawDir, Math.max(2, s - 1)); break; }
      }
      const hitOut = new Set<EnemyState>(), hitBack = new Set<EnemyState>();
      let t = 0, turned = false;
      ctx.fx.add(star, 1.6, () => {});
      ctx.addEffect((dt) => {
        t += dt;
        let at: THREE.Vector3;
        if (t < 0.55) at = start.clone().lerp(out, 1 - (1 - t / 0.55) ** 2);
        else if (t < 0.7) at = out.clone();
        else {
          if (!turned) { turned = true; ctx.sound('whoosh'); }
          const home = new THREE.Vector3(p.x, p.y + 1.3, p.z);
          at = out.clone().lerp(home, Math.min(1, ((t - 0.7) / 0.55) ** 1.5));
        }
        star.position.copy(at);
        star.rotation.y += dt * 30;
        for (let k = 0; k < 6; k++) ctx.fx.emit(at.x + (Math.random() - 0.5) * 2.4, at.y + (Math.random() - 0.5) * 0.3, at.z + (Math.random() - 0.5) * 2.4, 0, 0.3, 0, new THREE.Color(Math.random() < 0.6 ? C : '#ffffff'), 0.35);
        const set = t < 0.7 ? hitOut : hitBack;
        for (const e of ctx.enemies) {
          if (!alive(e) || set.has(e) || chest(e).distanceTo(at) > 1.8 * Math.max(1, e.def.scale * 0.8)) continue;
          set.add(e);
          ctx.hit(e, 18 * ctx.power, { color: C });
          ctx.pixel('swordSlash', chest(e), { scale: 0.02, speed: 1.4 });
        }
        return t < 1.25;
      });
      ctx.kick(5); ctx.sound('shing');
      return true;
    }
    // ── 만조 '밀물': 물의 벽이 솟아올라 앞쪽 부채꼴로 밀려간다. 물벽이 닿는 순간 베이고 7m 밀려난다 (발판 끝이면 허공으로)
    case 'tide': {
      const hitSet = new Set<EnemyState>();
      const ARC = (140 * Math.PI) / 180;
      const waterColor = new THREE.Color('#4a9ae0').lerp(C, 0.35);
      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(1, 1, 1, 40, 1, true, p.yaw + Math.PI - ARC / 2, ARC),
        new THREE.MeshBasicMaterial({ color: waterColor, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }),
      );
      const crest = new THREE.Mesh(
        new THREE.CylinderGeometry(1, 1, 1, 40, 1, true, p.yaw + Math.PI - ARC / 2, ARC),
        new THREE.MeshBasicMaterial({ color: '#e8f6ff', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      const R = 9.5, T = 0.5;
      let t = 0;
      ctx.fx.add(wall, T + 0.25, () => {});
      ctx.fx.add(crest, T + 0.25, () => {});
      ctx.addEffect((dt) => {
        t += dt;
        const k = Math.min(1, t / T);
        const r = 1.5 + (R - 1.5) * (1 - (1 - k) ** 2);
        const h = 3.4 * Math.sin(Math.min(1, t / (T + 0.2)) * Math.PI) + 0.05;
        wall.scale.set(r, h, r);
        wall.position.set(p.x, p.y + h / 2, p.z);
        crest.scale.set(r * 1.01, 0.35, r * 1.01);
        crest.position.set(p.x, p.y + h, p.z);
        (wall.material as THREE.MeshBasicMaterial).opacity = 0.6 * (t > T ? Math.max(0, 1 - (t - T) / 0.25) : 1);
        // 물마루 거품
        for (let n = 0; n < 24; n++) {
          const a = p.yaw + (Math.random() - 0.5) * ARC;
          const fx = -Math.sin(a), fz = -Math.cos(a);
          ctx.fx.emit(p.x + fx * r, p.y + h * (0.7 + Math.random() * 0.4), p.z + fz * r, fx * 3, 1 + Math.random() * 2, fz * 3, new THREE.Color(Math.random() < 0.6 ? '#ffffff' : waterColor), 0.5, -9, 1);
        }
        // 물벽이 닿은 혈귀
        for (const e of near(ctx, p.x, p.y, p.z, R)) {
          if (hitSet.has(e)) continue;
          const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1;
          if ((dx * yawDir.x + dz * yawDir.z) / d < Math.cos(ARC / 2) || d > r + 0.5) continue;
          hitSet.add(e);
          ctx.pixel('splash', feet(e), { scale: 0.022, speed: 1.4 });
          ctx.hit(e, 16 * ctx.power, { push: { x: (dx / d) * 7, z: (dz / d) * 7 }, color: C });
        }
        return t < T + 0.25;
      });
      ctx.pixel('waveCrash', ahead(5), { scale: 0.045, speed: 1.5, maxLife: 2 });
      ctx.screen('flash', '#5ab0ff');
      ctx.shake(0.6); ctx.kick(10); ctx.sound('whoosh');
      return true;
    }
    // ── 모야 '작은 항아리': 작은 항아리가 포물선으로 날아가 깨진다 → 새끼 항아리 셋이 튀어나가 차례로 터진다
    case 'jarBomb': {
      const target = aimPoint(ctx, 20);
      const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
      const from = ctx.eye.clone().addScaledVector(ctx.forward, 0.8).addScaledVector(right, 0.35).add(new THREE.Vector3(0, -0.3, 0));
      const jar = makeJar(C);
      jar.scale.setScalar(0.14);
      const dist = from.distanceTo(target), T = 0.3 + dist / 45, arcH = 1.5 + dist * 0.18;
      let t = 0, landed = false;
      ctx.fx.add(jar, T + 0.05, () => {});
      const boom = (at: THREE.Vector3, r: number, dmg: number, big: boolean) => {
        for (const e of near(ctx, at.x, at.y, at.z, r)) {
          const f = 1 - flatDist(e, at.x, at.z) / (r + 1);
          const dx = e.x - at.x, dz = e.z - at.z, d = Math.hypot(dx, dz) || 1;
          ctx.hit(e, dmg * ctx.power * f, { push: { x: (dx / d) * (big ? 2.5 : 1), z: (dz / d) * (big ? 2.5 : 1) }, color: '#ffd88a' });
        }
        ctx.pixel('explosion', at, { scale: big ? 0.03 : 0.013, speed: big ? 1.8 : 2.4, maxLife: big ? 2.4 : 1.2 });
        ctx.fx.burst(at.clone().setY(at.y + 0.6), C, big ? 160 : 50, { speed: big ? 11 : 6, up: 4, life: 0.9, spread: big ? 1 : 0.4 });
        ctx.fx.burst(at.clone().setY(at.y + 0.6), '#f0e0c0', big ? 40 : 12, { speed: 7, up: 5, life: 1, gravity: -12 }); // 항아리 조각
        ctx.fx.ring(at, C, 0.4, r + 1, 0.45, 0.5);
        ctx.fx.flash(at.clone().setY(at.y + 1.5), C, big ? 120 : 40, big ? 26 : 10, 0.4);
        ctx.shake(big ? 0.7 : 0.25); ctx.sound('boom');
      };
      ctx.addEffect((dt) => {
        t += dt;
        if (!landed) {
          const k = Math.min(1, t / T);
          jar.position.copy(from).lerp(target, k).add(new THREE.Vector3(0, arcH * 4 * k * (1 - k), 0));
          jar.rotation.x += dt * 12;
          ctx.fx.emit(jar.position.x, jar.position.y, jar.position.z, 0, 0, 0, C, 0.3);
          if (k < 1) return true;
          landed = true;
          boom(target, 4.5, 40, true);
          // 새끼 항아리 셋
          for (let i = 0; i < 3; i++) {
            const a = p.yaw + Math.PI + (i - 1) * 1.6 + (Math.random() - 0.5) * 0.5;
            const to = target.clone().add(new THREE.Vector3(-Math.sin(a) * 3.2, 0, -Math.cos(a) * 3.2));
            const g = ctx.world.groundAt(to.x, to.z, target.y + 1);
            if (g > -Infinity && Math.abs(g - target.y) < 2) to.y = g;
            const mini = makeJar(C);
            mini.scale.setScalar(0.09);
            let mt = 0;
            ctx.fx.add(mini, 0.5 + i * 0.12, () => {});
            ctx.addEffect((dt2) => {
              mt += dt2;
              const k2 = Math.min(1, mt / (0.35 + i * 0.12));
              mini.position.copy(target).lerp(to, k2).add(new THREE.Vector3(0, 2.2 * 4 * k2 * (1 - k2), 0));
              mini.rotation.z += dt2 * 14;
              if (k2 < 1) return true;
              mini.visible = false;
              boom(to, 2.5, 16, false);
              return false;
            });
          }
        }
        return false;
      });
      ctx.sound('whoosh');
      return true;
    }
    // ── 야무지 '달의 호흡': 붉은 보름달이 번쩍 → 거대한 초승달 검기가 날아가고, 뒤로 작은 초승달 조각이 흩날리며 벤다
    case 'crescent': {
      const dir = yawDir.clone();
      const cur = pos.clone().add(new THREE.Vector3(0, 1.1, 0)).addScaledVector(dir, 1.5);
      const hitSet = new Set<EnemyState>();
      // 눈앞에 붉은 보름달이 번지고, 그 위로 또렷한 초승달이 떠올랐다가 사라진다
      const moon = skyMoon('#ff3a2a', 9);
      const moonAt = pos.clone().addScaledVector(dir, 8).add(new THREE.Vector3(0, 3.4, 0));
      moon.position.copy(moonAt);
      ctx.fx.add(moon, 1.1, (k) => (moon.material.opacity = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * 0.55));
      const sickle = crescentMoon(C, 7.5);
      ctx.fx.add(sickle, 1.1, (k) => {
        sickle.position.copy(moonAt).add(new THREE.Vector3(0, -0.8 + Math.min(1, k * 4) * 0.8, 0)); // 살짝 떠오른다
        sickle.material.opacity = k < 0.12 ? k / 0.12 : k < 0.6 ? 1 : (1 - k) / 0.4;
        sickle.material.rotation = -0.35 + k * 0.15;
      });
      ctx.screen('flash', '#ff3a2a');
      const crescent = (rIn: number, rOut: number, color: THREE.ColorRepresentation, sweep = 0.9) =>
        new THREE.Mesh(
          new THREE.RingGeometry(rIn, rOut, 48, 1, Math.PI * (0.5 - sweep / 2), Math.PI * sweep),
          new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
        );
      const outer = crescent(2.4, 3.6, C), inner = crescent(2.9, 3.2, '#ffffff', 0.8);
      for (const m of [outer, inner]) {
        m.rotation.set(0, p.yaw, -0.25, 'YXZ');
        ctx.fx.add(m, 0.85, (k) => {
          m.position.copy(cur).addScaledVector(dir, -1.4);
          (m.material as THREE.MeshBasicMaterial).opacity = k < 0.8 ? 1 : (1 - k) * 5;
        });
      }
      let t = 0, shard = 0;
      ctx.addEffect((dt) => {
        t += dt;
        cur.addScaledVector(dir, 30 * dt);
        for (let k = 0; k < 12; k++) ctx.fx.emit(cur.x + (Math.random() - 0.5) * 5, cur.y + (Math.random() - 0.5) * 1.6, cur.z + (Math.random() - 0.5) * 1, -dir.x * 3, Math.random(), -dir.z * 3, new THREE.Color(Math.random() < 0.5 ? '#ffffff' : C), 0.45, 0, 2);
        // 작은 초승달 조각이 흩날린다
        shard -= dt;
        if (shard <= 0) {
          shard = 0.04;
          const m = crescent(0.45 + Math.random() * 0.3, 0.75 + Math.random() * 0.4, Math.random() < 0.5 ? C : '#ffd0c0', 0.8);
          const side = new THREE.Vector3(dir.z, 0, -dir.x).multiplyScalar((Math.random() - 0.5) * 6);
          m.position.copy(cur).add(side).add(new THREE.Vector3(0, (Math.random() - 0.5) * 2.4, 0));
          m.rotation.set(Math.random() * 3, p.yaw, Math.random() * 6, 'YXZ');
          const spin = (Math.random() - 0.5) * 20;
          ctx.fx.add(m, 0.5, (k, dt2) => {
            m.rotation.z += spin * dt2;
            (m.material as THREE.MeshBasicMaterial).opacity = 1 - k;
          });
        }
        for (const e of ctx.enemies) {
          if (!alive(e) || hitSet.has(e)) continue;
          if (chest(e).distanceTo(cur) < 2.8) { hitSet.add(e); ctx.pixel('heavyCleave', chest(e), { scale: 0.024, speed: 1.3 }); ctx.hit(e, 24 * ctx.power, { color: C }); }
        }
        return t < 0.85;
      });
      ctx.kick(8); ctx.shake(0.35); ctx.sound('shing');
      return true;
    }
    // ── 다뮤 '푸른 번개': 앞쪽 가장 가까운 혈귀에게 번개가 꽂히고, 7m 안의 다음 혈귀로 최대 6번 튄다 (튈수록 약해진다)
    case 'chainLightning': {
      let first: EnemyState | null = null, bestD = Infinity;
      for (const e of ctx.enemies) {
        if (!alive(e)) continue;
        const to = chest(e).sub(ctx.eye), d = to.length();
        if (d > 16 || to.normalize().dot(ctx.forward) < 0.6) continue;
        if (d < bestD) { bestD = d; first = e; }
      }
      if (!first) return false;
      const chain: EnemyState[] = [first];
      while (chain.length < 6) {
        const last = chain[chain.length - 1];
        const next = ctx.enemies.filter((o) => alive(o) && !chain.includes(o) && chest(o).distanceTo(chest(last)) < 7).sort((a, b) => chest(a).distanceTo(chest(last)) - chest(b).distanceTo(chest(last)))[0];
        if (!next) break;
        chain.push(next);
      }
      let t = 0, i = 0;
      let from = ctx.eye.clone().addScaledVector(ctx.forward, 0.8).add(new THREE.Vector3(0.3, -0.3, 0));
      ctx.addEffect((dt) => {
        t += dt;
        while (i < chain.length && t >= i * 0.08) {
          const e = chain[i];
          const to = chest(e);
          bolt(ctx, from, to, C);
          if (alive(e)) {
            ctx.hit(e, 26 * ctx.power * 0.9 ** i, { color: '#cfe8ff' });
            if (alive(e)) e.slow = Math.max(e.slow, 1);
          }
          ctx.pixel('zapHit', to, { scale: 0.02, speed: 1.3 });
          ctx.fx.flash(to, '#9ac8ff', 40, 10, 0.2);
          from = to;
          i++;
        }
        return i < chain.length;
      });
      ctx.screen('flash', '#bcd8ff');
      ctx.shake(0.3); ctx.kick(-5); ctx.sound('shing');
      return true;
    }
    // ── 김옥독 '비파 순간이동': 비파 소리와 함께 장지문이 화면을 닫는다 → 닫힌 사이 적의 등 뒤로 → 문이 열리며 벤다 (무한성 방 바뀌는 연출)
    case 'blinkStrike': {
      let best: EnemyState | null = null, bestCos = 0.9;
      for (const e of ctx.enemies) {
        if (!alive(e)) continue;
        const to = chest(e).sub(ctx.eye), d = to.length();
        if (d > 20) continue;
        const cos = to.normalize().dot(ctx.forward);
        if (cos > bestCos && ctx.world.lineOfSight(ctx.eye.toArray() as [number, number, number], chest(e).toArray() as [number, number, number])) { best = e; bestCos = cos; }
      }
      if (!best) return false;
      const e = best;
      const from = pos.clone().setY(p.y + 1);
      ctx.screen('shoji');
      ctx.sound('biwa');
      let t = 0, moved = false;
      ctx.addEffect((dt) => {
        t += dt;
        if (!moved && t >= 0.19) {
          // 문이 닫힌 사이에 옮긴다: 적이 보는 방향의 반대쪽 1.8m (발판이 없으면 적과 나 사이)
          moved = true;
          let tx = e.x - Math.sin(e.heading) * 1.8, tz = e.z - Math.cos(e.heading) * 1.8;
          let ty = ctx.world.groundAt(tx, tz, e.y + 0.6);
          if (Math.abs(ty - e.y) > 1 || ctx.world.blockedAt(tx, tz, e.y)) {
            const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 1;
            tx = e.x + (dx / d) * 1.8; tz = e.z + (dz / d) * 1.8; ty = e.y;
          }
          p.x = tx; p.z = tz; p.y = ty; p.vy = 0;
          p.yaw = Math.atan2(-(e.x - p.x), -(e.z - p.z));
          ctx.pixel('poof', from.clone().setY(from.y - 1), { scale: 0.025 });
          ctx.fx.burst(from, C, 50, { speed: 6, up: 2, life: 0.5 });
          return true;
        }
        if (t < 0.3) return true;
        // 문이 열리며 벤다
        ctx.fx.burst(chest(e), '#103028', 60, { speed: 4, up: 1.5, life: 0.9, gravity: 1 });
        ctx.fx.ring(new THREE.Vector3(p.x, p.y, p.z), C, 0.4, 4, 0.5, 0.3);
        ctx.pixel('manaBurst', chest(e), { scale: 0.024, speed: 1.3 });
        ctx.hit(e, 60 * ctx.power, { assassinate: true, color: C });
        ctx.fx.arc(chest(e), p.yaw, 0, 0.6, 2.6, C, 0.3);
        ctx.fx.flash(chest(e), C, 50, 12, 0.3);
        ctx.kick(-8); ctx.sound('shing');
        return false;
      });
      return true;
    }
    // ── 꾸티뉴 '무한 연산' (꾸잔 전용, 특별 연출)
    //   1) 시간 정지: 24m 안의 혈귀가 1.2초 멈추고(멈춘 동안 받는 피해 1.5배) 그 뒤 2.5초 느려진다
    //   2) 앞쪽 허공에 칼날 16개가 ∞(무한) 모양으로 흐른다
    //   3) 칼날이 하나씩 날아가 꽂히고, 맞은 혈귀 옆 혈귀에게 번개처럼 번진다
    //   4) 마지막에 칼날이 모인 자리에서 붉은 폭발
    case 'infiniteBlades': {
      const R = 24, N = 16;
      const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
      const up = new THREE.Vector3(0, 1, 0);
      const inRange = () => ctx.enemies.filter((e) => alive(e) && flatDist(e, p.x, p.z) <= R && Math.abs(e.y - p.y) < 6);
      for (const e of inRange()) { e.frozen = Math.max(e.frozen, 1.2); e.slow = Math.max(e.slow, 3.7); }
      const center = () => new THREE.Vector3(p.x, p.y + 2.6, p.z).addScaledVector(yawDir, 4);
      const inf = (k: number, a = 3.2) => {
        const d = 1 + Math.sin(k) ** 2;
        return center().addScaledVector(right, (a * Math.cos(k)) / d).addScaledVector(up, (a * Math.sin(k) * Math.cos(k)) / d);
      };
      const bladeGeo = new THREE.BoxGeometry(0.07, 0.07, 1.4);
      type Blade = { m: THREE.Mesh; pos: THREE.Vector3; target: EnemyState | null; done: boolean };
      const blades: Blade[] = [];
      for (let i = 0; i < N; i++) {
        const m = new THREE.Mesh(bladeGeo, new THREE.MeshBasicMaterial({ color: i % 3 ? '#ff2a2a' : '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        const b: Blade = { m, pos: inf((i / N) * Math.PI * 2), target: null, done: false };
        blades.push(b);
        ctx.fx.add(m, 3.4, (k) => { (m.material as THREE.MeshBasicMaterial).opacity = b.done ? 0 : k > 0.92 ? (1 - k) * 12 : 1; });
      }
      const hits: THREE.Vector3[] = [];
      let t = 0, finale = false;
      const ORBIT = 0.9, GAP = 0.05, FINALE_AT = ORBIT + N * GAP + 0.35;
      ctx.addEffect((dt) => {
        t += dt;
        const targets = inRange();
        blades.forEach((b, i) => {
          if (b.done) return;
          const launchAt = ORBIT + i * GAP;
          if (t < launchAt) {
            // ∞ 모양을 따라 흐른다
            const k = (i / N) * Math.PI * 2 + t * 2.6;
            b.pos.copy(inf(k));
            b.m.lookAt(inf(k + 0.05));
            if (i % 2 === 0) ctx.fx.emit(b.pos.x, b.pos.y, b.pos.z, 0, 0, 0, new THREE.Color('#ff3030'), 0.3);
          } else {
            if (!b.target || !alive(b.target)) b.target = targets.length ? targets[i % targets.length] : null;
            const goal = b.target ? chest(b.target) : b.pos.clone().addScaledVector(yawDir, 6);
            const dir = goal.clone().sub(b.pos);
            const d = dir.length();
            b.pos.addScaledVector(dir.normalize(), Math.min(d, 48 * dt));
            b.m.lookAt(goal);
            ctx.fx.emit(b.pos.x, b.pos.y, b.pos.z, 0, 0, 0, new THREE.Color('#ff3030'), 0.22);
            if (d < 0.8 || t > launchAt + 1.2) {
              b.done = true;
              if (b.target && alive(b.target)) {
                const at = chest(b.target);
                hits.push(at);
                ctx.hit(b.target, 9 * ctx.power, { color: '#ff4040' });
                ctx.fx.burst(at, '#ff2a2a', 24, { speed: 6, life: 0.4 });
                // 옆 혈귀에게 번진다
                const next = ctx.enemies.find((o) => o !== b.target && alive(o) && chest(o).distanceTo(at) < 6);
                if (next) {
                  const to = chest(next);
                  for (let s = 0; s <= 1; s += 0.08) ctx.fx.emit(at.x + (to.x - at.x) * s, at.y + (to.y - at.y) * s + (Math.random() - 0.5) * 0.4, at.z + (to.z - at.z) * s, 0, 0, 0, new THREE.Color('#ff8080'), 0.25);
                  ctx.hit(next, 4 * ctx.power, { color: '#ff8080' });
                }
              }
            }
          }
          b.m.position.copy(b.pos);
        });
        if (!finale && t >= FINALE_AT) {
          finale = true;
          // 칼날이 꽂힌 자리들의 가운데 (없으면 앞쪽 8m)에서 붉은 폭발
          const at = hits.length ? hits.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(hits.length) : pos.clone().addScaledVector(yawDir, 8);
          at.y = ctx.world.groundAt(at.x, at.z, at.y + 1) > -Infinity ? ctx.world.groundAt(at.x, at.z, at.y + 1) : p.y;
          for (const e of near(ctx, at.x, at.y, at.z, 7)) {
            const dx = e.x - at.x, dz = e.z - at.z, d = Math.hypot(dx, dz) || 1;
            ctx.hit(e, 24 * ctx.power, { push: { x: (dx / d) * 2, z: (dz / d) * 2 }, color: '#ff2a2a' });
          }
          ctx.pixel('darkExplosion', at, { scale: 0.04, speed: 1.5, maxLife: 2.2 });
          ctx.fx.ring(at, '#ff2a2a', 0.5, 8, 0.6, 0.5);
          ctx.fx.ring(at, '#ffffff', 0.3, 5, 0.4, 0.15);
          ctx.fx.burst(at.clone().setY(at.y + 1), '#ff2a2a', 160, { speed: 12, up: 4, life: 0.9, spread: 1 });
          ctx.fx.burst(at.clone().setY(at.y + 1), '#1a0004', 80, { speed: 5, up: 3, life: 1.3, gravity: 1 });
          ctx.fx.flash(at.clone().setY(at.y + 2), '#ff2a2a', 160, 34, 0.6);
          ctx.screen('flash', '#ff2a2a');
          ctx.shake(1.0); ctx.kick(14); ctx.sound('boom');
        }
        return !finale || blades.some((b) => !b.done);
      });
      // 시작: 시간 정지 연출 (화면이 잠깐 흑백)
      ctx.screen('gray');
      ctx.pixel('timeStop', center().setY(p.y), { scale: 0.05, speed: 1.4, maxLife: 2 });
      ctx.fx.ring(pos, C, 0.5, R, 0.9, 0.08);
      ctx.fx.flash(center(), '#ff2a2a', 80, 20, 0.8);
      ctx.kick(-12); ctx.shake(0.3); ctx.sound('chime');
      return true;
    }
  }
}

/** 조준선이 벽·바닥이나 혈귀 몸에 닿는 곳 (없으면 maxDist 앞). 바닥 가까이면 바닥에 붙인다 */
function aimPoint(ctx: SkillCtx, maxDist: number) {
  const at = ctx.eye.clone();
  const bodyHit = (v: THREE.Vector3) => ctx.enemies.some((e) => alive(e) && Math.hypot(e.x - v.x, e.z - v.z) < 0.8 * e.def.scale && v.y > e.y && v.y < e.y + 2 * e.def.scale);
  for (let s = 0; s < maxDist; s += 0.4) {
    at.copy(ctx.eye).addScaledVector(ctx.forward, s);
    if (ctx.world.insideSolid(at.x, at.y, at.z) || bodyHit(at)) break;
  }
  const g = ctx.world.groundAt(at.x, at.z, at.y);
  if (g > -Infinity && at.y - g < 3) at.y = g;
  return at;
}

/** 거대한 항아리 (높이 약 4.5m): 몸통은 캐릭터 색, 금테 두 줄 */
function makeJar(color: THREE.Color) {
  const prof = [[0, 0], [0.9, 0.05], [1.3, 0.6], [1.55, 1.5], [1.35, 2.5], [0.85, 3.1], [0.72, 3.4], [0.98, 3.6], [0.98, 3.78], [0, 3.78]].map(([x, y]) => new THREE.Vector2(x * 1.2, y * 1.2));
  const body = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1, emissive: color, emissiveIntensity: 0, flatShading: true });
  const g = new THREE.Group();
  const vase = new THREE.Mesh(new THREE.LatheGeometry(prof, 14), body);
  vase.castShadow = true;
  const gold = new THREE.MeshStandardMaterial({ color: '#d9b25a', metalness: 0.8, roughness: 0.3 });
  for (const [y, r] of [[1.85, 1.86], [4.32, 1.18]]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 6, 28), gold);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    g.add(band);
  }
  g.add(vase);
  g.userData.body = body;
  return g;
}

/** 거대한 회전 표창 (지름 약 2.6m) */
function makeGiantStar(color: THREE.Color) {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#d0d6e0', metalness: 0.9, roughness: 0.25, emissive: color, emissiveIntensity: 0.6, flatShading: true });
  const blade = new THREE.OctahedronGeometry(1, 0);
  blade.scale(1.3, 0.08, 0.28);
  for (let k = 0; k < 4; k++) {
    const m = new THREE.Mesh(blade, steel);
    m.rotation.y = (k * Math.PI) / 4;
    g.add(m);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12), new THREE.MeshStandardMaterial({ color: '#1a0d0f' }));
  g.add(hub);
  return g;
}

/** 지그재그 번개 줄기 (0.25초) */
function bolt(ctx: SkillCtx, from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color) {
  const pts: THREE.Vector3[] = [];
  const n = Math.max(4, Math.ceil(from.distanceTo(to) / 0.8));
  for (let i = 0; i <= n; i++) {
    const p = from.clone().lerp(to, i / n);
    if (i > 0 && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7));
    pts.push(p);
  }
  for (const [c, w] of [['#ffffff', 0], [`#${color.getHexString()}`, 0.12]] as const) {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => p.clone().addScalar(w * (Math.random() - 0.5)))), new THREE.LineBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    ctx.fx.add(line, 0.25, (k) => ((line.material as THREE.LineBasicMaterial).opacity = 1 - k));
  }
  for (const p of pts) ctx.fx.emit(p.x, p.y, p.z, 0, 0, 0, new THREE.Color('#cfe8ff'), 0.2);
}

/** 지나간 자리에 남는 잔상 (사람 크기, 캐릭터 색) */
function afterimage(ctx: SkillCtx, at: THREE.Vector3, color: THREE.Color, life: number) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.3, 8), mat);
  body.position.y = 0.75;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), mat);
  head.position.y = 1.62;
  g.add(body, head);
  g.position.copy(at);
  ctx.fx.add(g, life, (k) => (mat.opacity = 0.55 * (1 - k)));
}

let sickleTex: THREE.Texture | null = null;
/** 또렷한 초승달 (보름달에서 어긋난 원을 도려낸 모양 + 테두리 빛) */
function crescentMoon(color: THREE.ColorRepresentation, size: number) {
  if (!sickleTex && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    g.shadowColor = 'rgba(255,255,255,0.9)';
    g.shadowBlur = 24;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(128, 128, 86, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.shadowBlur = 0;
    g.beginPath();
    g.arc(160, 108, 80, 0, Math.PI * 2);
    g.fill();
    sickleTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: sickleTex, color, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  m.scale.setScalar(size);
  return m;
}

let moonTex: THREE.Texture | null = null;
/** 하늘에 뜨는 둥근 달 (부드러운 테두리 원판) */
function skyMoon(color: THREE.ColorRepresentation, size: number) {
  if (!moonTex && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(64, 64, 20, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.62, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.35)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    moonTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, color, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  m.scale.setScalar(size);
  return m;
}

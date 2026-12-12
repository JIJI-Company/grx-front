// 한 판의 진행: 성 밖에서 시작해 층을 내려간다. 입력 → 플레이어·혈귀·검·스킬 → 화면.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Biwa } from '../audio/biwa';
import { DASH, FALL_DAMAGE, FLOOR_HEAL, NOISE, PLAYER_HP, POTION_DROP, START_AMMO } from '../config';
import { tierOf, type CharacterDef } from '../data/characters';
import { floorDef } from '../data/floors';
import type { InputState } from '../input/input';
import { seedOf } from '../records/ranking';
import { DEFAULT_SETTINGS, type Settings } from '../records/settings';
import type { Hud } from '../ui/hud';
import type { WorldUi } from '../ui/worldUi';
import { CollisionWorld } from '../world/collision';
import { generateFloor, type FloorLevel } from '../world/floorgen';
import { WorldView, type Quality } from '../world/render';
import { AshFx } from './ashFx';
import { ComboState, type ComboMove } from './combat';
import { BARKS, canAssassinate, createEnemy, damageEnemy, inSwordReach, shout, updateEnemy, vulnerability, type EnemyState } from './enemies';
import { EnemyView } from './enemyView';
import { Fx } from './fx';
import { PixelFx } from './pixelFx';
import { resolveEnemyAction } from './systems/enemyAttacks';
import { Hazards } from './systems/hazards';
import { Items } from './systems/items';
import { Projectiles } from './systems/projectiles';
import { Growth, growthBonus, xpToNext, GROWTH } from './growth';
import { eyeHeight, stepPlayer, type PlayerState } from './player';
import { castSkill, type HitOpts, type SkillCtx } from './skills';
import { SwordView } from './swordView';

export type Phase = 'title' | 'playing' | 'paused' | 'result';
export interface RunStats { timeMs: number; alerts: number; kills: number; assassinations: number; falls: number; deepest: number; skillLevel?: number }
/** win: 스스로 마쳤다 (false = 쓰러졌다). cleared: 이번 판에 자기 등급의 마지막 층을 넘었다 */
export interface RunEnd { win: boolean; cleared: boolean; stats: RunStats; character: CharacterDef }


const LOOK_SENS = 0.0022;
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const ROLL: Record<string, number> = { rightToLeft: 0.25, leftToRight: -0.25, overhead: Math.PI / 2, rising: -Math.PI / 2 + 0.3, thrust: 0 };

export class Game {
  phase: Phase = 'title';
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(75, 1, 0.1, 2000);
  private scene = new THREE.Scene();
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private world: WorldView | null = null;
  level!: FloorLevel;
  private collision!: CollisionWorld;
  enemies: EnemyState[] = [];
  private views: EnemyView[] = [];
  private effects: ((dt: number) => boolean)[] = [];
  private projectiles: Projectiles;
  private items: Items;
  private hazards: Hazards;
  /** 이번 판의 技 레벨 */
  readonly growth = new Growth();
  private clock = new THREE.Clock();
  private sword: SwordView;
  private ash: AshFx;
  private fx: Fx;
  private pixel: PixelFx;
  private combo = new ComboState('standard');

  character!: CharacterDef;
  private mapKey = '';
  player!: PlayerState;
  hp = PLAYER_HP;
  maxHp = PLAYER_HP;
  ammo = START_AMMO;
  floorIndex = 0;
  skillCd = 0;
  private dashCd = 0;
  private dashT = 0;
  private dashDir = new THREE.Vector3();
  private iframes = 0;
  private stepDist = 0;
  private lastSafe: [number, number, number] = [0, 0, 0];
  private lowest = -60;
  stats: RunStats = { timeMs: 0, alerts: 0, kills: 0, assassinations: 0, falls: 0, deepest: 0 };
  private nextShift = 22;
  private shake = 0;
  private fovKick = 0;
  private settings: Settings = { ...DEFAULT_SETTINGS };
  /** 이번 판에 자기 등급의 마지막 층을 넘었다 (다음 등급 해금). 넘어도 판은 계속된다 */
  tierCleared = false;
  /** 등급 마지막 층을 넘는 순간 (해금 처리는 main.ts) */
  onTierClear?: (ch: CharacterDef) => void;
  /** 지금 검이 닿는 혈귀 (HUD 안내용) */
  slashTarget: EnemyState | null = null;

  constructor(
    parent: HTMLElement,
    private quality: Quality,
    private input: InputState,
    private hud: Hud,
    private ui: WorldUi,
    private biwa: Biwa,
    private onEnd: (r: RunEnd) => void,
  ) {
    // 후처리(빛 번짐)를 거치면 캔버스 안티앨리어싱은 적용되지 않으므로 끈다
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality.low ? 1.25 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = quality.low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; // 폰은 가벼운 그림자
    parent.appendChild(this.renderer.domElement);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera); // 카메라에 붙은 검이 그려지도록

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.55, 0.78);
    // 빛 번짐은 흐릿한 효과라 절반 해상도로 그려도 티가 안 난다 (가장 무거운 단계)
    const setBloomSize = this.bloom.setSize.bind(this.bloom);
    this.bloom.setSize = (w, h) => setBloomSize(Math.round(w / 2), Math.round(h / 2));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.sword = new SwordView(this.camera);
    this.ash = new AshFx(this.scene);
    this.fx = new Fx(this.scene);
    this.pixel = new PixelFx(this.scene);
    this.projectiles = new Projectiles(this.scene);
    this.items = new Items(this.pixel, this.fx);
    this.hazards = new Hazards(this.scene, this.fx, this.pixel);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  // ───────── 진행 ─────────

  /** 타이틀 뒤 배경 (성 밖) */
  showBackdrop(ch: CharacterDef, mapKey: string) {
    this.character = ch;
    this.mapKey = mapKey;
    this.loadFloor(0);
    this.biwa.bgmStop();
    this.phase = 'title';
    if (!this.looping) this.loop();
  }
  private looping = false;

  startRun(ch: CharacterDef, mapKey: string) {
    this.character = ch;
    this.mapKey = mapKey;
    this.maxHp = Math.round(PLAYER_HP * ch.stats.hp);
    this.hp = this.maxHp;
    this.ammo = START_AMMO;
    this.skillCd = 0;
    this.dashCd = 0;
    this.stats = { timeMs: 0, alerts: 0, kills: 0, assassinations: 0, falls: 0, deepest: 0 };
    this.growth.reset();
    this.tierCleared = false;
    this.combo.setStyle(ch.motion);
    this.sword.setColor(ch.color);
    this.input.reset();
    this.hud.clear();
    this.loadFloor(0);
    this.phase = 'playing';
    this.biwa.open();
    this.biwa.bgmStart();
  }

  /** 마지막으로 내려갈 수 있는 층 */
  get lastFloor() {
    return tierOf(this.character.tier).maxFloor;
  }

  private loadFloor(index: number) {
    // 이전 층 정리
    this.world?.dispose();
    this.views.forEach((v) => v.dispose());
    this.projectiles.clear();
    this.hazards.clear();
    this.effects = [];
    this.fx.clear();
    this.pixel.clear();
    this.ash.clear();
    this.ui.clear();

    const def = floorDef(index);
    this.floorIndex = index;
    this.stats.deepest = Math.max(this.stats.deepest, index);
    this.level = generateFloor(seedOf(`${this.mapKey}:${index}`), def, this.character);
    this.world = new WorldView(this.scene, this.level, this.character.theme, this.quality);
    this.collision = new CollisionWorld(this.level.blocks);
    this.enemies = this.level.enemies.map((s) => createEnemy(s, def.level));
    this.views = this.enemies.map((e) => new EnemyView(this.scene, e));
    this.lowest = Math.min(...this.level.rooms.map((r) => r.y)) - 60;
    this.items.clear();
    for (const spec of this.level.items) this.items.add(spec);
    this.pixel.spawn('portal', this.level.exit, { scale: 0.06, tint: this.character.theme.shoji, extra: { width: 22, height: 44 } });

    const [x, y, z] = this.level.start;
    const [ex, , ez] = this.level.exit;
    // 시작 방에서 이어진 첫 방 쪽을 본다
    const nb = this.level.edges.find(([a, b]) => a === 0 || b === 0);
    const R = nb ? this.level.rooms[nb[0] === 0 ? nb[1] : nb[0]] : { x: ex, z: ez };
    this.player = { x, y, z, vy: 0, onGround: true, crouch: false, sprint: false, yaw: Math.atan2(-(R.x - x), -(R.z - z)), pitch: 0.05 };
    this.lastSafe = [x, y, z];
    this.nextShift = 22;
    this.combo.reset();
    this.hud.showFloor(def.name, this.isUnlockFloor ? `${def.sub} — 이 층을 넘으면 다음 등급이 열린다` : def.sub);
    this.placeCamera();
  }

  /** 이 층의 문을 넘으면 다음 등급이 열린다 */
  get isUnlockFloor() {
    return !this.tierCleared && this.floorIndex === this.lastFloor;
  }

  /** 다음 층으로. 등급 마지막 층을 넘으면 다음 등급이 열리고, 판은 그대로 계속된다 */
  private descend() {
    if (this.isUnlockFloor) {
      this.tierCleared = true;
      this.onTierClear?.(this.character);
    }
    this.gainXp(GROWTH.xpPerFloor);
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * FLOOR_HEAL);
    this.biwa.descend();
    this.hud.fade();
    this.loadFloor(this.floorIndex + 1);
  }

  pause() {
    if (this.phase === 'playing') this.phase = 'paused';
  }
  resume() {
    if (this.phase === 'paused') {
      this.input.reset();
      this.phase = 'playing';
    }
  }

  applySettings(s: Settings) {
    this.settings = { ...s };
    this.bloom.strength = s.bloom;
    this.sword.bobEnabled = s.headBob;
  }

  private resize() {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  private loop = () => {
    this.looping = true;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (this.phase === 'playing') this.update(dt);
    else if (this.phase === 'title') this.player.yaw += dt * 0.04; // 타이틀 뒤에서 천천히 둘러본다
    this.frame(dt);
    requestAnimationFrame(this.loop);
  };

  /** 그리기만 (게임 진행과 별개) */
  frame(dt: number) {
    this.placeCamera(dt);
    const moving = this.phase === 'playing' && Math.abs(this.input.forward) + Math.abs(this.input.strafe) > 0.05 && this.player.onGround;
    this.sword.update(dt, moving, this.player.sprint);
    this.ash.update(dt);
    this.fx.update(dt);
    this.pixel.update(dt);
    this.world?.animate(dt, this.camera.position, new THREE.Vector3(this.player.x, this.player.y, this.player.z));
    if (this.phase === 'playing') this.ui.update(this.enemies, this.camera, this.player);
    this.composer.render();
  }

  private placeCamera(dt = 0) {
    const p = this.player;
    this.camera.position.set(p.x, p.y + eyeHeight(p), p.z);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.6);
      const a = 0.14 * this.shake * this.settings.shake;
      this.camera.position.x += (Math.random() * 2 - 1) * a;
      this.camera.position.y += (Math.random() * 2 - 1) * a;
    }
    this.fovKick *= Math.max(0, 1 - dt * 5);
    const fov = this.settings.fov + (this.settings.skillCamera ? this.fovKick : 0);
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.rotation.set(p.pitch, p.yaw, 0);
  }

  private get forward() {
    return new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.player.pitch, this.player.yaw, 0, 'YXZ'));
  }
  private get eye() {
    const p = this.player;
    return new THREE.Vector3(p.x, p.y + eyeHeight(p), p.z);
  }

  // ───────── 한 프레임 ─────────

  update(dt: number) {
    if (this.phase === 'result') return;
    const p = this.player, ch = this.character;
    this.stats.timeMs += dt * 1000;
    this.skillCd = Math.max(0, this.skillCd - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.iframes = Math.max(0, this.iframes - dt);

    // 시점
    const [lx, ly] = this.input.takeLook();
    const sens = LOOK_SENS * this.settings.sensitivity;
    p.yaw -= lx * sens;
    p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch - ly * sens * (this.settings.invertY ? -1 : 1)));

    // 회피
    if (this.input.take('dash') && this.dashCd === 0) {
      const f = this.input.forward, s = this.input.strafe;
      const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
      this.dashDir.set(fx * (f || (s ? 0 : 1)) + rx * s, 0, fz * (f || (s ? 0 : 1)) + rz * s).normalize();
      this.dashT = DASH.time;
      this.iframes = DASH.iframes;
      this.dashCd = DASH.cooldown;
      this.biwa.swish(false);
      this.fx.burst(new THREE.Vector3(p.x, p.y + 0.6, p.z), ch.color, 24, { speed: 3, life: 0.4, gravity: 0 });
    }
    if (this.dashT > 0) {
      this.dashT -= dt;
      const step = (DASH.distance / DASH.time) * dt;
      const nx = p.x + this.dashDir.x * step, nz = p.z + this.dashDir.z * step;
      if (!this.collision.blockedAt(nx, p.z, p.y)) p.x = nx;
      if (!this.collision.blockedAt(p.x, nz, p.y)) p.z = nz;
      stepPlayer(p, { forward: 0, strafe: 0, sprint: false, crouch: false, jump: false }, this.collision, dt);
    } else {
      const ox = p.x, oz = p.z;
      stepPlayer(p, this.input, this.collision, dt, ch.stats.speed);
      // 발소리: 땅을 디디며 일정 거리마다 (웅크리면 작게, 달리면 크게)
      if (p.onGround) {
        this.stepDist += Math.hypot(p.x - ox, p.z - oz);
        const stride = p.crouch ? 1.4 : p.sprint ? 2.8 : 2.1;
        if (this.stepDist > stride) { this.stepDist = 0; this.biwa.footstep(p.crouch ? 'crouch' : p.sprint ? 'sprint' : 'walk'); }
      }
    }

    // 안전한 자리 기억 / 추락
    if (p.onGround) {
      const R = this.level.rooms.find((r) => Math.abs(p.x - r.x) < r.w / 2 - 1 && Math.abs(p.z - r.z) < r.d / 2 - 1 && Math.abs(p.y - r.y) < 0.3);
      if (R) this.lastSafe = [p.x, p.y, p.z];
    }
    if (p.y < this.lowest) {
      Object.assign(p, { x: this.lastSafe[0], y: this.lastSafe[1], z: this.lastSafe[2], vy: 0 });
      this.hp -= FALL_DAMAGE;
      this.stats.falls++;
      this.hud.say('심연으로 떨어졌다…');
      this.hud.hurt(this.settings.flashes);
    }

    // 혈귀
    const noise = p.sprint && p.onGround ? NOISE.sprint : 0;
    const target = { x: p.x, y: p.y, z: p.z, eye: eyeHeight(p), crouch: p.crouch, sprint: p.sprint, noise };
    let worst: 'patrol' | 'search' | 'alert' = 'patrol';
    this.enemies.forEach((e, i) => {
      const wasWindup = e.windup > 0;
      const { event, action } = updateEnemy(e, target, this.collision, dt);
      const dist = Math.hypot(e.x - p.x, e.z - p.z), big = e.def.scale > 1.3;
      if (event === 'alert') this.biwa.enemyVoice('alert', dist, big);
      if (!wasWindup && e.windup > 0) this.biwa.enemyVoice('windup', dist, big);
      if (event) this.hud.say(pick(BARKS[event]));
      if (event === 'alert') {
        this.stats.alerts++;
        shout(e, this.enemies, p);
      }
      if (action) resolveEnemyAction(action, {
        player: p,
        damagePlayer: (d) => this.damagePlayer(d),
        fireBolt: (from, to, d) => this.projectiles.fireBolt(from, to, d),
        lob: (from, to, r, dps, dur) => this.hazards.lob(from, to, r, dps, dur),
        fx: this.fx,
        pixel: this.pixel,
        shake: (a) => this.addShake(a),
      });
      if (e.mode === 'alert') worst = 'alert';
      else if (e.mode === 'search' && worst !== 'alert') worst = 'search';
      this.views[i].sync(e);
    });

    // 검 연계
    if (this.input.take('slash')) {
      const started = this.combo.press();
      if (started) this.onSwingStart(started);
    }
    const { hit, started } = this.combo.update(dt);
    if (started) this.onSwingStart(started);
    if (hit) this.resolveSwing(hit);

    // 표창
    if (this.input.take('throw') && this.ammo > 0) {
      this.ammo--;
      this.projectiles.throwStar(this.eye, this.forward, 14 * ch.stats.power);
    }

    // 스킬
    if (this.input.take('skill')) {
      if (this.skillCd > 0) this.hud.say(`${ch.skill.name} — ${this.skillCd.toFixed(1)}초 뒤`);
      else if (castSkill(ch.skill.kind, this.skillCtx())) {
        this.skillCd = ch.skill.cooldown * this.growth.bonus.skillCooldown;
        this.hud.skillBanner(ch.skill.name, ch.color);
      } else this.hud.say('대상이 없다.');
    }
    this.effects = this.effects.filter((f) => f(dt));

    this.projectiles.update(dt, {
      collision: this.collision,
      enemies: this.enemies,
      playerChest: new THREE.Vector3(p.x, p.y + eyeHeight(p) * 0.7, p.z),
      hitEnemy: (e, d) => this.hitEnemy(e, d),
      damagePlayer: (d) => this.damagePlayer(d),
    });
    this.hazards.update(dt, p, (d) => this.damagePlayer(d));
    this.items.update(dt, {
      player: p,
      hp: this.hp,
      maxHp: this.maxHp,
      onPick: (kind, heal) => {
        this.hp = Math.min(this.maxHp, this.hp + heal);
        this.biwa.skill('chime');
        this.hud.say(`${kind === 'bigPotion' ? '큰 회복약' : '회복약'} +${heal}`);
      },
    });

    // 비파 소리 → 성이 움직인다 (지하만)
    if (!this.level.def.outside) {
      this.nextShift -= dt;
      if (this.nextShift <= 0) {
        this.nextShift = 25 + Math.random() * 10;
        this.biwa.phrase();
        this.world?.shift();
        this.addShake(1.0);
        this.hud.say('♪ 비파 소리가 울린다… 성이 움직인다');
      }
    }

    // 검이 닿는 대상 (안내)
    this.slashTarget = null;
    let best = Infinity;
    for (const e of this.enemies) {
      if (!inSwordReach(e, p)) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < best) { best = d; this.slashTarget = e; }
    }

    // 출구
    const [ex, ey, ez] = this.level.exit;
    const dExit = Math.hypot(p.x - ex, p.z - ez);
    if (dExit < 2.6 && Math.abs(p.y - ey) < 2) this.descend();

    this.biwa.bgmTick(this.enemies.some((e) => e.mode === 'alert'));
    const boss = this.enemies.find((e) => e.kind === 'gatekeeper' && e.mode === 'alert');
    this.hp = Math.max(0, this.hp);
    this.hud.update({
      hp: this.hp, maxHp: this.maxHp, ammo: this.ammo, worst, timeMs: this.stats.timeMs, alerts: this.stats.alerts,
      exitDistance: dExit, lastFloor: this.isUnlockFloor,
      slash: !this.slashTarget ? null : canAssassinate(this.slashTarget, p) ? 'assassinate' : 'fight',
      skill: { name: ch.skill.name, level: this.growth.level, cd: this.skillCd, max: ch.skill.cooldown * this.growth.bonus.skillCooldown },
      dashReady: this.dashCd === 0,
      boss: boss ? { name: boss.def.name, hp: boss.hp, max: boss.maxHp } : null,
      flashes: this.settings.flashes,
    }, dt);

    if (this.hp <= 0) this.finish(false);
  }

  // ───────── 검 ─────────

  private onSwingStart(m: ComboMove) {
    this.sword.play(m.shape, m.dur);
    this.biwa.swish(m.dmg >= 18);
    const at = this.eye.addScaledVector(this.forward, 1.3).add(new THREE.Vector3(0, -0.25, 0));
    this.fx.arc(at, this.player.yaw, this.player.pitch * 0.6, ROLL[m.shape] ?? 0, m.reach * 0.75, this.character.color, m.dur * 0.9, m.shape === 'thrust' ? 0.5 : Math.PI * 0.85);
  }

  private resolveSwing(m: ComboMove) {
    const p = this.player;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    let any = false;
    for (const e of this.enemies) {
      if (!inSwordReach(e, p, m.reach, m.arc)) continue;
      any = true;
      this.hitEnemy(e, m.dmg * this.character.stats.power, { assassinate: true, push: { x: fx * m.push, z: fz * m.push } });
    }
    if (any) {
      this.biwa.hit(false);
      this.addShake(0.15 + m.dmg / 120);
    }
  }

  // ───────── 피해 ─────────

  /** 적에게 피해 (검·표창·스킬 공통). 들키기 전 암살이면 한 번에 쓰러뜨린다 */
  hitEnemy(e: EnemyState, dmg: number, o: HitOpts = {}) {
    if (e.mode === 'down') return;
    const unaware = e.mode !== 'alert';
    if (o.assassinate && unaware) {
      const resist = e.def.assassinResist;
      if (!resist) return this.kill(e, true);
      dmg = Math.max(dmg, e.maxHp * resist);
    }
    dmg *= vulnerability(e);
    const killed = damageEnemy(e, dmg, o.push ? { ...o.push, world: this.collision } : undefined);
    const chest = new THREE.Vector3(e.x, e.y + 1.1 * e.def.scale, e.z);
    this.ui.damage(chest, dmg, o.color ? `#${new THREE.Color(o.color).getHexString()}` : this.character.color);
    this.fx.burst(chest, o.color ?? this.character.color, 14, { speed: 4, life: 0.35 });
    this.pixel.spawn(dmg >= 30 ? 'critHit' : 'hitSpark', chest, { scale: dmg >= 30 ? 0.02 : 0.016, tint: this.character.color, flip: Math.random() < 0.5 });
    if (killed) return this.kill(e, false);
    this.biwa.enemyVoice('hurt', Math.hypot(e.x - this.player.x, e.z - this.player.z), e.def.scale > 1.3);
    if (unaware) {
      // 들키기 전에 맞으면 경계 + 비명
      this.stats.alerts++;
      shout(e, this.enemies, this.player);
      this.hud.say(pick(BARKS.alert));
    }
  }

  private kill(e: EnemyState, silent: boolean) {
    e.mode = 'down';
    e.gone = true;
    e.windup = 0;
    this.views[this.enemies.indexOf(e)]?.sync(e);
    this.ash.spawn(e.x, e.y, e.z, e.def.scale);
    // 회복약 떨어뜨리기: 문지기는 꼭 큰 회복약, 나머지는 확률로.
    // 망루 감시자는 망루 아래 바닥에, 허공으로 밀려 떨어진 혈귀는 남기지 않는다
    if (e.kind === 'gatekeeper') this.items.add({ kind: 'bigPotion', p: [e.x, e.y, e.z] });
    else if (Math.random() < POTION_DROP[e.kind]) {
      const y = this.collision.groundAt(e.x, e.z, e.kind === 'lookout' ? e.y - 2 : e.y + 0.5);
      if (y > -Infinity) this.items.add({ kind: 'potion', p: [e.x, y, e.z] });
    }
    if (e.kind === 'gatekeeper') this.pixel.spawn('darkExplosion', [e.x, e.y, e.z], { scale: 0.03, tint: this.character.color, speed: 1.4, maxLife: 2.5 });
    else this.pixel.spawn('poof', [e.x, e.y, e.z], { scale: 0.022 * e.def.scale, tint: '#7a4a44', speed: 1.3 });
    this.fx.burst(new THREE.Vector3(e.x, e.y + 1.1 * e.def.scale, e.z), this.character.color, 30, { speed: 5, up: 2, life: 0.6 });
    this.stats.kills++;
    if (silent) {
      this.stats.assassinations++;
      this.hud.say(pick(['一閃.', '…베었다.', '소리 없이 쓰러졌다.']));
    } else if (e.kind === 'gatekeeper') this.hud.say('문지기를 쓰러뜨렸다!');
    if (e.kind === 'gatekeeper') this.gainXp(GROWTH.xpPerGatekeeper);
    this.biwa.hit(true);
    this.biwa.enemyVoice('die', Math.hypot(e.x - this.player.x, e.z - this.player.z), e.def.scale > 1.3);
  }

  private damagePlayer(d: number) {
    if (this.iframes > 0) {
      this.biwa.parry();
      this.pixel.spawn('parry', this.eye.addScaledVector(this.forward, 1.6).add(new THREE.Vector3(0, -0.6, 0)), { scale: 0.012, tint: '#ffd9a0', speed: 1.5 });
      return;
    }
    this.hp -= d;
    this.biwa.hurt();
    this.addShake(0.5);
    this.hud.hurt(this.settings.flashes);
  }

  // ───────── 스킬 ─────────

  private skillCtx(): SkillCtx {
    return {
      player: this.player,
      eye: this.eye,
      forward: this.forward,
      color: new THREE.Color(this.character.color),
      power: this.character.stats.power * this.growth.bonus.skillPower,
      enemies: this.enemies,
      world: this.collision,
      fx: this.fx,
      hit: (e, dmg, o) => this.hitEnemy(e, dmg, o),
      addEffect: (f) => this.effects.push(f),
      shake: (a) => this.addShake(a),
      kick: (d) => (this.fovKick += d),
      throwStar: (dir, dmg) => this.projectiles.throwStar(this.eye, dir, dmg),
      sound: (k) => (k === 'biwa' ? this.biwa.strike() : this.biwa.skill(k)),
      screen: (kind, color) => this.hud.screen(kind, color ?? this.character.color, this.settings.flashes, this.renderer.domElement),
      pixel: (name, at, o) => { this.pixel.spawn(name, at, { tint: this.character.color, ...o }); },
    };
  }

  /** 경험 → 技 레벨업: 최대 체력도 오르고 오른 만큼 채운다 */
  private gainXp(n: number) {
    const up = this.growth.gain(n);
    if (!up) return;
    const before = this.maxHp;
    this.maxHp = Math.round(PLAYER_HP * this.character.stats.hp * this.growth.bonus.maxHp);
    this.hp += this.maxHp - before;
    const b = growthBonus(up);
    this.hud.skillBanner(`技 Lv.${up}`, this.character.color);
    this.hud.say(`${this.character.skill.name} 강화 — 피해 +${Math.round((b.skillPower - 1) * 100)}%, 재사용 -${Math.round((1 - b.skillCooldown) * 100)}%`);
    this.fx.ring(new THREE.Vector3(this.player.x, this.player.y, this.player.z), this.character.color, 0.5, 5, 0.6);
    this.biwa.skill('chime');
  }

  /** 다음 레벨까지 남은 경험 (HUD) */
  get xpToNext() {
    return xpToNext(this.growth.xp);
  }

  private addShake(a: number) {
    this.shake = Math.min(1.5, this.shake + a);
  }

  private finish(win: boolean) {
    if (this.phase === 'result') return; // 한 판은 한 번만 끝난다
    this.phase = 'result';
    this.biwa.bgmStop();
    if (win) this.biwa.win();
    else this.biwa.lose();
    this.onEnd({ win, cleared: this.tierCleared, stats: { ...this.stats, skillLevel: this.growth.level }, character: this.character });
  }

  /** 멈춤 화면의 '기록하고 마치기' */
  endRun() {
    if (this.phase === 'playing' || this.phase === 'paused') this.finish(true);
  }

  /** 자동 점검용 */
  teleport(x: number, y: number, z: number) {
    Object.assign(this.player, { x, y, z, vy: 0, onGround: true });
  }
}

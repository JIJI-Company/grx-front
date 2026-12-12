// 플레이 중 화면 표시: 체력·감지·출구 거리·시간·표창·스킬 재사용·문지기 체력·대사·층 배너
import { formatTime } from '../records/ranking';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export interface HudState {
  hp: number;
  maxHp: number;
  ammo: number;
  worst: 'patrol' | 'search' | 'alert';
  timeMs: number;
  alerts: number;
  exitDistance: number;
  /** 이 층의 문을 넘으면 다음 등급이 열린다 */
  lastFloor: boolean;
  /** 검이 닿는 혈귀: 들키기 전이면 암살, 경계 중이면 정면 싸움 */
  slash: 'assassinate' | 'fight' | null;
  skill: { name: string; level: number; cd: number; max: number };
  dashReady: boolean;
  boss: { name: string; hp: number; max: number } | null;
  /** 설정: 붉은 테두리·번쩍임 */
  flashes: boolean;
}

export class Hud {
  private hp = $('hp');
  private hpText = $('hpText');
  private eye = $('eye');
  private eyeText = $('eyeText');
  private dist = $('dist');
  private floor = $('floor');
  private time = $('time');
  private ammo = $('ammoN');
  private log = $('log');
  private vignette = $('vignette');
  private hurtEl = $('hurt');
  private banner = $('banner');
  private fader = $('fader');
  private prompt = $('prompt');
  private promptText = $('promptText');
  private slashBtn = $('btnSlash');
  private skillEl = $('skill');
  private skillName = $('skillName');
  private skillFill = $('skillFill');
  private skillBtn = $('btnSkill');
  private dashBtn = $('btnDash');
  private bossEl = $('boss');
  private bossName = $('bossName');
  private bossFill = $('bossFill');
  private skillBig = $('skillBig');
  private flashEl = $('flash');
  private shojiEl = $('shoji');
  private slashShown: HudState['slash'] = null;
  private bannerTimer = 0;
  private t = 0;
  private floorName = '';

  update(s: HudState, dt: number) {
    this.t += dt;
    this.hp.style.width = `${(Math.max(0, s.hp) / s.maxHp) * 100}%`;
    this.hpText.textContent = `${Math.ceil(Math.max(0, s.hp))} / ${s.maxHp}`;
    this.ammo.textContent = String(s.ammo);
    const label = s.worst === 'alert' ? 'ALERT' : s.worst === 'search' ? 'SEARCHING' : 'HIDDEN';
    if (this.eyeText.textContent !== label) {
      this.eyeText.textContent = label;
      this.eye.dataset.state = s.worst;
    }
    this.vignette.style.opacity = s.flashes && s.worst === 'alert' ? String(0.3 + 0.12 * Math.sin(this.t * 8)) : '0';
    this.dist.textContent = `${s.lastFloor ? '해금 문' : '내려가는 문'}까지 ${Math.round(s.exitDistance)} m`;
    this.floor.textContent = this.floorName;
    this.time.textContent = `${formatTime(s.timeMs)}${s.alerts ? ` · 발각 ${s.alerts}` : ''}`;

    if (s.slash !== this.slashShown) {
      this.slashShown = s.slash;
      this.prompt.classList.toggle('on', !!s.slash);
      this.prompt.dataset.kind = s.slash ?? '';
      this.promptText.textContent = s.slash === 'fight' ? '베기' : '암살';
      this.slashBtn.classList.toggle('ready', !!s.slash);
    }

    const ready = s.skill.cd <= 0;
    const lv = `技 Lv.${s.skill.level}`;
    this.skillName.textContent = ready ? `E · ${s.skill.name} · ${lv}` : `${s.skill.name} ${s.skill.cd.toFixed(1)} · ${lv}`;
    this.skillFill.style.width = `${(1 - s.skill.cd / s.skill.max) * 100}%`;
    this.skillEl.classList.toggle('ready', ready);
    this.skillBtn.classList.toggle('ready', ready);
    this.skillBtn.style.setProperty('--cd', `${(s.skill.cd / s.skill.max) * 360}deg`);
    this.dashBtn.classList.toggle('cooling', !s.dashReady);

    this.bossEl.classList.toggle('on', !!s.boss);
    if (s.boss) {
      this.bossName.textContent = s.boss.name;
      this.bossFill.style.width = `${(s.boss.hp / s.boss.max) * 100}%`;
    }
  }

  say(text: string) {
    const d = document.createElement('div');
    d.textContent = text;
    this.log.appendChild(d);
    while (this.log.children.length > 3) this.log.firstChild!.remove();
    setTimeout(() => d.remove(), 3400);
  }

  showFloor(name: string, sub: string) {
    this.floorName = name;
    this.banner.innerHTML = `<b>${name}</b><span>${sub}</span>`;
    this.banner.classList.add('on');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.banner.classList.remove('on'), 2800);
  }

  /** 스킬 이름을 크게 잠깐 */
  skillBanner(name: string, color: string) {
    this.skillBig.textContent = name;
    this.skillBig.style.color = color;
    this.skillBig.classList.remove('on');
    void this.skillBig.offsetWidth; // 애니메이션 다시 시작
    this.skillBig.classList.add('on');
  }

  hurt(flashes: boolean) {
    if (!flashes) return;
    this.hurtEl.classList.remove('on');
    void this.hurtEl.offsetWidth;
    this.hurtEl.classList.add('on');
  }

  /** 스킬 화면 연출. flash·gray는 설정의 '번쩍임'을 끄면 나오지 않는다 */
  screen(kind: 'flash' | 'shoji' | 'gray', color: string, flashes: boolean, canvas: HTMLElement) {
    if (kind === 'shoji') return this.replay(this.shojiEl);
    if (!flashes) return;
    if (kind === 'flash') {
      this.flashEl.style.background = color;
      this.replay(this.flashEl);
    } else {
      // 시간 정지: 잠깐 흑백 (붉은 것만 남은 듯 살짝 붉게)
      canvas.style.transition = 'filter .15s';
      canvas.style.filter = 'grayscale(.85) contrast(1.15) sepia(.25) hue-rotate(-20deg)';
      clearTimeout(this.grayTimer);
      this.grayTimer = window.setTimeout(() => (canvas.style.filter = ''), 1200);
    }
  }
  private grayTimer = 0;
  private replay(el: HTMLElement) {
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }

  /** 층을 내려갈 때 검게 닫혔다 열린다 */
  fade() {
    this.fader.classList.remove('on');
    void this.fader.offsetWidth;
    this.fader.classList.add('on');
  }

  clear() {
    this.log.replaceChildren();
    this.banner.classList.remove('on');
    this.vignette.style.opacity = '0';
    this.slashShown = null;
    this.prompt.classList.remove('on');
    this.slashBtn.classList.remove('ready');
    this.bossEl.classList.remove('on');
  }
}

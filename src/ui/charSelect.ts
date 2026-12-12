// 캐릭터 고르기: 등급별 멤버 목록 + 고른 멤버의 석상 미리보기·스킬·모션·능력치. 잠긴 등급은 실루엣으로.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CHARACTERS, TIERS, tierOf, type CharacterDef, type TierDef } from '../data/characters';
import { floorDef } from '../data/floors';
import type { ProgressStore } from '../records/progress';

const MOTION_LABEL = { swift: '빠른 4연격', standard: '기본 3연격', heavy: '묵직한 2연격' } as const;

export class CharSelect {
  private selected: CharacterDef;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  private model: THREE.Object3D | null = null;
  private cache = new Map<string, Promise<THREE.Object3D>>();
  private loader = new GLTFLoader();
  private running = false;
  private light: THREE.PointLight;

  constructor(private root: HTMLElement, private progress: ProgressStore, private onChange: (c: CharacterDef) => void) {
    const last = CHARACTERS.find((c) => c.id === progress.value.lastCharacter);
    this.selected = last && progress.isUnlocked(last.tier) ? last : CHARACTERS[0];
    this.camera.position.set(0, 0.2, 7);
    this.scene.add(new THREE.HemisphereLight('#ffd0a0', '#200808', 1.4));
    const key = new THREE.DirectionalLight('#ffffff', 1.6);
    key.position.set(2, 3, 4);
    this.light = new THREE.PointLight('#ff6a3a', 20, 10);
    this.light.position.set(-2, 1, 2);
    this.scene.add(key, this.light);
  }

  get character() {
    return this.selected;
  }

  render() {
    const p = this.progress;
    const list = this.root.querySelector<HTMLElement>('.chars')!;
    list.innerHTML = TIERS.map((t) => {
      const open = p.isUnlocked(t.id);
      const members = CHARACTERS.filter((c) => c.tier === t.id);
      return `<div class="tier ${open ? '' : 'locked'}">
        <div class="tier-name"><b>${t.emblem}</b>${t.name}<small>${open ? (t.maxFloor === Infinity ? '끝없는 심층' : `해금 문: ${floorDef(t.maxFloor).name}`) : unlockText(t)}</small></div>
        <div class="tier-members">${members.map((c) => `<button class="char ${c.id === this.selected.id ? 'on' : ''}" data-id="${c.id}" style="--c:${c.color}" ${open ? '' : 'disabled'}><i></i>${c.name}</button>`).join('')}</div>
      </div>`;
    }).join('');
    list.querySelectorAll<HTMLButtonElement>('.char').forEach((b) => b.addEventListener('click', () => this.select(b.dataset.id!)));
    this.renderDetail();
    this.ensureRenderer();
    void this.showModel();
  }

  private select(id: string) {
    const c = CHARACTERS.find((x) => x.id === id);
    if (!c || !this.progress.isUnlocked(c.tier)) return;
    this.selected = c;
    this.progress.setLast(c.id);
    this.root.querySelectorAll('.char').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.id === id));
    this.renderDetail();
    void this.showModel();
    this.onChange(c);
  }

  private renderDetail() {
    const c = this.selected, t = tierOf(c.tier);
    const deepest = this.progress.value.deepest[c.id];
    const stat = (label: string, v: number) => `<div class="stat"><span>${label}</span><i style="width:${Math.min(100, v * 66)}%"></i></div>`;
    this.root.querySelector<HTMLElement>('.detail')!.innerHTML = `
      <div class="who" style="--c:${c.color}"><b>${c.name}</b><span>${t.emblem} ${t.name}</span></div>
      <p class="blurb">${c.blurb}</p>
      <div class="skillbox" style="--c:${c.color}"><b>技 ${c.skill.name}</b><span>${c.skill.desc} (재사용 ${c.skill.cooldown}초)</span></div>
      <div class="motion">검: ${MOTION_LABEL[c.motion]}</div>
      ${stat('체력', c.stats.hp)}${stat('위력', c.stats.power)}${stat('속도', c.stats.speed)}
      <div class="best">${deepest !== undefined ? `최고 기록: ${floorDef(deepest).name}` : '아직 기록 없음'}</div>`;
    this.light.color.set(c.color);
  }

  private ensureRenderer() {
    if (this.renderer) return;
    const canvas = this.root.querySelector<HTMLCanvasElement>('.preview canvas')!;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    } catch {
      return; // 미리보기 없이도 고를 수 있다
    }
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.setActive(true);
  }

  private tick = () => {
    if (!this.running || !this.renderer) return;
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const pr = this.renderer.getPixelRatio();
    if (w && h && (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr))) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    if (this.model) this.model.rotation.y += 0.01;
    if (w && h) this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.tick);
  };

  /** 타이틀 화면이 닫혀 있을 때는 미리보기를 멈춘다 */
  setActive(on: boolean) {
    if (on && !this.running && this.renderer) {
      this.running = true;
      this.tick();
    }
    if (!on) this.running = false;
  }

  private async showModel() {
    const c = this.selected;
    const emblem = this.root.querySelector<HTMLElement>('.preview .emblem')!;
    if (this.model) { this.scene.remove(this.model); this.model = null; }
    if (!c.model) {
      emblem.textContent = tierOf(c.tier).emblem;
      emblem.style.color = c.color;
      emblem.hidden = false;
      return;
    }
    emblem.hidden = true;
    let p = this.cache.get(c.model);
    if (!p) {
      p = this.loader.loadAsync(`assets/statues/${c.model}.glb`).then((g) => {
        const m = g.scene;
        const box = new THREE.Box3().setFromObject(m);
        const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
        m.position.sub(center);
        const wrap = new THREE.Group();
        wrap.add(m);
        wrap.scale.setScalar(3.2 / Math.max(size.y, 0.001));
        return wrap;
      });
      this.cache.set(c.model, p);
    }
    try {
      const m = await p;
      if (this.selected !== c) return;
      this.model = m;
      this.scene.add(m);
    } catch {
      emblem.textContent = tierOf(c.tier).emblem;
      emblem.hidden = false;
    }
  }
}

function unlockText(t: TierDef) {
  const i = TIERS.indexOf(t);
  const prev = TIERS[i - 1];
  return prev ? `🔒 ${prev.name}${euro(prev.name)} ${floorDef(prev.maxFloor).name}을 깨면 열림` : '';
}

/** 받침이 있으면 '으로', 없거나 ㄹ 받침이면 '로' (항아리로, 하현으로) */
function euro(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '로';
  const jong = code % 28;
  return jong === 0 || jong === 8 ? '로' : '으로';
}

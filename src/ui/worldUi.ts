// 3D 위치에 붙는 글자: 혈귀 머리 위 체력바, 떠오르는 피해 숫자. DOM으로 그려 또렷하게 보인다.
import * as THREE from 'three';
import type { EnemyState } from '../game/enemies';

const SHOW_RANGE = 40;
const tmp = new THREE.Vector3();

interface Num { el: HTMLDivElement; pos: THREE.Vector3; t: number }

export class WorldUi {
  private bars = new Map<EnemyState, HTMLDivElement>();
  private nums: Num[] = [];

  constructor(private root: HTMLElement) {}

  /** 매 프레임: 다쳤거나 싸우는 중인 혈귀만 체력바를 보인다 */
  update(enemies: EnemyState[], cam: THREE.PerspectiveCamera, p: { x: number; z: number }) {
    const w = innerWidth, h = innerHeight;
    const seen = new Set<EnemyState>();
    for (const e of enemies) {
      if (e.mode === 'down' || e.gone) continue;
      if (e.hp >= e.maxHp && e.mode !== 'alert') continue;
      if (Math.hypot(e.x - p.x, e.z - p.z) > SHOW_RANGE) continue;
      tmp.set(e.x, e.y + 2.6 * e.def.scale, e.z).project(cam);
      if (tmp.z > 1 || Math.abs(tmp.x) > 1.1 || Math.abs(tmp.y) > 1.1) continue;
      seen.add(e);
      let el = this.bars.get(e);
      if (!el) {
        el = document.createElement('div');
        el.className = 'ebar';
        el.innerHTML = '<i></i>';
        this.root.appendChild(el);
        this.bars.set(e, el);
      }
      el.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * w}px, ${(-tmp.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
      el.classList.toggle('boss', e.kind === 'gatekeeper');
      el.classList.toggle('windup', e.windup > 0);
      (el.firstChild as HTMLElement).style.width = `${(e.hp / e.maxHp) * 100}%`;
    }
    for (const [e, el] of this.bars) if (!seen.has(e)) { el.remove(); this.bars.delete(e); }

    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i];
      n.t += 1 / 60;
      n.pos.y += 0.02;
      tmp.copy(n.pos).project(cam);
      if (n.t > 0.8 || tmp.z > 1) { n.el.remove(); this.nums.splice(i, 1); continue; }
      n.el.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * w}px, ${(-tmp.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`;
      n.el.style.opacity = String(1 - n.t / 0.8);
    }
  }

  /** 피해 숫자 */
  damage(at: THREE.Vector3, amount: number, color: string) {
    const el = document.createElement('div');
    el.className = 'dmg';
    el.textContent = String(Math.round(amount));
    el.style.color = color;
    if (amount >= 30) el.classList.add('big');
    this.root.appendChild(el);
    this.nums.push({ el, pos: at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.3, 0)), t: 0 });
  }

  clear() {
    this.bars.forEach((el) => el.remove());
    this.bars.clear();
    this.nums.forEach((n) => n.el.remove());
    this.nums = [];
  }
}

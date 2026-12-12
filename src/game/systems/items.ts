// 회복약: 떠서 흔들리다가 가까이 오면 줍는다. 체력이 가득이면 남겨 둔다.
import * as THREE from 'three';
import { ITEM_HEAL, type ItemKind, type ItemSpec } from '../../world/items';
import type { Fx } from '../fx';
import type { PixelFx } from '../pixelFx';

interface Item { spec: ItemSpec; view: { stop(): void; move(p: THREE.Vector3): void } | null; taken: boolean; phase: number }

export interface ItemEnv {
  player: { x: number; y: number; z: number };
  hp: number;
  maxHp: number;
  /** 주웠을 때: 회복량을 받아 체력을 올리고 소리·안내를 낸다 */
  onPick(kind: ItemKind, heal: number): void;
}

const COLOR: Record<ItemKind, string> = { potion: '#ff3a4a', bigPotion: '#ffc840' };

export class Items {
  private list: Item[] = [];
  constructor(private pixel: PixelFx, private fx: Fx) {}

  add(spec: ItemSpec) {
    const view = this.pixel.spawn('potion', spec.p, { scale: spec.kind === 'bigPotion' ? 0.022 : 0.016, tint: COLOR[spec.kind] });
    this.list.push({ spec, view, taken: false, phase: Math.random() * 6 });
  }

  update(dt: number, env: ItemEnv) {
    const p = env.player;
    for (const it of this.list) {
      if (it.taken) continue;
      it.phase += dt;
      const [x, y, z] = it.spec.p;
      it.view?.move(new THREE.Vector3(x, y + 0.35 + Math.sin(it.phase * 2.2) * 0.12, z));
      if (Math.hypot(p.x - x, p.z - z) > 1.5 || Math.abs(p.y - y) > 1.8 || env.hp >= env.maxHp) continue;
      it.taken = true;
      it.view?.stop();
      const at = new THREE.Vector3(x, y + 0.5, z);
      this.pixel.spawn('collectBurst', at, { scale: 0.02, tint: COLOR[it.spec.kind] });
      this.fx.burst(at, '#ff6a7a', 30, { speed: 3, up: 3, life: 0.6, gravity: 1 });
      env.onPick(it.spec.kind, Math.round(env.maxHp * ITEM_HEAL[it.spec.kind]));
    }
  }

  /** 자동 점검용 */
  get all(): readonly Item[] {
    return this.list;
  }

  clear() {
    this.list = [];
  }
}

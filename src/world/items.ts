// 맵에 놓는 물건 (지금은 회복약). 방 가장자리·길가에서 막히지 않고 설 수 있는 자리를 골라 놓는다.
import type { Rng } from '../util/rng';
import { CollisionWorld, type V3 } from './collision';
import type { FloorLevel, Room } from './floorgen';

export type ItemKind = 'potion' | 'bigPotion';
export interface ItemSpec { kind: ItemKind; p: V3 }

/** 회복량 (최대 체력 비율) */
export const ITEM_HEAL: Record<ItemKind, number> = { potion: 0.35, bigPotion: 0.6 };

/** rooms 중 count곳에 회복약을 하나씩 놓는다. 방마다 길가·가장자리 후보 자리 중 비어 있는 곳 */
export function placePotions(L: FloorLevel, rooms: Room[], count: number, r: Rng) {
  const world = new CollisionWorld(L.blocks);
  const pool = [...rooms];
  for (let n = 0; n < count && pool.length; ) {
    const R = pool.splice(Math.floor(r() * pool.length), 1)[0];
    const ex = Math.max(1, R.w / 2 - 2.5), ez = Math.max(1, R.d / 2 - 2.5);
    const spots: [number, number][] = [[ex, 0], [-ex, 0], [0, ez], [0, -ez], [ex, ez], [-ex, -ez], [ex, -ez], [-ex, ez], [0, 0]];
    // 후보 순서를 섞어 매번 같은 구석에만 놓이지 않게
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    for (const [dx, dz] of spots) {
      const x = R.x + dx, z = R.z + dz;
      const g = world.groundAt(x, z, R.y + 0.5);
      if (Math.abs(g - R.y) > 0.3 || world.blockedAt(x, z, R.y)) continue;
      L.items.push({ kind: 'potion', p: [x, R.y, z] });
      n++;
      break;
    }
  }
}

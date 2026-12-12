// 해금·진행도: 어떤 등급이 열렸는지, 캐릭터별 최고 기록. 브라우저에만 저장한다.
import { CHARACTERS, TIERS, nextTier, tierOf, type TierId } from '../data/characters';
import { readJson, safeStorage, writeJson, type KV } from '../util/storage';

export interface Progress {
  unlocked: TierId[];
  /** 캐릭터별 가장 깊이 내려간 층 */
  deepest: Record<string, number>;
  lastCharacter: string;
}

const DEFAULT: Progress = { unlocked: ['new'], deepest: {}, lastCharacter: CHARACTERS[0].id };

export class ProgressStore {
  private p: Progress;
  constructor(private readonly key: string, private readonly kv: KV | null = safeStorage()) {
    const saved = readJson<Partial<Progress>>(kv, key);
    this.p = {
      unlocked: saved?.unlocked?.filter((t) => TIERS.some((x) => x.id === t)) ?? [...DEFAULT.unlocked],
      deepest: saved?.deepest ?? {},
      lastCharacter: saved?.lastCharacter ?? DEFAULT.lastCharacter,
    };
    if (!this.p.unlocked.includes('new')) this.p.unlocked.unshift('new');
  }

  get value(): Readonly<Progress> {
    return this.p;
  }

  isUnlocked(tier: TierId) {
    return this.p.unlocked.includes(tier);
  }

  /** 모든 등급을 연다 (주소에 ?unlockAll) */
  unlockAll() {
    this.p.unlocked = TIERS.map((t) => t.id);
    this.save();
  }

  setLast(characterId: string) {
    this.p.lastCharacter = characterId;
    this.save();
  }

  /**
   * 한 판이 끝났을 때. 자기 등급의 마지막 층을 깨면 다음 등급이 열린다.
   * 반환: 새로 열린 등급 (없으면 null)
   */
  record(characterId: string, tier: TierId, deepestFloor: number, cleared: boolean): TierId | null {
    this.p.deepest[characterId] = Math.max(this.p.deepest[characterId] ?? -1, deepestFloor);
    let opened: TierId | null = null;
    const next = nextTier(tier);
    if (cleared && deepestFloor >= tierOf(tier).maxFloor && next && !this.isUnlocked(next.id)) {
      this.p.unlocked.push(next.id);
      opened = next.id;
    }
    this.save();
    return opened;
  }

  private save() {
    writeJson(this.kv, this.key, this.p);
  }
}

// 오늘의 맵 랭킹: 하루 동안 모두 같은 맵, 날짜마다 따로 순위를 매긴다. 지금은 브라우저에만 저장한다.
// 서버로 옮길 때는 RankingStore를 구현한 클래스만 새로 만들어 main.ts에서 바꿔 끼운다.
import { ALERT_PENALTY_MS } from '../config';
import { readJson, safeStorage, writeJson, type KV } from '../util/storage';

export interface RunRecord {
  name: string;
  characterId: string;
  /** 가장 깊이 내려간 층 번호 (floors.ts) */
  floor: number;
  /** 자기 등급의 마지막 층까지 깼는가 */
  cleared: boolean;
  timeMs: number;
  alerts: number;
  kills: number;
  assassinations: number;
  at: string;
}

/** 같은 층이면 걸린 시간(+발각 벌점)이 짧을수록 위 */
export const scoreOf = (r: RunRecord) => r.timeMs + r.alerts * ALERT_PENALTY_MS;
export const compareRuns = (a: RunRecord, b: RunRecord) =>
  b.floor - a.floor || Number(b.cleared) - Number(a.cleared) || scoreOf(a) - scoreOf(b) || a.at.localeCompare(b.at);

export interface RankingStore {
  list(day: string): Promise<RunRecord[]>;
  /** 저장하고 몇 위인지 돌려준다 (순위 밖이면 null) */
  add(day: string, r: RunRecord): Promise<{ rank: number | null; list: RunRecord[] }>;
}

export class LocalRankingStore implements RankingStore {
  private memory = new Map<string, RunRecord[]>();
  constructor(private readonly prefix: string, private readonly limit = 20, private readonly kv: KV | null = safeStorage()) {}

  async list(day: string): Promise<RunRecord[]> {
    const saved = readJson<unknown>(this.kv, `${this.prefix}.${day}`);
    if (Array.isArray(saved)) return saved.filter(isRecord).sort(compareRuns).slice(0, this.limit);
    return [...(this.memory.get(day) ?? [])];
  }

  async add(day: string, rec: RunRecord) {
    const list = [...(await this.list(day)), rec].sort(compareRuns).slice(0, this.limit);
    this.memory.set(day, list);
    writeJson(this.kv, `${this.prefix}.${day}`, list);
    const i = list.indexOf(rec);
    return { rank: i >= 0 ? i + 1 : null, list };
  }
}

function isRecord(x: unknown): x is RunRecord {
  const r = x as RunRecord;
  return !!r && typeof r.name === 'string' && typeof r.floor === 'number' && typeof r.timeMs === 'number' && typeof r.at === 'string';
}

/** 오늘(사용자 시각 기준) 날짜 키 YYYY-MM-DD */
export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 날짜 문자열 → 맵 시드 */
export function seedOf(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const formatTime = (ms: number) => {
  const s = Math.max(0, ms) / 1000;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
};

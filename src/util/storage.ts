// localStorage가 막힌 환경(사생활 보호 창 등)에서도 게임은 돌아가야 한다: 실패하면 조용히 넘긴다.
export type KV = Pick<Storage, 'getItem' | 'setItem'>;

export function safeStorage(): KV | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readJson<T>(kv: KV | null, key: string): T | null {
  try {
    const raw = kv?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeJson(kv: KV | null, key: string, value: unknown) {
  try {
    kv?.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장 실패는 무시 */
  }
}

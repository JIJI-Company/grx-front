/** 셔플한 재생 순서. 끝까지 돌면 새로 섞은 한 바퀴를 뒤에 이어 붙인다 (이전 곡으로 계속 되돌아갈 수 있다) */
export interface BgmQueue {
  order: string[];
  index: number;
}

const NO_FAILED: ReadonlySet<string> = new Set();

function shuffle(ids: string[]): string[] {
  const result = [...ids];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function createQueue(ids: string[]): BgmQueue {
  return { order: shuffle([...new Set(ids)]), index: 0 };
}

export function currentTrack(queue: BgmQueue): string {
  return queue.order[queue.index];
}

/** 다음 곡. failed(재생할 수 없는 곡)는 건너뛴다. 재생할 수 있는 곡이 하나도 없으면 null */
export function nextTrack(queue: BgmQueue, failed = NO_FAILED): BgmQueue | null {
  const { order, index } = queue;
  const ahead = order.findIndex((id, i) => i > index && !failed.has(id));
  if (ahead !== -1) return { order, index: ahead };

  const playable = [...new Set(order)].filter((id) => !failed.has(id));
  if (playable.length === 0) return null;

  const round = shuffle(playable);
  // 바퀴가 바뀌는 곳에서 같은 곡이 두 번 이어지지 않게 첫 곡을 맨 뒤로 보낸다
  const lastPlayed = order.filter((id) => !failed.has(id)).pop();
  if (round.length > 1 && round[0] === lastPlayed) round.push(round.shift()!);
  return { order: [...order, ...round], index: order.length };
}

/** 이전 곡. 더 앞이 없으면 지금 곡 그대로 (처음부터 다시 재생된다) */
export function previousTrack(queue: BgmQueue, failed = NO_FAILED): BgmQueue {
  for (let i = queue.index - 1; i >= 0; i -= 1) {
    if (!failed.has(queue.order[i])) return { order: queue.order, index: i };
  }
  return queue;
}

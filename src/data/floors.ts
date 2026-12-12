// 층 구성: 성 밖 → 성 입구 → 지하 1층 → 지하 2층 → … (깊을수록 넓고 적이 강하다)

export interface FloorDef {
  index: number;
  name: string;
  sub: string;
  /** 성 밖 두 층은 땅 위, 지하부터는 허공에 떠 있다 */
  outside: boolean;
  /** 방 개수 */
  rooms: number;
  /** 적 강화 단계 (체력·공격력 배율 계산용) */
  level: number;
}

export function floorDef(index: number): FloorDef {
  if (index === 0) return { index, name: '성 밖', sub: '달빛 아래의 바깥 뜰', outside: true, rooms: 6, level: 0 };
  if (index === 1) return { index, name: '성 입구', sub: '닫힌 대문 너머', outside: true, rooms: 7, level: 1 };
  const b = index - 1;
  return { index, name: `지하 ${b}층`, sub: b === 1 ? '무한성의 시작' : b <= 3 ? '깊어지는 회랑' : '끝없는 심층', outside: false, rooms: Math.min(16, 7 + b * 2), level: index };
}

/** 적 배율: 깊을수록 체력·공격력이 오른다 */
export const enemyScale = (level: number) => ({ hp: 1 + 0.35 * level, dmg: 1 + 0.22 * level });

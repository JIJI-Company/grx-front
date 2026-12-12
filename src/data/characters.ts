// 캐릭터 = 꾸한성 멤버 한 명. 등급(항아리 → 하현 → 상현 → 꾸잔)이 높을수록 더 깊은 층까지 내려간다.
// 멤버마다 자기 성(분위기·적 구성), 전용 스킬, 공격 모션이 다르다. 내용 수정은 이 파일만 고친다.
import type { EnemyKind } from '../game/enemies';

export type TierId = 'new' | 'lower' | 'upper' | 'master';

export interface TierDef {
  id: TierId;
  name: string;
  /** 등급 문양 */
  emblem: string;
  /** 이 등급으로 내려갈 수 있는 가장 깊은 층 번호 (floors.ts). Infinity = 끝없이 */
  maxFloor: number;
}

export const TIERS: readonly TierDef[] = [
  { id: 'new', name: '항아리', emblem: '壺', maxFloor: 2 },
  { id: 'lower', name: '하현', emblem: '下', maxFloor: 3 },
  { id: 'upper', name: '상현', emblem: '上', maxFloor: 4 },
  { id: 'master', name: '꾸잔', emblem: '無', maxFloor: Infinity },
];
export const tierOf = (id: TierId) => TIERS.find((t) => t.id === id)!;
export const nextTier = (id: TierId): TierDef | null => TIERS[TIERS.findIndex((t) => t.id === id) + 1] ?? null;

export type SkillKind =
  | 'infiniteBlades' | 'crescent' | 'chainLightning' | 'blinkStrike' | 'goldDash'
  | 'giantJar' | 'moonBeams' | 'boomerang' | 'tide' | 'jarBomb';

/** swift = 빠른 4연격, standard = 3연격, heavy = 느리고 넓은 2연격 */
export type MotionStyle = 'swift' | 'standard' | 'heavy';

export interface CastleTheme {
  sky: [string, string, string];
  fog: string;
  fogDensity: number;
  hemi: string;
  moon: string;
  walls: string[];
  roofs: string[];
  shoji: string;
  lacquer: string;
  /** 허공 장식 밀도 0~1 */
  decor: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  tier: TierId;
  color: string;
  /** 한 줄 소개 */
  blurb: string;
  skill: { kind: SkillKind; name: string; desc: string; cooldown: number };
  motion: MotionStyle;
  stats: { hp: number; speed: number; power: number };
  theme: CastleTheme;
  /** 이 성에 나오는 적 비율 (층이 깊어지면 minFloor 조건에 맞는 것만) */
  enemyMix: Partial<Record<EnemyKind, number>>;
  /** 캐릭터 고르기 화면의 석상 모델 (없으면 문양) */
  model?: string;
}

const WOOD = ['#3b1d10', '#4a2614', '#2e160c', '#55301a'];
const DARK_ROOF = ['#1d1a22', '#2a1712', '#3a130e', '#24161a'];

/** 멤버 색으로 성 분위기를 만든다 (안개·달·장지문 불빛에 색이 스민다) */
function themeFrom(color: string, o: Partial<CastleTheme> = {}): CastleTheme {
  return {
    sky: ['#050102', mix(color, '#120404', 0.75), '#0e0302'],
    fog: mix(color, '#140604', 0.82),
    fogDensity: 0.0065,
    hemi: mix(color, '#ffb070', 0.45),
    moon: mix(color, '#ff6a3a', 0.4),
    walls: WOOD,
    roofs: DARK_ROOF,
    shoji: mix(color, '#ff9a4a', 0.35),
    lacquer: '#6e1a10',
    decor: 0.8,
    ...o,
  };
}

// 등급·색·칭호는 운영 DB(/api/members, 2026-11-28 조회) 기준. 스킬은 칭호·색에 맞춰 나눴다.
export const CHARACTERS: readonly CharacterDef[] = [
  // ── 항아리 (DB 등급 new) — 처음부터 고를 수 있다
  {
    id: 'moya', name: '모야', tier: 'new', color: '#FCE17E', model: 'moya',
    blurb: '작은 항아리. 던진 항아리가 연쇄로 터진다.',
    skill: { kind: 'jarBomb', name: '작은 항아리', desc: '바라보는 곳(20m 안)에 항아리를 던진다. 깨지면 크게 터지고, 새끼 항아리 셋이 튀어나가 또 터진다.', cooldown: 8 },
    motion: 'standard', stats: { hp: 1, speed: 1, power: 1 },
    theme: themeFrom('#FCE17E', { shoji: '#ffd88a' }),
    enemyMix: { grunt: 5, archer: 2, brute: 1 },
  },
  // ── 하현
  {
    id: 'yamuza', name: '야무지', tier: 'lower', color: '#FF0000', model: 'yamuza',
    blurb: '달의 호흡. 초승달 검기가 앞을 쓸어버린다.',
    skill: { kind: 'crescent', name: '달의 호흡', desc: '붉은 보름달이 번쩍이고, 거대한 초승달 검기와 초승달 조각들이 25m를 쓸어버린다.', cooldown: 9 },
    motion: 'standard', stats: { hp: 1.2, speed: 1.03, power: 1.15 },
    theme: themeFrom('#FF0000', { fog: '#1c0404', hemi: '#ff7a6a', moon: '#ff3a2a' }),
    enemyMix: { grunt: 3, archer: 3, brute: 2, shade: 1 },
  },
  {
    id: 'manjo', name: '만조', tier: 'lower', color: '#3C455C', model: 'manjo',
    blurb: '[海] 밀물로 적을 밀어 허공에 떨군다.',
    skill: { kind: 'tide', name: '밀물', desc: '물의 벽이 솟아 앞으로 밀려간다. 닿은 적을 베며 7m 밀쳐내고, 발판 끝이면 허공으로 떨어뜨린다.', cooldown: 8 },
    motion: 'heavy', stats: { hp: 1.3, speed: 0.98, power: 1.15 },
    theme: themeFrom('#3C455C', { fog: '#060a14', hemi: '#7f9ac8', moon: '#5a7ab0', shoji: '#8ab0e0' }),
    enemyMix: { grunt: 3, brute: 3, archer: 1, shade: 1 },
  },
  {
    id: 'okdok', name: '김옥독', tier: 'lower', color: '#9CD5C2', model: 'okdok',
    blurb: '옥키메. 비파 소리와 함께 적의 등 뒤로 자리를 옮긴다.',
    skill: { kind: 'blinkStrike', name: '비파 순간이동', desc: '비파 소리와 함께 장지문이 닫혔다 열리면 바라보는 적(20m 안)의 등 뒤에 있다. 눈치채기 전이면 암살.', cooldown: 6 },
    motion: 'swift', stats: { hp: 1.15, speed: 1.05, power: 1.15 },
    theme: themeFrom('#9CD5C2', { fog: '#06120e', hemi: '#a8e0cc', moon: '#7fd0b4', shoji: '#b8f0dc' }),
    enemyMix: { grunt: 3, archer: 3, brute: 1, shade: 2 },
  },
  {
    id: 'damu', name: '다뮤', tier: 'lower', color: '#2E5A88', model: 'damu',
    blurb: '푸른 번개가 적에서 적으로 튄다.',
    skill: { kind: 'chainLightning', name: '푸른 번개', desc: '앞쪽 혈귀에게 번개를 꽂고, 7m 안의 다음 혈귀로 최대 6번 튄다. 맞은 적은 잠깐 느려진다.', cooldown: 8 },
    motion: 'standard', stats: { hp: 1.2, speed: 1.02, power: 1.15 },
    theme: themeFrom('#2E5A88', { fog: '#060c16', hemi: '#7fa8e0', moon: '#4a7ac0', shoji: '#9ac0f0' }),
    enemyMix: { grunt: 3, archer: 2, brute: 2, shade: 1 },
  },
  // ── 상현
  {
    id: 'nanana', name: '난워니', tier: 'upper', color: '#FFFF00', model: 'nanana',
    blurb: '노란 번개처럼 꿰뚫고 지나간다.',
    skill: { kind: 'goldDash', name: '황금 일섬', desc: '번쩍하는 순간 10m를 지나간다. 한 박자 뒤 지나온 길의 적이 베인다. 눈치채기 전이면 암살.', cooldown: 6 },
    motion: 'swift', stats: { hp: 1.3, speed: 1.08, power: 1.3 },
    theme: themeFrom('#FFFF00', { fog: '#141204', hemi: '#fff08a', moon: '#ffe040', shoji: '#fff0a0' }),
    enemyMix: { grunt: 2, archer: 3, brute: 2, shade: 3 },
  },
  {
    id: 'yappu', name: '야뿌', tier: 'upper', color: '#6E93D1', model: 'yappu',
    blurb: '거대한 표창을 던져 갔다가 돌아오게 한다.',
    skill: { kind: 'boomerang', name: '회전 표창', desc: '거대한 표창이 앞으로 18m 날아가며 베고, 돌아오면서 한 번 더 벤다.', cooldown: 7 },
    motion: 'swift', stats: { hp: 1.25, speed: 1.1, power: 1.3 },
    theme: themeFrom('#6E93D1', { fog: '#080c18', hemi: '#a0b8ff', moon: '#7a9cff', shoji: '#b0c8ff' }),
    enemyMix: { grunt: 3, archer: 3, brute: 2, shade: 2 },
  },
  {
    id: 'yuntami', name: '윤타미', tier: 'upper', color: '#B8256A', model: 'yuntami',
    blurb: '하늘에서 거대한 항아리를 떨어뜨린다.',
    skill: { kind: 'giantJar', name: '큰 항아리', desc: '바라보는 곳(18m 안)에 거대한 항아리가 떨어져 꽂힌다. 9m 안의 적을 빨아들여 가두고(받는 피해 1.5배), 금이 가며 터진다.', cooldown: 11 },
    motion: 'heavy', stats: { hp: 1.4, speed: 1.02, power: 1.35 },
    theme: themeFrom('#B8256A', { fog: '#180610', hemi: '#ff8ac0', moon: '#e04a90', shoji: '#ffa0d0' }),
    enemyMix: { grunt: 2, archer: 2, brute: 3, shade: 3 },
  },
  {
    id: 'tsuki', name: '하루노츠키', tier: 'upper', color: '#C9CAD1', model: 'tsuki',
    blurb: '봄달. 달빛을 떨어뜨려 멀리 있는 적을 친다.',
    skill: { kind: 'moonBeams', name: '봄달', desc: '하늘에 봄밤의 달을 띄우고 벚꽃을 흩날린다. 18m 안의 적 다섯에게 달빛 기둥이 내리꽂힌다.', cooldown: 9 },
    motion: 'standard', stats: { hp: 1.3, speed: 1.05, power: 1.35 },
    theme: themeFrom('#C9CAD1', { fog: '#0c0b10', moon: '#f2ecd0', hemi: '#d8d2c0' }),
    enemyMix: { grunt: 2, archer: 3, brute: 2, shade: 3 },
  },
  // ── 꾸잔
  {
    id: 'gguu', name: '꾸티뉴', tier: 'master', color: '#CC0033', model: 'gguu',
    blurb: '무한성의 주인. 시간을 멈추고 무한의 칼날을 부린다.',
    skill: { kind: 'infiniteBlades', name: '무한 연산', desc: '시간을 멈추고(묶인 적 피해 1.5배) 칼날 16개를 ∞ 모양으로 불러 차례로 꽂는다. 옆 적에게 번지고, 마지막에 붉은 폭발.', cooldown: 14 },
    motion: 'heavy', stats: { hp: 1.5, speed: 1.05, power: 1.5 },
    theme: themeFrom('#CC0033', { fog: '#1c0204', hemi: '#ff5a5a', moon: '#ff2a2a', shoji: '#ff6a4a', lacquer: '#4a0406', decor: 1 }),
    enemyMix: { grunt: 2, archer: 2, brute: 3, shade: 3 },
  },
];

export const characterById = (id: string) => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];

/** 두 색 섞기: t = 0이면 a, 1이면 b */
export function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (p: number, s: number) => (p >> s) & 255;
  const c = (s: number) => Math.round(ch(pa, s) * (1 - t) + ch(pb, s) * t);
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`;
}

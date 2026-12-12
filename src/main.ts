// 시작점: 화면 전환(타이틀·캐릭터 고르기 → 플레이 → 결과)과 모듈 연결만 한다.
import { Biwa } from './audio/biwa';
import { NAME_KEY, PROGRESS_KEY, RANKING_KEY, SETTINGS_KEY } from './config';
import { characterById, TIERS, type TierId } from './data/characters';
import { floorDef } from './data/floors';
import { Game, type RunEnd } from './game/Game';
import { InputState, isTouchDevice } from './input/input';
import { bindKeyboardMouse } from './input/keyboard';
import { bindTouch } from './input/touch';
import { ProgressStore } from './records/progress';
import { formatTime, LocalRankingStore, scoreOf, todayKey, type RankingStore, type RunRecord } from './records/ranking';
import { SettingsStore } from './records/settings';
import './style.css';
import { CharSelect } from './ui/charSelect';
import { Hud } from './ui/hud';
import { mountSettings } from './ui/settingsPanel';
import { WorldUi } from './ui/worldUi';
import { readJson, safeStorage, writeJson } from './util/storage';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const touch = isTouchDevice();
document.body.dataset.touch = touch ? '1' : '0';

const ranking: RankingStore = new LocalRankingStore(RANKING_KEY);
const progress = new ProgressStore(PROGRESS_KEY);
// 주소 뒤에 ?unlockAll 을 붙여 열면 모든 멤버(등급)가 열린다 (이 브라우저에 저장)
if (new URLSearchParams(location.search).has('unlockAll')) progress.unlockAll();
const settings = new SettingsStore(SETTINGS_KEY);
const biwa = new Biwa();
const input = new InputState();
const hud = new Hud();
const worldUi = new WorldUi($('worldUi'));
const game = new Game($('app'), { low: touch }, input, hud, worldUi, biwa, onEnd);
const canvas = game.renderer.domElement;
const today = todayKey();
$('todayLabel').textContent = today;

settings.onChange((s) => {
  game.applySettings(s);
  biwa.setVolumes(s);
});
mountSettings($('settings'), settings);

const charSelect = new CharSelect($('charSelect'), progress, (c) => game.showBackdrop(c, today));
game.showBackdrop(charSelect.character, today);
charSelect.render();

const setPhase = () => {
  document.body.dataset.phase = game.phase;
  charSelect.setActive(game.phase === 'title');
};
setPhase();

// ── 모달 (설정·조작 안내)
document.querySelectorAll<HTMLElement>('[data-open]').forEach((b) => b.addEventListener('click', () => $(b.dataset.open!).classList.add('on')));
document.querySelectorAll<HTMLElement>('.modal').forEach((m) => {
  m.addEventListener('click', (e) => {
    if (e.target === m || (e.target as HTMLElement).closest('[data-close]')) m.classList.remove('on');
  });
});
const closeModals = () => document.querySelectorAll('.modal.on').forEach((m) => m.classList.remove('on'));

// ── 이름
const kv = safeStorage();
const nameInput = $<HTMLInputElement>('name');
nameInput.value = readJson<string>(kv, NAME_KEY) ?? '';
const playerName = () => nameInput.value.trim().slice(0, 12) || '이름 없는 닌자';

// ── 랭킹 표
function renderRanking(el: HTMLElement, list: RunRecord[], me?: RunRecord, limit = 10) {
  const head = `<h2>오늘의 순위 · ${today}</h2>`;
  if (!list.length) {
    el.innerHTML = `${head}<p class="empty">아직 기록이 없어요. 첫 번째 닌자가 되어 보세요.</p>`;
    return;
  }
  const rows = list
    .slice(0, limit)
    .map((r, i) => {
      const c = characterById(r.characterId);
      return `<tr class="${r === me ? 'me' : ''}"><td>${i + 1}</td><td>${escapeHtml(r.name)}</td><td style="color:${c.color}">${c.name}</td><td>${floorDef(r.floor).name}${r.cleared ? ' ✓' : ''}</td><td class="num">${formatTime(scoreOf(r))}</td></tr>`;
    })
    .join('');
  el.innerHTML = `${head}<table>${rows}</table>`;
}
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const refreshTitle = async () => {
  renderRanking($('titleRanking'), await ranking.list(today), undefined, 5);
  charSelect.render();
};
void refreshTitle();

// ── 시작
let mode: 'daily' | 'practice' = 'daily';
let mapKey = today;
async function begin() {
  closeModals();
  biwa.init(); // 사용자 입력 안에서 오디오를 연다
  writeJson(kv, NAME_KEY, playerName());
  mode = (document.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.value as typeof mode) ?? 'daily';
  mapKey = mode === 'daily' ? today : `practice-${Date.now()}`;
  openedThisRun = null;
  game.startRun(charSelect.character, mapKey);
  setPhase();
  if (touch) {
    touchCtl.reset();
    try {
      await document.documentElement.requestFullscreen?.();
      await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
    } catch {
      /* 지원 안 하면 그대로 */
    }
  } else lockPointer();
}
function lockPointer() {
  try {
    const r = canvas.requestPointerLock() as unknown;
    if (r instanceof Promise) r.catch(() => {});
  } catch {
    /* 클릭하면 다시 잠근다 */
  }
}
$('startForm').addEventListener('submit', (e) => {
  e.preventDefault();
  void begin();
});

// ── 일시정지
function pause() {
  if (game.phase !== 'playing') return;
  game.pause();
  setPhase();
}
function resume() {
  closeModals();
  game.resume();
  setPhase();
  if (!touch) lockPointer();
}
function toTitle() {
  closeModals();
  game.showBackdrop(charSelect.character, today);
  setPhase();
  void refreshTitle();
}
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas) pause(); // Esc로 잠금이 풀리면 멈춤
});
canvas.addEventListener('click', () => {
  if (game.phase === 'playing' && !touch && document.pointerLockElement !== canvas) lockPointer();
});
document.addEventListener('visibilitychange', () => document.hidden && pause());
$('btnResume').addEventListener('click', resume);
$('btnQuit').addEventListener('click', toTitle);
$('btnEndRun').addEventListener('click', () => {
  closeModals();
  game.endRun();
});
$('btnPause').addEventListener('click', pause);

// ── 입력
bindKeyboardMouse(input, canvas, () => game.phase === 'playing', (code) => {
  if (code === 'KeyM') hud.say(biwa.toggle() ? '소리 끔' : '소리 켬');
  if (code === 'KeyP' && game.phase === 'playing') {
    document.exitPointerLock();
    pause();
  }
  if (code === 'Escape') closeModals();
});
const touchCtl = bindTouch(input, $('touch'), () => game.phase === 'playing');

// ── 판 도중: 등급 마지막 층을 넘으면 그 자리에서 다음 등급이 열리고 판은 계속된다
let openedThisRun: TierId | null = null;
game.onTierClear = (ch) => {
  const opened = progress.record(ch.id, ch.tier, game.floorIndex, true);
  if (!opened) return;
  openedThisRun = opened;
  const t = TIERS.find((x) => x.id === opened)!;
  hud.skillBanner(`${t.emblem} ${t.name} 해금!`, '#ffd9a0');
  hud.say(`${t.name} 등급이 열렸다. 계속 내려갈 수 있다.`);
};

// ── 결과
async function onEnd({ win, cleared, stats, character }: RunEnd) {
  setPhase();
  worldUi.clear();
  if (document.pointerLockElement) document.exitPointerLock();
  progress.record(character.id, character.tier, stats.deepest, cleared);
  const where = floorDef(stats.deepest).name;
  $('resultTitle').textContent = win ? '잠입 종료' : '쓰러졌다';
  $('resultText').textContent = win ? `${character.name} — ${where}까지 내려갔다.` : `${character.name} — ${where}에서 혈귀에게 쓰러졌다.`;
  const nextT = openedThisRun ? TIERS.find((t) => t.id === openedThisRun)! : null;
  $('unlockText').textContent = nextT ? `新 ${nextT.emblem} ${nextT.name} 등급이 열렸다!` : '';
  openedThisRun = null;
  $('resultStats').innerHTML = [
    ['시간', formatTime(stats.timeMs)],
    ['도달', floorDef(stats.deepest).name],
    ['技', `Lv.${stats.skillLevel ?? 1}`],
    ['발각', `${stats.alerts}회`],
    ['처치', `${stats.kills}`],
    ['암살', `${stats.assassinations}`],
    ['추락', `${stats.falls}`],
  ]
    .map(([k, v]) => `<div>${k}<b>${v}</b></div>`)
    .join('');
  if (mode !== 'daily') {
    $('resultRanking').innerHTML = '<p class="empty">연습 판은 순위에 남지 않아요.</p>';
    return;
  }
  const rec: RunRecord = {
    name: playerName(), characterId: character.id, floor: stats.deepest, cleared,
    timeMs: Math.round(stats.timeMs), alerts: stats.alerts, kills: stats.kills, assassinations: stats.assassinations, at: new Date().toISOString(),
  };
  const { rank, list } = await ranking.add(today, rec);
  if (rank) $('resultText').textContent += ` 오늘 ${rank}위.`;
  renderRanking($('resultRanking'), list, rec);
}
$('btnRetry').addEventListener('click', () => void begin());
$('btnHome').addEventListener('click', toTitle);

// 자동 점검용 (개발 서버에서만)
if (import.meta.env.DEV) Object.assign(window, { __game: { game, input, progress, settings, ranking, charSelect } });

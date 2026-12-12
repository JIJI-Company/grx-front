// 설정 창: 멀미 줄이기 / 조작 / 소리. 값은 바로 적용되고 브라우저에 저장된다.
import { COMFORT_PRESET, type Settings, type SettingsStore } from '../records/settings';

type Field =
  | { key: keyof Settings; label: string; kind: 'range'; min: number; max: number; step: number; fmt: (v: number) => string; /** 로그 눈금: 낮은 값 쪽을 세밀하게 */ log?: boolean }
  | { key: keyof Settings; label: string; kind: 'toggle'; hint?: string };

const pct = (v: number) => `${Math.round(v * 100)}%`;

const GROUPS: { title: string; fields: Field[] }[] = [
  {
    title: '멀미 줄이기',
    fields: [
      { key: 'shake', label: '화면 흔들림', kind: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
      { key: 'headBob', label: '걸을 때 출렁임', kind: 'toggle' },
      { key: 'skillCamera', label: '스킬 쓸 때 화면 당김', kind: 'toggle' },
      { key: 'fov', label: '시야각', kind: 'range', min: 60, max: 100, step: 1, fmt: (v) => `${v}°` },
      { key: 'bloom', label: '빛 번짐', kind: 'range', min: 0, max: 1.2, step: 0.05, fmt: pct },
      { key: 'flashes', label: '붉은 테두리·피격 번쩍임', kind: 'toggle' },
    ],
  },
  {
    title: '조작',
    fields: [
      { key: 'sensitivity', label: '감도 (마우스·터치)', kind: 'range', min: 0.05, max: 3, step: 0.01, fmt: (v) => `${v.toFixed(2)}×`, log: true },
      { key: 'invertY', label: '상하 반전', kind: 'toggle' },
    ],
  },
  {
    title: '소리',
    fields: [
      { key: 'volume', label: '전체 음량', kind: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
      { key: 'sfx', label: '효과음 (칼·스킬)', kind: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
      { key: 'music', label: '음악·비파', kind: 'range', min: 0, max: 1, step: 0.05, fmt: pct },
    ],
  },
];

export function mountSettings(root: HTMLElement, store: SettingsStore) {
  const body = root.querySelector<HTMLElement>('.settings-body')!;
  body.innerHTML = GROUPS.map((g) => `<fieldset><legend>${g.title}</legend>${g.fields.map((f) => (f.kind === 'range'
    ? `<label class="row"><span>${f.label}</span><input type="range" data-key="${f.key}" min="${f.log ? Math.log(f.min) : f.min}" max="${f.log ? Math.log(f.max) : f.max}" step="${f.log ? 'any' : f.step}" /><output data-out="${f.key}"></output></label>`
    : `<label class="row"><span>${f.label}</span><input type="checkbox" data-key="${f.key}" /><i class="switch"></i></label>`)).join('')}</fieldset>`).join('');

  const fields = GROUPS.flatMap((g) => g.fields);
  const sync = (s: Settings) => {
    for (const f of fields) {
      const input = body.querySelector<HTMLInputElement>(`[data-key="${f.key}"]`)!;
      if (f.kind === 'range') {
        input.value = String(f.log ? Math.log(s[f.key] as number) : s[f.key]);
        body.querySelector<HTMLOutputElement>(`[data-out="${f.key}"]`)!.textContent = f.fmt(s[f.key] as number);
      } else input.checked = s[f.key] as boolean;
    }
  };
  body.addEventListener('input', (e) => {
    const input = e.target as HTMLInputElement;
    const f = fields.find((x) => x.key === input.dataset.key);
    if (!f) return;
    const v = f.kind === 'range' && f.log ? Math.round(Math.exp(Number(input.value)) / f.step) * f.step : Number(input.value);
    store.update({ [f.key]: f.kind === 'range' ? v : input.checked } as Partial<Settings>);
  });
  root.querySelector('#btnComfort')!.addEventListener('click', () => store.update(COMFORT_PRESET));
  root.querySelector('#btnResetSettings')!.addEventListener('click', () => store.reset());
  store.onChange(sync);
}

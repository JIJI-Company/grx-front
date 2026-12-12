// 소리: 비파 연출은 assets/sfx/biwa.mp3 (사용자가 넣은 참고 클립 1초)를 쓰고, 못 불러오면 합성 '띵'으로 대신한다.
// ※ biwa.mp3는 원작 애니 음원이다. 공개 배포 전에 저작권을 다시 판단할 것.
// 칼·폭발 같은 효과음은 잡음을 걸러 합성한다.
// 음량: 전체 → (비파 연출 | 효과음) 두 갈래로 나눠 설정에서 따로 조절한다.

// '띵' 높이: 기본·높음·낮음
const DING = 246.94, DING_HIGH = 329.63, DING_LOW = 164.81;

/** 배경 현 음: E2 F2 A2 B2 C3 E3 */
const BGM_SCALE = [82.4, 87.3, 110, 123.5, 130.8, 164.8];

export class Biwa {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  /** 비파 줄 소리 입구 (잔향 포함) */
  private input: AudioNode | null = null;
  private bufs = new Map<number, AudioBuffer>();
  private noise: AudioBuffer | null = null;
  /** 비파 클립 (불러오기 전·실패 시 null → 합성 '띵') */
  private sample: AudioBuffer | null = null;
  private _muted = false;
  private vol = { volume: 0.5, sfx: 0.8, music: 0.5 };

  get muted() {
    return this._muted;
  }

  /** 사용자 입력(클릭·터치) 안에서 불러야 소리가 난다 */
  init() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.master.connect(ctx.destination);
    this.applyVolumes();

    const len = ctx.sampleRate * 3, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.18; // 비파가 너무 커서 크게 낮춤
    const dry = ctx.createGain(); dry.gain.value = 0.25;
    const body = ctx.createBiquadFilter(); // 쨍한 2.6kHz 근처를 살린다
    body.type = 'peaking'; body.frequency.value = 2600; body.Q.value = 1.2; body.gain.value = 2;
    body.connect(dry); body.connect(verb); verb.connect(wet); dry.connect(this.musicBus); wet.connect(this.musicBus);
    this.input = body;
    const nl = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, nl, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    [DING, DING_HIGH, DING_LOW].forEach((f) => this.buffer(f)); // 첫 소리가 늦지 않게
    void this.loadSample(ctx);
  }

  private async loadSample(ctx: AudioContext) {
    try {
      const res = await fetch('assets/sfx/biwa.mp3');
      if (!res.ok) return;
      const data = await res.arrayBuffer();
      this.sample = await new Promise<AudioBuffer>((ok, fail) => ctx.decodeAudioData(data, ok, fail));
    } catch {
      /* 합성 소리로 대신한다 */
    }
  }

  /** 비파 클립 재생. rate < 1이면 낮고 느리게 */
  private playSample(t: number, rate = 1, gain = 1) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.sample;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.musicBus!);
    src.start(t);
  }

  /** 클립이 있으면 클립, 없으면 합성 '띵' */
  private cue(rate: number, fallback: number) {
    const t = this.now;
    if (t === null) return;
    if (this.sample) this.playSample(t, rate);
    else this.pluck(fallback, t, 0.8);
  }

  setVolumes(v: { volume: number; sfx: number; music: number }) {
    this.vol = { ...v };
    this.applyVolumes();
  }

  toggle() {
    this._muted = !this._muted;
    this.applyVolumes();
    return this._muted;
  }

  private applyVolumes() {
    if (!this.master || !this.musicBus || !this.sfxBus) return;
    this.master.gain.value = this._muted ? 0 : this.vol.volume;
    this.musicBus.gain.value = this.vol.music;
    this.sfxBus.gain.value = this.vol.sfx;
  }

  private buffer(freq: number) {
    const ctx = this.ctx!;
    const hit = this.bufs.get(freq);
    if (hit) return hit;
    // 맑게: 찌그러뜨림 없이, 2초 안에 사라지게 (기타처럼 길게 울리지 않게)
    const sr = ctx.sampleRate, n = Math.floor(sr * 2), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    const N = Math.round(sr / freq), line = new Float32Array(N);
    for (let i = 0; i < N; i++) line[i] = Math.random() * 2 - 1;
    let idx = 0, peak = 0;
    for (let i = 0; i < n; i++) {
      const cur = line[idx], next = line[(idx + 1) % N];
      line[idx] = 0.993 * 0.5 * (cur + next);
      idx = (idx + 1) % N;
      d[i] = cur;
      peak = Math.max(peak, Math.abs(cur));
    }
    for (let i = 0; i < n; i++) d[i] /= peak || 1;
    this.bufs.set(freq, buf);
    return buf;
  }

  private pluck(freq: number, t: number, gain = 0.7, out: AudioNode = this.input!) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.buffer(freq);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.setTargetAtTime(0, t + 0.6, 0.35);
    src.connect(g); g.connect(out);
    src.start(t); src.stop(t + 2);
  }

  /** 걸러낸 잡음 한 번: 칼바람·타격·폭발의 재료 */
  private noiseHit(t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, q: number, peak: number, out: AudioNode) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  private tone(t: number, freq: number, dur: number, peak: number, type: OscillatorType = 'triangle', to?: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxBus!);
    o.start(t); o.stop(t + dur + 0.05);
  }

  private get now() {
    return this.ctx && this.input ? this.ctx.currentTime + 0.02 : null;
  }

  // ── 비파 연출 (비파 음량)
  /** 시작·층 진입 */
  open() {
    this.cue(1, DING);
  }
  /** 스킬 연출용 비파 한 번 (김옥독 비파 순간이동) */
  strike() {
    this.cue(1.06, DING_HIGH);
  }
  /** 성이 움직일 때 */
  phrase() {
    this.cue(1, DING);
  }
  /** 다음 층으로 내려갈 때 (조금 낮게) */
  descend() {
    this.cue(0.89, DING_LOW);
  }
  /** 잠입 성공 (조금 높게) */
  win() {
    this.cue(1.12, DING_HIGH);
  }
  /** 쓰러짐 (낮게) */
  lose() {
    this.cue(0.8, DING_LOW);
  }

  // ── 효과음 (효과음 음량)
  /** 칼바람 '쉭' (heavy면 더 낮고 길다) */
  swish(heavy = false) {
    const t = this.now; if (t === null) return;
    this.noiseHit(t, heavy ? 0.32 : 0.22, 'bandpass', heavy ? 3200 : 5200, heavy ? 700 : 1200, 2.5, heavy ? 0.7 : 0.5, this.sfxBus!);
  }
  /** 베었을 때: 묵직한 타격 + 쇳소리 */
  hit(kill = false) {
    const t = this.now; if (t === null) return;
    this.noiseHit(t, 0.12, 'lowpass', 1800, 200, 0.7, 0.9, this.sfxBus!);
    this.tone(t, kill ? 2650 : 1900, kill ? 0.45 : 0.18, 0.1);
  }
  /** 내가 맞았을 때 */
  hurt() {
    const t = this.now; if (t === null) return;
    this.noiseHit(t, 0.18, 'lowpass', 900, 120, 0.8, 0.9, this.sfxBus!);
    this.tone(t, 140, 0.25, 0.25, 'sine', 70);
  }
  /** 쳐냈을 때 (회피·무적 중 공격) */
  parry() {
    const t = this.now; if (t === null) return;
    this.tone(t, 3100, 0.3, 0.12);
  }
  skill(kind: 'boom' | 'shing' | 'whoosh' | 'chime' | 'ice') {
    const t = this.now; if (t === null) return;
    const out = this.sfxBus!;
    if (kind === 'boom') { this.noiseHit(t, 0.9, 'lowpass', 1200, 60, 0.6, 1, out); this.tone(t, 90, 0.8, 0.5, 'sine', 35); }
    else if (kind === 'shing') { this.noiseHit(t, 0.35, 'highpass', 4000, 2500, 0.8, 0.5, out); this.tone(t + 0.03, 2400, 0.6, 0.12); this.tone(t + 0.03, 3600, 0.5, 0.06); }
    else if (kind === 'whoosh') this.noiseHit(t, 0.6, 'bandpass', 600, 3000, 1.2, 0.7, out);
    else if (kind === 'chime') { [1320, 1760, 2640].forEach((f, i) => this.tone(t + i * 0.06, f, 0.9, 0.08, 'sine')); }
    else { this.noiseHit(t, 0.7, 'highpass', 6000, 3000, 0.6, 0.4, out); [2093, 2637].forEach((f) => this.tone(t, f, 1.2, 0.05, 'sine')); }
  }

  // ── 배경음 (비파·음악 음량): 가끔 띄엄띄엄 울리는 낮은 현(일본 음계). 들키면 북소리가 더해진다
  private bgm: { gain: GainNode; drum: GainNode; nodes: AudioScheduledSourceNode[]; nextBeat: number; beat: number; nextNote: number; tension: number } | null = null;

  bgmStart() {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || this.bgm) return;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 3);
    gain.connect(this.musicBus);
    const drum = ctx.createGain();
    drum.gain.value = 0;
    drum.connect(this.musicBus);
    this.bgm = { gain, drum, nodes: [], nextBeat: ctx.currentTime + 0.5, beat: 0, nextNote: ctx.currentTime + 2, tension: 0 };
  }

  bgmStop() {
    const ctx = this.ctx, B = this.bgm;
    if (!ctx || !B) return;
    const t = ctx.currentTime;
    B.gain.gain.cancelScheduledValues(t);
    B.gain.gain.setValueAtTime(B.gain.gain.value, t);
    B.gain.gain.linearRampToValueAtTime(0, t + 1.2);
    B.drum.gain.linearRampToValueAtTime(0, t + 0.6);
    B.nodes.forEach((n) => n.stop(t + 1.3));
    this.bgm = null;
  }

  /** 매 프레임: 들킨 상태면 북소리를 키우고 박자를 미리 예약한다 */
  bgmTick(alert: boolean) {
    const ctx = this.ctx, B = this.bgm;
    if (!ctx || !B) return;
    B.tension += ((alert ? 1 : 0) - B.tension) * 0.02;
    B.drum.gain.value = B.tension * 0.9;
    // 띄엄띄엄 낮은 현: 미야코부시 음계(E F A B C), 2.5~6초 간격, 가끔 두 음
    while (B.nextNote < ctx.currentTime + 0.2) {
      const t = B.nextNote;
      const pick = () => BGM_SCALE[Math.floor(Math.random() * BGM_SCALE.length)];
      this.pluck(pick(), t, 0.22, B.gain);
      if (Math.random() < 0.35) this.pluck(pick(), t + 0.45, 0.16, B.gain);
      B.nextNote += 2.5 + Math.random() * 3.5;
    }
    while (B.nextBeat < ctx.currentTime + 0.2) {
      const t = B.nextBeat, beat = B.beat++;
      // 큰북: 4박마다 둘, 그 사이 작은 두드림
      if (beat % 4 === 0 || beat % 4 === 2) this.drumHit(t, beat % 4 === 0 ? 1 : 0.7, 58);
      else if (beat % 2 === 1 && Math.random() < 0.6) this.drumHit(t, 0.35, 110);
      B.nextBeat += 0.32;
    }
  }

  private drumHit(t: number, gain: number, freq: number) {
    const ctx = this.ctx!, out = this.bgm!.drum;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.6, t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
    this.noiseHit(t, 0.06, 'lowpass', 900, 300, 0.7, gain * 0.4, out);
  }

  // ── 발소리 (효과음 음량)
  footstep(kind: 'walk' | 'sprint' | 'crouch') {
    const t = this.now; if (t === null) return;
    const g = kind === 'sprint' ? 0.32 : kind === 'walk' ? 0.16 : 0.06;
    this.noiseHit(t, 0.09, 'lowpass', kind === 'sprint' ? 900 : 650, 180, 0.8, g, this.sfxBus!);
    this.tone(t, 70 + Math.random() * 20, 0.08, g * 0.5, 'sine', 45);
  }

  // ── 혈귀 소리 (효과음 음량). dist(m): 멀수록 작게, 35m 밖은 안 들린다
  enemyVoice(kind: 'alert' | 'windup' | 'hurt' | 'die', dist: number, big = false) {
    const t = this.now; if (t === null) return;
    const v = Math.max(0, 1 - dist / 35);
    if (v <= 0.02) return;
    const ctx = this.ctx!, out = this.sfxBus!;
    const voice = (f0: number, f1: number, dur: number, peak: number) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0 * (big ? 0.7 : 1), t); o.frequency.exponentialRampToValueAtTime(f1 * (big ? 0.7 : 1), t + dur);
      const vib = ctx.createOscillator(); vib.frequency.value = 22;
      const vg = ctx.createGain(); vg.gain.value = 8; vib.connect(vg); vg.connect(o.frequency);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 3;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak * v, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(lp); lp.connect(g); g.connect(out);
      o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
    };
    if (kind === 'alert') voice(120, 70, 0.6, 0.35); // 으르렁
    else if (kind === 'windup') this.noiseHit(t, 0.22, 'bandpass', 500, 1400, 2, 0.3 * v, out); // 기합 '핫'
    else if (kind === 'hurt') voice(170, 120, 0.18, 0.25);
    else { voice(100, 40, 0.8, 0.3); this.noiseHit(t, 0.7, 'highpass', 3000, 800, 0.5, 0.15 * v, out); } // 쓰러지며 재가 흩어지는 소리
  }
}

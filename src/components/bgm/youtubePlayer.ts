import { createQueue, currentTrack, nextTrack, previousTrack, type BgmQueue } from './bgmQueue';
import type { BgmSound } from './bgmSound';

const PLAYLIST_ID = 'PLNBV3MpcAGWE';
const API_SRC = 'https://www.youtube.com/iframe_api';
/** 이 속성이 있는 영역(재생·이전·다음 버튼)의 입력은 자동 시작 제스처로 치지 않는다. 버튼이 직접 처리한다 */
export const TRANSPORT_ATTR = 'data-bgm-transport';

// YouTube IFrame Player API 중 쓰는 부분만
const YT_STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 } as const;
/** 브라우저 재생 오류. 삭제·임베드 금지와 달리 일시적일 수 있다 */
const YT_ERROR_HTML5 = 5;

interface YTPlayer {
  cuePlaylist(options: { listType: 'playlist'; list: string }): void;
  getPlaylist(): string[] | null | undefined;
  loadVideoById(id: string): void;
  cueVideoById(id: string): void;
  playVideo(): void;
  pauseVideo(): void;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  getVideoData(): { title?: string; video_id?: string } | undefined;
  destroy(): void;
}

interface YTApi {
  Player: new (
    element: HTMLElement,
    options: {
      width: string;
      height: string;
      playerVars: Record<string, string | number>;
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        onError: (event: { data: number }) => void;
      };
    },
  ) => YTPlayer;
}

declare global {
  interface Window {
    YT?: Partial<YTApi>;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTApi> | null = null;

function loadYouTubeApi(): Promise<YTApi> {
  apiPromise ??= new Promise<YTApi>((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT as YTApi);
    const script = document.createElement('script');
    script.src = API_SRC;
    script.onerror = () => {
      script.remove();
      apiPromise = null; // 다음 마운트에서 다시 시도
      reject(new Error('YouTube IFrame API load failed'));
    };
    document.head.append(script);
  });
  return apiPromise;
}

export interface BgmState {
  trackId: string | null;
  title: string;
  isPlaying: boolean;
  /** API를 못 불러왔거나 재생할 수 있는 곡이 없다 */
  failed: boolean;
}

export const INITIAL_STATE: BgmState = { trackId: null, title: '', isPlaying: false, failed: false };

export interface BgmController {
  toggle(): void;
  next(): void;
  previous(): void;
  setSound(sound: BgmSound): void;
  destroy(): void;
}

const GESTURES = ['pointerdown', 'touchend', 'click', 'keydown'] as const;

/** 사용자가 직접 멈췄으면 false. /castle에 다녀와 플레이어가 새로 만들어져도 지킨다 */
let wantsPlay = true;

/** host 안에 YouTube 플레이어를 만들고 플레이리스트를 무작위로 끝없이 재생한다 */
export function createBgmPlayer(
  host: HTMLElement,
  initialSound: BgmSound,
  onChange: (patch: Partial<BgmState>) => void,
): BgmController {
  let destroyed = false;
  let player: YTPlayer | null = null;
  let isReady = false; // onReady 전에는 player의 메서드를 부를 수 없다
  let queue: BgmQueue | null = null;
  let sound = initialSound;
  let isPlaying = false;
  let hasPlayed = false; // 지금 곡이 한 번이라도 소리를 냈는지
  const failedIds = new Set<string>();
  const retryIds = new Set<string>(); // failedIds 중 일시적 오류. 다른 곡이 재생되면 다시 후보에 넣는다

  const applySound = () => {
    if (!player || !isReady) return;
    // unMute()는 볼륨을 5 이상으로 올려 버리므로 0이면 음소거하고, 아니면 음소거를 푼 뒤에 볼륨을 정한다
    if (sound.muted || sound.volume === 0) player.mute();
    else player.unMute();
    player.setVolume(sound.volume);
  };

  // 브라우저가 자동재생을 막으면 첫 제스처에서 시작한다. 실제로 재생될 때까지 듣는다
  // (Safari는 pointerdown을 재생 허용 제스처로 치지 않아 touchend·click까지 필요하다)
  const onGesture = (event: Event) => {
    if (event.target instanceof Element && event.target.closest(`[${TRANSPORT_ATTR}]`)) return;
    if (queue) player?.playVideo();
  };
  const stopGestures = () => GESTURES.forEach((type) => window.removeEventListener(type, onGesture, true));
  if (wantsPlay) GESTURES.forEach((type) => window.addEventListener(type, onGesture, true));

  const setPlaying = (value: boolean) => {
    isPlaying = value;
    onChange({ isPlaying });
  };

  const fail = () => {
    stopGestures();
    onChange({ failed: true, isPlaying: false });
  };

  const openTrack = (nextQueue: BgmQueue) => {
    queue = nextQueue;
    hasPlayed = false;
    const trackId = currentTrack(nextQueue);
    onChange({ trackId, title: '' });
    if (wantsPlay) player?.loadVideoById(trackId);
    else player?.cueVideoById(trackId);
  };

  const advance = () => {
    const nextQueue = queue && nextTrack(queue, failedIds);
    if (nextQueue) openTrack(nextQueue);
    else fail();
  };

  const handleStateChange = (state: number) => {
    if (destroyed || !player) return;
    if (!queue) {
      // 플레이리스트가 cue되면 곡 목록만 얻고, 재생 순서는 직접 정한다
      const ids = player.getPlaylist();
      if (ids?.length) openTrack(createQueue(ids));
      return;
    }

    const data = player.getVideoData();
    if (data?.title && data.video_id === currentTrack(queue)) onChange({ title: data.title });

    if (state === YT_STATE.PLAYING) {
      hasPlayed = true;
      wantsPlay = true;
      stopGestures();
      retryIds.forEach((id) => failedIds.delete(id));
      retryIds.clear();
      setPlaying(true);
    } else if (state === YT_STATE.ENDED) {
      if (!hasPlayed) return;
      wantsPlay = true;
      advance();
    } else if (state !== YT_STATE.BUFFERING) {
      // 영상을 직접 눌러 멈춘 경우. 자동재생이 막혀 멈춘 것(hasPlayed 전)은 사용자의 뜻이 아니다
      if (state === YT_STATE.PAUSED && hasPlayed) wantsPlay = false;
      setPlaying(false);
    }
  };

  const handleError = (code: number) => {
    if (destroyed) return;
    if (!queue) {
      // 첫 영상이 막혀 있어도 목록은 얻었을 수 있다
      handleStateChange(-1);
      if (!queue) fail();
      return;
    }
    failedIds.add(currentTrack(queue));
    if (code === YT_ERROR_HTML5) retryIds.add(currentTrack(queue));
    setPlaying(false);
    advance();
  };

  loadYouTubeApi().then(
    (YT) => {
      if (destroyed) return;
      const target = document.createElement('div'); // API가 이 요소를 iframe으로 바꾼다
      host.append(target);
      player = new YT.Player(target, {
        width: '100%',
        height: '100%',
        playerVars: { controls: 0, playsinline: 1, rel: 0, origin: window.location.origin },
        events: {
          onReady: () => {
            if (destroyed) return;
            isReady = true;
            applySound();
            player?.cuePlaylist({ listType: 'playlist', list: PLAYLIST_ID });
          },
          onStateChange: (event) => handleStateChange(event.data),
          onError: (event) => handleError(event.data),
        },
      });
    },
    () => {
      if (!destroyed) fail();
    },
  );

  return {
    toggle() {
      if (!queue) return;
      wantsPlay = !isPlaying;
      if (wantsPlay) player?.playVideo();
      else player?.pauseVideo();
    },
    next() {
      if (!queue) return;
      wantsPlay = true;
      advance();
    },
    previous() {
      if (!queue) return;
      wantsPlay = true;
      openTrack(previousTrack(queue, failedIds));
    },
    setSound(nextSound) {
      sound = nextSound;
      applySound();
    },
    destroy() {
      destroyed = true;
      stopGestures();
      player?.destroy();
      host.replaceChildren();
    },
  };
}

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { loadOpened, loadPosition, saveOpened, savePosition, type BgmPosition } from './bgmPosition';
import { DEFAULT_SOUND, loadSound, saveSound } from './bgmSound';
import { createBgmPlayer, INITIAL_STATE, TRANSPORT_ATTR, type BgmController } from './youtubePlayer';

const ICONS = {
  play: 'M8 5v14l11-7z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  previous: 'M6 5h2v14H6zM19 5v14L9 12z',
  next: 'M16 5h2v14h-2zM5 5v14l10-7z',
  sound: 'M4 9v6h4l5 5V4L8 9zM15.5 8.5v7a4 4 0 0 0 0-7z',
  muted: 'M4 9v6h4l5 5V4L8 9zM21 9.9 19.6 8.5 17.5 10.6 15.4 8.5 14 9.9l2.1 2.1-2.1 2.1 1.4 1.4 2.1-2.1 2.1 2.1 1.4-1.4-2.1-2.1z',
  collapse: 'M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z',
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** 이만큼(px) 움직이기 전까지는 드래그가 아니라 클릭으로 본다 */
const DRAG_THRESHOLD = 6;

/** 사이트 BGM. 꾸한성 유튜브 플레이리스트를 무작위로 재생하는 CD 플레이어 */
export default function BgmPlayer() {
  const playerRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ x: number; y: number; from: BgmPosition; moved: boolean } | null>(null);
  const wasDraggedRef = useRef(false);
  const videoRef = useRef<HTMLDivElement>(null);
  const discRef = useRef<HTMLButtonElement>(null);
  const controllerRef = useRef<BgmController | null>(null);
  const [state, setState] = useState(INITIAL_STATE);
  const [sound, setSound] = useState(loadSound);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState(loadPosition);
  const [wasOpened, setWasOpened] = useState(loadOpened);
  const { trackId, isPlaying, failed } = state;
  const isSilent = sound.muted || sound.volume === 0;
  const isDisabled = !trackId || failed;

  useEffect(() => {
    const controller = createBgmPlayer(videoRef.current!, loadSound(), (patch) =>
      setState((prev) => ({ ...prev, ...patch })),
    );
    controllerRef.current = controller;
    return () => {
      controller.destroy();
      setState(INITIAL_STATE);
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setSound(sound);
    saveSound(sound);
  }, [sound]);

  const toggleMute = () =>
    setSound(isSilent ? { volume: sound.volume || DEFAULT_SOUND.volume, muted: false } : { ...sound, muted: true });

  const collapse = () => {
    discRef.current?.focus();
    setIsOpen(false);
  };

  /** 화면 안으로 제한된 뒤의 실제 위치 */
  const renderedPosition = (): BgmPosition => {
    const { right, bottom } = getComputedStyle(playerRef.current!);
    return { right: parseFloat(right), bottom: parseFloat(bottom) };
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    wasDraggedRef.current = false;
    dragRef.current = { x: event.clientX, y: event.clientY, from: renderedPosition(), moved: false };
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || !event.isPrimary) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    setPosition({ right: drag.from.right - dx, bottom: drag.from.bottom - dy });
  };

  const endDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.isPrimary) return;
    if (dragRef.current?.moved) {
      wasDraggedRef.current = true;
      const dropped = renderedPosition();
      setPosition(dropped);
      savePosition(dropped);
    }
    dragRef.current = null;
  };

  const toggleOpen = (event: MouseEvent) => {
    // 끌어다 놓을 때 따라오는 클릭은 무시한다 (키보드 클릭은 detail이 0)
    if (wasDraggedRef.current && event.detail !== 0) return;
    setIsOpen(!isOpen);
    setWasOpened(true);
    saveOpened();
  };

  const title = failed ? '재생할 수 있는 곡이 없어요' : state.title || '꾸한성 플레이리스트';

  return (
    <section
      ref={playerRef}
      className={`bgm-player ${isOpen ? 'is-open' : ''}`}
      style={position ? ({ '--bgm-right': `${position.right}px`, '--bgm-bottom': `${position.bottom}px` } as CSSProperties) : undefined}
      aria-label="BGM 플레이어"
    >
      {/* 접어도 iframe은 그대로 둔다(언마운트하면 음악이 끊긴다). visibility로 숨겨 포커스·클릭도 막는다 */}
      <div id="bgm-panel" className={`bgm-panel ${isOpen ? 'is-open' : ''}`}>
        <div ref={videoRef} className="bgm-video" />
        <div className="bgm-side">
          <div className="flex items-center justify-between" {...{ [TRANSPORT_ATTR]: '' }}>
            <button type="button" className="bgm-button" aria-label="이전 곡" disabled={isDisabled} onClick={() => controllerRef.current?.previous()}>
              <Icon name="previous" />
            </button>
            <button type="button" className="bgm-button" aria-label={isPlaying ? '일시정지' : '재생'} disabled={isDisabled} onClick={() => controllerRef.current?.toggle()}>
              <Icon name={isPlaying ? 'pause' : 'play'} />
            </button>
            <button type="button" className="bgm-button" aria-label="다음 곡" disabled={isDisabled} onClick={() => controllerRef.current?.next()}>
              <Icon name="next" />
            </button>
            <button type="button" className="bgm-button" aria-label="BGM 플레이어 접기" onClick={collapse}>
              <Icon name="collapse" />
            </button>
          </div>
          <div className="bgm-info">
            <p className="line-clamp-2 text-xs leading-snug font-bold" title={title}>{title}</p>
            <div className="flex items-center gap-1">
              <button type="button" className="bgm-button -ml-2" aria-label={isSilent ? '음소거 해제' : '음소거'} onClick={toggleMute}>
                <Icon name={isSilent ? 'muted' : 'sound'} />
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={sound.muted ? 0 : sound.volume}
                onChange={(event) => setSound({ volume: Number(event.target.value), muted: false })}
                aria-label="볼륨"
                className="focus-ring h-10 w-full min-w-0 cursor-pointer accent-ruby-600"
              />
            </div>
          </div>
        </div>
      </div>
      {/* CD를 눌러 보거나 옮긴 적이 없는 사람에게만 잠깐 보인다 */}
      {!wasOpened && !position && !isDisabled && (
        <p className="bgm-hint">
          <strong>{isPlaying ? '♪ BGM 재생 중' : '♪ BGM 듣기'}</strong>
          CD를 눌러보세요
        </p>
      )}
      <button
        ref={discRef}
        type="button"
        className="bgm-disc"
        aria-label={isOpen ? 'BGM 플레이어 접기' : 'BGM 플레이어 펼치기'}
        aria-expanded={isOpen}
        aria-controls="bgm-panel"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClick={toggleOpen}
      >
        <span className="bgm-disc__body">
          <span
            className={`bgm-disc__label ${isPlaying ? 'is-playing' : ''}`}
            style={trackId ? { backgroundImage: `url(https://i.ytimg.com/vi/${trackId}/hqdefault.jpg)` } : undefined}
          />
        </span>
      </button>
    </section>
  );
}

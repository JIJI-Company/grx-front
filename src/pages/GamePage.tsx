import PageHeader from '../components/common/PageHeader';

const games = [
  { title: '🏃 꾸한성 100m 대환장 달리기', author: '빈시워니', genre: '레이스', url: 'https://gguhansung-sports-day.vercel.app/', thumbnail: '/img/games/sports-day.webp' },
  { title: '꾸한성 · 붉은 밤', author: '웨이', genre: '서바이벌', url: 'https://kkuhanseong-survivors.potteddawn4.chatgpt.site/', thumbnail: '/img/games/survivors.webp' },
  { title: '꾸한성: 로드라이크', author: '웨이', genre: '로그라이트', url: 'https://kkuhanseong-infinite-rogue.potteddawn4.chatgpt.site/', thumbnail: '/img/games/infinite-rogue.webp' },
  { title: '꾸한성: 무한공성전', author: '빈시워니', genre: '디펜스', url: 'https://kkuhansung-defense.vercel.app/', thumbnail: '/img/games/defense.webp' },
  { title: '꾸한성 주식회사', author: '웨이', genre: '경제 시뮬', url: 'https://kkuhanseong-stock-exchange.potteddawn4.chatgpt.site/', thumbnail: '/img/games/stock-exchange.webp' },
];

export default function GamePage() {
  return (
    <div className="page-wrap">
      {/* 첫 화면은 배경 아트가 다 보이게 비우고, 카드는 그 아래에서 시작 (앞줄 얼굴까지 보이는 높이) */}
      <div className="flex min-h-[calc(65svh-var(--nav-h))] flex-col justify-end [&_h1]:-rotate-3 [&_h1]:font-['Permanent_Marker'] [&_h1]:text-[clamp(4.5rem,15vw,10rem)] [&_h1]:leading-none [&_h1]:font-normal [&_h1]:tracking-normal">
        <PageHeader title="GAME" subtitleMarginBottom={112} />
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {games.map(({ title, author, genre, url, thumbnail }) => (
          <a
            key={url}
            className="card group block hover:shadow-[0_0_28px_rgb(255_26_74/0.25)]"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <div className="relative aspect-video overflow-hidden">
              <img
                className="size-full object-cover transition duration-500 group-hover:scale-105"
                src={thumbnail}
                alt=""
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
              <span className="card-tag absolute bottom-3 left-4 bg-black/60">{genre}</span>
              <span className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition duration-300 group-hover:opacity-100">
                <span className="rounded-sm bg-ruby-600 px-5 py-2 font-display text-sm tracking-[0.2em] text-white">
                  PLAY ▶
                </span>
              </span>
            </div>
            <div className="card-inner">
              <h2 className="card-title transition group-hover:text-ruby-600">{title}</h2>
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-[0.82rem] text-ink-400">
                  <span className="size-1.5 rounded-full bg-ruby-600" />
                  by {author}
                </p>
                <span className="card-arrow">PLAY ↗</span>
              </div>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}

export default function HomeHero() {
  return (
    <section className="hero animate-fade-in">
      <div className="hero-bg" />
      {/* 들어오면 'GGU CASTLE'을 붓으로 쓰듯 그려 보이고, 잠시 뒤 사라져 그림(가운데 얼굴)을 드러낸다 */}
      <h1 className="hero-write glow-title">GGU<br />CASTLE</h1>
      <div className="hero-content-wrap">
        <span className="hero-label">UPPER MOON</span>
        <p>PROJECT INFINITY · SEASON 2026</p>
      </div>
      <div className="scroll-indicator">
        <span>EXPLORE</span>
        <div className="scroll-line" />
      </div>
    </section>
  );
}

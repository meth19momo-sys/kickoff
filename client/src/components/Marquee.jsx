export default function Marquee({ children, speed = 28, reverse = false, className = '', repeat = 4 }) {
  return (
    <div className={`marquee ${className}`} style={{ '--speed': `${speed}s` }}>
      <div className={`marquee-track ${reverse ? 'is-reverse' : ''}`}>
        {Array.from({ length: repeat }).map((_, i) => (
          <div className="marquee-group" key={i} aria-hidden={i > 0 ? 'true' : undefined}>
            {children}
          </div>
        ))}
      </div>
    </div>
  );
}

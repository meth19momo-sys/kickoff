import { useRef } from 'react';

export default function Magnetic({ children, strength = 0.28, className = '', as: Tag = 'span', ...rest }) {
  const ref = useRef(null);

  function move(e) {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2);
    const y = e.clientY - (r.top + r.height / 2);
    el.style.transform = `translate3d(${x * strength}px, ${y * strength}px, 0)`;
  }

  function leave() {
    const el = ref.current;
    if (el) el.style.transform = 'translate3d(0, 0, 0)';
  }

  return (
    <Tag ref={ref} className={`magnetic ${className}`} onPointerMove={move} onPointerLeave={leave} {...rest}>
      {children}
    </Tag>
  );
}

import { useTilt } from '../hooks/useTilt.js';

export default function TiltCard({ children, className = '', max = 7, ...rest }) {
  const tilt = useTilt(max);
  return (
    <div className={`tilt ${className}`} {...tilt} {...rest}>
      {children}
    </div>
  );
}

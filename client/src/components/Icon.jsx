// Bibliothèque d'icônes SVG inline (trait 1.8, style géométrique).
const PATHS = {
  home: (
    <>
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5.5 9v11h13V9M9 20v-6h6v6" />
    </>
  ),
  ball: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7.2l4.2 3-1.6 4.9H9.4L7.8 10.2 12 7.2z" />
      <path d="M12 7.2V2.6M16.2 10.2l4.3-1.4M14.6 15.1l2.9 3.6M9.4 15.1l-2.9 3.6M7.8 10.2L3.5 8.8" />
    </>
  ),
  arrowRight: <path d="M4 12h15M13 6l6 6-6 6" />,
  arrowUpRight: <path d="M7 17L17 7M8 7h9v9" />,
  arrowLeft: <path d="M20 12H5M11 6l-6 6 6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M4 12.5l5.2 5.2L20 6.6" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M16 3v4M8 3v4M3 11h18" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21.5s7-5.8 7-11.3a7 7 0 10-14 0c0 5.5 7 11.3 7 11.3z" />
      <circle cx="12" cy="10" r="2.6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.2V12l3.4 2" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
    </>
  ),
  wallet: (
    <>
      <rect x="2.5" y="6" width="19" height="14" rx="3.2" />
      <path d="M21.5 10.5h-4.6a2.75 2.75 0 000 5.5h4.6" />
      <path d="M17.2 13.2h.1" />
      <path d="M5.5 6V5.2A2.2 2.2 0 017.7 3h8" />
    </>
  ),
  star: <path d="M12 2.9l2.75 5.65 6.25.88-4.55 4.38 1.1 6.2L12 16.98 6.45 20.01l1.1-6.2L3 9.43l6.25-.88L12 2.9z" />,
  heart: <path d="M20.8 8.7c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11a4.6 4.6 0 018.8-1.8 4.6 4.6 0 018.8 1.8z" />,
  bolt: <path d="M13.2 2.2L4 13.8h6.6L9.8 21.8l9.2-11.9h-6.6l.8-7.7z" />,
  trophy: (
    <>
      <path d="M7 4h10v5.2a5 5 0 01-10 0V4z" />
      <path d="M7 6H4.2a2 2 0 000 4H7M17 6h2.8a2 2 0 010 4H17" />
      <path d="M12 14.2v3.8M8 21h8M9.2 18h5.6" />
    </>
  ),
  spark: <path d="M12 3l1.9 5.4L19.3 10l-5.4 1.9L12 17.3l-1.9-5.4L4.7 10l5.4-1.6L12 3zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z" />,
  shield: <path d="M12 21.5s8-3.4 8-10V5.2L12 2.3 4 5.2V11.5c0 6.6 8 10 8 10z" />,
  send: <path d="M21.5 2.5L10.8 13.2M21.5 2.5l-6.8 19-3.9-8.3-8.3-3.9 19-6.8z" />,
  trash: (
    <>
      <path d="M3.5 6.5h17M9 6.5V4.4A1.4 1.4 0 0110.4 3h3.2A1.4 1.4 0 0115 4.4v2.1" />
      <path d="M18.5 6.5l-.9 12.6A2 2 0 0115.6 21H8.4a2 2 0 01-2-1.9L5.5 6.5M10 11v5M14 11v5" />
    </>
  ),
  edit: <path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L8 18l-4 1 1-4L16.5 3.5z" />,
  menu: <path d="M4 7h16M4 12h16M4 17h10" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  whistle: (
    <>
      <path d="M3 9.5l9-2.2v6.4L3 11.5v-2z" />
      <circle cx="15.5" cy="14.5" r="5.2" />
      <path d="M12 9.5V7l4-1" />
    </>
  ),
  trending: <path d="M3 17l6-6 4 4 8-8M14.5 7H21v6.5" />,
  handshake: <path d="M11 17l2 2a1.5 1.5 0 002.1-2.1M14 15l2 2a1.5 1.5 0 002.1-2.1M3 11l4-4 5 1 5-1 4 4-4 6-3-3-2 2-2-2-3 3-4-6z" />,
};

export default function Icon({ name, size = 20, stroke = 1.8, className = '', ...rest }) {
  const d = PATHS[name];
  if (!d) return null;
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {d}
    </svg>
  );
}

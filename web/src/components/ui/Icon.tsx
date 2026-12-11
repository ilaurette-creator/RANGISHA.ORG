// Small stroke icon set (24×24), drawn for Rangisha. No icon font, no external requests.
const PATHS = {
  idCard: 'M3 6h18v12H3z M7 10.5a1.8 1.8 0 1 0 0 .01 M5.5 15c.4-1.3 1.3-2 2.5-2s2.1.7 2.5 2 M13 10h5 M13 13.5h4',
  passport: 'M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6z M12 9.5a2.5 2.5 0 1 0 0 .01 M9 16h6 M6 3v18',
  car: 'M5 16V11l2-4.5h10L19 11v5 M3 16h18v2H3z M7.5 13.5h.01 M16.5 13.5h.01 M5 11h14',
  health: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z M12 9v5 M9.5 11.5h5',
  scroll: 'M7 4h11v13a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-1h11v1a3 3 0 0 0 3 3 M7 4a2 2 0 0 0-2 2v10 M10 8h5 M10 11.5h5',
  cap: 'M2.5 9 12 4.5 21.5 9 12 13.5z M6.5 11v4.5c1.5 1.5 3.5 2 5.5 2s4-.5 5.5-2V11 M21.5 9v5',
  briefcase: 'M3 8h18v11H3z M9 8V5.5h6V8 M3 13h18',
  creditCard: 'M3 6h18v12H3z M3 10h18 M6.5 14.5h4',
  file: 'M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 15.5h6',
  shield: 'M12 3l8 3v6c0 4.5-3.4 7.8-8 9-4.6-1.2-8-4.5-8-9V6z M8.8 12.2l2.2 2.2 4.4-4.6',
  lock: 'M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3 M12 14.5v2.5',
  eyeOff: 'M3 12c2.5-4 5.5-6 9-6s6.5 2 9 6c-2.5 4-5.5 6-9 6s-6.5-2-9-6z M12 9.5a2.5 2.5 0 1 0 0 5 M4 20 20 4',
  phone: 'M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5z M11 18.5h2',
  message: 'M4 5h16v11H9l-5 4z M8 9.5h8 M8 12.5h5',
  pin: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  check: 'M5 12.5l4.5 4.5L19 7',
  checkCircle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8 12.2l2.8 2.8 5.2-5.6',
  arrowRight: 'M5 12h14 M13 6l6 6-6 6',
  arrowLeft: 'M19 12H5 M11 6l-6 6 6 6',
  menu: 'M4 7h16 M4 12h16 M4 17h16',
  close: 'M6 6l12 12 M18 6 6 18',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M15.5 15.5 20 20',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3.5 2',
  building: 'M4 20h16 M5 20V9l7-4.5L19 9v11 M9 20v-5h6v5 M8.5 11.5h.01 M12 11.5h.01 M15.5 11.5h.01',
  landmark: 'M3 20h18 M4 10h16 M12 3.5 20 8H4z M6.5 10v7.5 M10 10v7.5 M14 10v7.5 M17.5 10v7.5',
  camera: 'M4 8h3.5l1.5-2.5h6L16.5 8H20v11H4z M12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z',
  alert: 'M12 3.5 21.5 20h-19z M12 10v4.5 M12 17.5h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5.5 M12 7.5h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4.5 20.5c.8-3.7 3.8-6 7.5-6s6.7 2.3 7.5 6',
  logout: 'M15 4h4v16h-4 M10 16l4-4-4-4 M14 12H4',
  heartHand: 'M12 8.5c-1-2.4-5-2.3-5 .7 0 2.6 5 5.3 5 5.3s5-2.7 5-5.3c0-3-4-3.1-5-.7z M3 20l3.5-3.5c1-.9 2.3-1.5 3.7-1.5H15',
  sparkle: 'M12 3.5 13.8 9l5.7 1.8-5.7 1.8L12 18.5l-1.8-5.9L4.5 10.8 10.2 9z',
  key: 'M14.5 13.5a5 5 0 1 0-4-4L3 17v3.5h3.5V18H9v-2.5h2.5z M15.5 8.5h.01',
  trash: 'M5 7h14 M9.5 7V4.5h5V7 M7 7l1 13h8l1-13',
  calendar: 'M4 6h16v14H4z M4 10h16 M8.5 3.5v4 M15.5 3.5v4',
  refresh: 'M20 11.5A8 8 0 0 0 5.6 7 M4 4v4h4 M4 12.5A8 8 0 0 0 18.4 17 M20 20v-4h-4',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, strokeWidth = 2, className, title }: {
  name: IconName; size?: number; strokeWidth?: number; className?: string; title?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
         strokeLinecap="round" strokeLinejoin="round" className={className}
         role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {PATHS[name].split(' M').map((d, i) => <path key={i} d={i === 0 ? d : `M${d}`} />)}
    </svg>
  );
}

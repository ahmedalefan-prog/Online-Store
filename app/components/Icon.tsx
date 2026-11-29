// One consistent stroke icon set (24px grid). Directional icons mirror in RTL through the `rtl:` variant.
const P: Record<string, string> = {
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  orders: "M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1zM6 6h12v15H6zM9.5 11h5M9.5 15h5",
  bolt: "M13 2L4 14h7l-1 8 9-12h-7z",
  box: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  eyeOff: "M3 3l18 18M10.6 5.1A9.7 9.7 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.5 6.6C3.7 8.4 2 12 2 12s4 7 10 7c1.5 0 2.9-.4 4.1-1M9.9 9.9a3 3 0 0 0 4.2 4.2",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  back: "M19 12H5M11 6l-6 6 6 6",
  chevron: "M9 6l6 6-6 6",
  x: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  alert: "M12 3.5l10 17.5H2zM12 10v5M12 18v.01",
  lock: "M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
  chat: "M4 5h16v11H9l-5 4z",
  printer: "M7 8V3h10v5M6 17H4v-7h16v7h-2M7 14h10v7H7z",
  camera: "M4 8h4l2-3h4l2 3h4v12H4zM12 11a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  torch: "M8 2h8l-1 6H9zM9 8h6v3l-1 2v9h-4v-9l-1-2z",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6",
  barcode: "M4 5v14M7 5v14M10.5 5v14M14 5v14M17 5v14M20 5v14",
  user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  wallet: "M3 7h17v13H3zM3 7l13-3v3M16 13.5h.01",
  share: "M12 3v12M8 7l4-4 4 4M5 13v8h14v-8",
  file: "M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7",
  tag: "M3 12V4h8l10 10-8 8zM8 8h.01",
  coins: "M12 3C7 3 4 4.5 4 6.5S7 10 12 10s8-1.5 8-3.5S17 3 12 3zM4 6.5v5C4 13.5 7 15 12 15s8-1.5 8-3.5v-5M4 11.5v5C4 18.5 7 20 12 20s8-1.5 8-3.5v-5",
  chart: "M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6",
  archive: "M3 4h18v4H3zM5 8v12h14V8M10 12h4",
  download: "M12 3v12M8 11l4 4 4-4M5 21h14",
  undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.01",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  cloud: "M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1 0 9z",
  edit: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
  truck: "M2 6h11v10H2zM13 10h4l3 3v3h-7zM6 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
  copy: "M8 8h12v12H8zM4 16V4h12",
  image: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M8.5 9.5h.01",
  pause: "M8 5v14M16 5v14",
  fingerprint: "M12 11v3c0 2.5-.6 4.6-1.6 6.5M8 14.5c0-2.5 1.8-4.5 4-4.5s4 2 4 4.5c0 2-.3 3.8-.9 5.5M5 12.5a7 7 0 0 1 14 0c0 1.6-.2 3.1-.6 4.5M8 6.2A7 7 0 0 1 12 5M9 20.5c.4-1 .7-2 .9-3.3",
  arrowUp: "M12 19V5M6 11l6-6 6 6",
  arrowDown: "M12 5v14M6 13l6 6 6-6",
  half: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18",
  refresh: "M20 11a8 8 0 0 0-14-4M4 4v4h4M4 13a8 8 0 0 0 14 4M20 20v-4h-4",
};

const MIRROR = new Set(["back", "chevron", "undo"]);

export function Icon({ name, size = 22, className = "" }: { name: keyof typeof P | string; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${MIRROR.has(name) ? "rtl:-scale-x-100" : ""} ${className}`}
    >
      <path d={P[name] ?? P.info} />
    </svg>
  );
}

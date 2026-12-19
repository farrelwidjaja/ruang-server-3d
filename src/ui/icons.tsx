// Ikon garis sederhana. Selalu dipakai bersama teks, tidak pernah sendirian untuk fungsi penting.
const P: Record<string, string> = {
  rack: 'M6 3h12v18H6zM6 7h12M6 11h12M6 15h12M9 5h.01M9 9h.01M9 13h.01M9 17h.01',
  snow: 'M12 2v20M4.9 6l14.2 12M4.9 18L19.1 6M9 4l3 2 3-2M9 20l3-2 3 2',
  heat: 'M12 3c2 3-1 4 0 7s3 3 2 6-4 4-5 2 0-3-1-5-2-3 0-6 4-10z',
  battery: 'M4 7h14v10H4zM18 10h2v4h-2M7 10v4M10 10v4',
  bolt: 'M13 2L5 14h6l-1 8 8-12h-6l1-8z',
  engine: 'M3 9h3l2-3h6v3h3l2 2v6h-3v2H8l-3-3H3zM17 7V4',
  screen: 'M3 4h18v12H3zM8 20h8M12 16v4',
  key: 'M7 14a4 4 0 1 1 3-6l9 0v3h-2v2h-2v-2h-5a4 4 0 0 1-3 3z',
  fire: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 3s1-4 1-8z',
  smoke: 'M5 12a7 7 0 0 1 14 0M3 12h18M8 16h8M10 20h4',
  camera: 'M3 7h11l4-2v10l-4-2H3zM6 13v6M3 19h6',
  cable: 'M4 4v6a4 4 0 0 0 8 0V6a4 4 0 0 1 8 0v14M2 4h4M18 20h4',
  plug: 'M8 3v5M16 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v4',
  network: 'M12 3v6M5 15v-3h14v3M3 15h4v5H3zM10 15h4v5h-4zM17 15h4v5h-4zM9 3h6v6H9z',
  person: 'M12 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM6 22v-6a6 6 0 0 1 12 0v6',
  search: 'M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM21 21l-6-6',
  close: 'M5 5l14 14M19 5L5 19',
  plus: 'M12 4v16M4 12h16',
  minus: 'M4 12h16',
  home: 'M3 11l9-8 9 8M5 10v11h14V10',
  walk: 'M13 4a2 2 0 1 1 0 .1M9 21l2-7 3 2v5M8 10l3-3 4 1 2 3M11 14l-2-4',
  orbit: 'M12 3a9 4 0 1 1 0 .1M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  book: 'M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6M20 4v14h-6',
  gauge: 'M4 16a8 8 0 1 1 16 0M12 16l4-5M2 16h3M19 16h3',
  flag: 'M5 21V4h12l-2 4 2 4H5',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
  info: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 11v6M12 7h.01',
  settings: 'M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  play: 'M7 4l13 8-13 8z',
  check: 'M4 12l5 5L20 6',
  warn: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  stop: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM8 8l8 8M16 8l-8 8',
  arrowL: 'M15 5l-7 7 7 7',
  arrowR: 'M9 5l7 7-7 7',
  box: 'M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4M12 11v10',
  menu: 'M4 6h16M4 12h16M4 18h16',
  sound: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6',
  hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 1 4 10c-1 1-1 2-1 3H9c0-1 0-2-1-3a6 6 0 0 1 4-10z',
  reset: 'M4 4v6h6M4 10a8 8 0 1 1 2 6',
  sandbox: 'M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6',
  ups: 'M5 3h14v18H5zM13 7l-4 6h4l-2 5',
}

export function Icon({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={`icon ${className ?? ''}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={P[name] ?? P.info} />
    </svg>
  )
}

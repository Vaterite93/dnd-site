/** Line icons on a 24px grid. */
const PATHS = {
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6',
  mask: 'M4 5c5 2 11 2 16 0v7c0 5-3.5 8-8 8s-8-3-8-8zM7.5 10.5c1-.8 2.5-.8 3.5 0M13 10.5c1-.8 2.5-.8 3.5 0M9 15c1.8 1.3 4.2 1.3 6 0',
  claw: 'M6 3c2 6 2 12-1 18M12 3c2 6 2 12-1 18M18 3c2 6 2 12-1 18',
  flask: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.500 14.500h9',
  map: 'm3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-4 2.5-6 6-6s6 2 6 6M15.5 4.500a3.5 3.5 0 0 1 0 6.300M17.5 14.500c2.3.8 3.5 2.7 3.5 5.5',
  swords: 'M4 4l11 11M4 4v4l9 9M4 4h4l9 9M13 19l6-6M16 16l4 4M20 4 13.5 10.500M20 4v4l-4 4M20 4h-4l-4 4M9 14l-4 4M5 13l6 6M8 16l-4 4',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  die: 'M12 2.5 20.5 7.300v9.400L12 21.500l-8.5-4.800V7.300zM12 7l5 8.500H7zM12 2.500V7M20.5 7.3 17 15.500M3.5 7.3 7 15.500M7 15.500l5 6 5-6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  edit: 'M4 20h4L20 8l-4-4L4 16zM14 6l4 4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  eye: 'M2 12s3.5-6.5 10-6.500S22 12 22 12s-3.5 6.5-10 6.500S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  hidden: 'M4 4l16 16M9.5 5.800A10 10 0 0 1 12 5.500c6.5 0 10 6.5 10 6.500a17 17 0 0 1-3 3.700M6 7.500A17 17 0 0 0 2 12s3.5 6.5 10 6.500a10 10 0 0 0 4-.8',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  expand: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
  shrink: 'M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1',
  hand: 'M12 3v18M3 12h18M12 3 9 6M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  ruler: 'm3 16 13-13 5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2',
  fog: 'M6 15a4 4 0 0 1 .5-8 6 6 0 0 1 11.3 1.500A3.5 3.5 0 0 1 18 15M4 18.500h12M8 21.500h12',
  upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  town: 'M3 20v-8l5-4 5 4v8zM13 20V8l3-4 4 4v12zM7 20v-4h2v4M16 11h1M16 15h1',
  castle: 'M4 20V6h3v3h3V6h4v3h3V6h3v14zM10 20v-5a2 2 0 0 1 4 0v5',
  ruin: 'M5 20V8l3-2v14M11 20v-8h3v8M17 20V5l3 3v12M3 20h18',
  cave: 'M3 20C3 10 7 4 12 4s9 6 9 16zM8 20c0-5 1.5-8 4-8s4 3 4 8',
  port: 'M12 8v13M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM7 11h10M4 14c0 4 3.5 7 8 7s8-3 8-7',
  camp: 'M12 4 3 20h18zM12 11l-4 9M12 11l4 9',
  danger: 'M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3.5 6v3h9v-3c2-1 3.5-3 3.5-6a8 8 0 0 0-8-8zM9 12h.1M15 12h.1M12 15v1.5',
  quest: 'M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.200L12 16.9 6.4 20l1.3-6.200L3 9.500l6.3-.7z',
  note: 'M5 3h10l4 4v14H5zM15 3v4h4M8 12h8M8 16h6',
} as const
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

/**
 * Label colours (`Color` of the workspace model) as full Tailwind class names – looked up, never assembled, so
 * Tailwind finds them. The values live in styles.css (`--color-c-*`).
 */
export const BG: Record<string, string> = {
  none: 'bg-c-none',
  red: 'bg-c-red',
  orange: 'bg-c-orange',
  'yellow-orange': 'bg-c-yellow-orange',
  yellow: 'bg-c-yellow',
  'yellow-green': 'bg-c-yellow-green',
  green: 'bg-c-green',
  'blue-green': 'bg-c-blue-green',
  aqua: 'bg-c-aqua',
  blue: 'bg-c-blue',
  indigo: 'bg-c-indigo',
  purple: 'bg-c-purple',
  magenta: 'bg-c-magenta',
  'hot-pink': 'bg-c-hot-pink',
  pink: 'bg-c-pink',
  'cool-gray': 'bg-c-cool-gray',
};

/** Soft background + strong text, for chips. */
export const CHIP: Record<string, string> = {
  none: 'bg-c-none/20 text-base-content',
  red: 'bg-c-red/20 text-c-red',
  orange: 'bg-c-orange/20 text-c-orange',
  'yellow-orange': 'bg-c-yellow-orange/20 text-c-yellow-orange',
  yellow: 'bg-c-yellow/25 text-base-content',
  'yellow-green': 'bg-c-yellow-green/25 text-base-content',
  green: 'bg-c-green/20 text-c-green',
  'blue-green': 'bg-c-blue-green/20 text-c-blue-green',
  aqua: 'bg-c-aqua/25 text-base-content',
  blue: 'bg-c-blue/20 text-c-blue',
  indigo: 'bg-c-indigo/20 text-c-indigo',
  purple: 'bg-c-purple/20 text-c-purple',
  magenta: 'bg-c-magenta/20 text-c-magenta',
  'hot-pink': 'bg-c-hot-pink/20 text-c-hot-pink',
  pink: 'bg-c-pink/25 text-base-content',
  'cool-gray': 'bg-c-cool-gray/20 text-base-content',
};

export const bgOf = (color: string | undefined): string => BG[color ?? 'none'] ?? BG.none!;
export const chipOf = (color: string | undefined): string => CHIP[color ?? 'none'] ?? CHIP.none!;

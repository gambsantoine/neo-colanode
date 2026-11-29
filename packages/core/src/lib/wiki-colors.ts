// Colors of published wikis (#rrggbb).

const HEX_PATTERN = /^#[0-9a-f]{6}$/i;

export const isWikiColor = (value: unknown): value is string =>
  typeof value === 'string' && HEX_PATTERN.test(value);

const channel = (value: number) => {
  const ratio = value / 255;
  return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
};

// Relative luminance (WCAG), from 0 (black) to 1 (white).
export const colorLuminance = (hex: string): number => {
  const value = parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((value >> 16) & 255) +
    0.7152 * channel((value >> 8) & 255) +
    0.0722 * channel(value & 255)
  );
};

// Contrast between two colors, from 1 to 21. Body text needs at least 4.5.
export const colorContrast = (first: string, second: string): number => {
  const [light, dark] = [colorLuminance(first), colorLuminance(second)].sort(
    (a, b) => b - a
  );
  return (light! + 0.05) / (dark! + 0.05);
};

// Black or white, whichever reads better on the given color.
export const readableColorOn = (hex: string): '#000000' | '#ffffff' =>
  colorContrast(hex, '#000000') >= colorContrast(hex, '#ffffff')
    ? '#000000'
    : '#ffffff';

export const MIN_TEXT_CONTRAST = 4.5;

import type { CSSProperties } from 'react';

import { readableColorOn, WikiColors } from '@colanode/core';

// CSS variables of the reader for the colors chosen by the wiki admins. The
// shades (muted, borders) are derived from them, so that three colors are
// enough to theme the whole page. Without a chosen color the default theme
// of the app applies, light or dark.
export const wikiThemeStyle = (colors: WikiColors): CSSProperties => {
  const style: Record<string, string> = {};

  if (colors.accent) {
    style['--primary'] = colors.accent;
    style['--primary-foreground'] = readableColorOn(colors.accent);
  }

  if (colors.background || colors.text) {
    if (colors.background) {
      style['--background'] = colors.background;
      // Text that reads on the chosen background, unless one was chosen.
      style['--foreground'] = colors.text ?? readableColorOn(colors.background);
    } else if (colors.text) {
      style['--foreground'] = colors.text;
    }

    style['--card'] = 'var(--background)';
    style['--muted'] =
      'color-mix(in srgb, var(--foreground) 7%, var(--background))';
    style['--muted-foreground'] =
      'color-mix(in srgb, var(--foreground) 62%, var(--background))';
    style['--border'] =
      'color-mix(in srgb, var(--foreground) 16%, var(--background))';
    style['--accent'] =
      'color-mix(in srgb, var(--foreground) 10%, var(--background))';
    style['--accent-foreground'] = 'var(--foreground)';
  }

  return style as CSSProperties;
};

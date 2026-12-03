import { describe, expect, it } from 'vitest';

import { wikiThemeStyle } from '@colanode/web/wiki/theme';

const none = { accent: null, background: null, text: null };

describe('wikiThemeStyle', () => {
  it('leaves the default theme alone without colors', () => {
    expect(wikiThemeStyle(none)).toEqual({});
  });

  it('colors the links and buttons with the accent, readable on it', () => {
    expect(wikiThemeStyle({ ...none, accent: '#ffeb3b' })).toEqual({
      '--primary': '#ffeb3b',
      '--primary-foreground': '#000000',
    });
    expect(wikiThemeStyle({ ...none, accent: '#1d4ed8' })).toMatchObject({
      '--primary-foreground': '#ffffff',
    });
  });

  it('picks a readable text color for a chosen background', () => {
    expect(wikiThemeStyle({ ...none, background: '#101820' })).toMatchObject({
      '--background': '#101820',
      '--foreground': '#ffffff',
    });
    expect(wikiThemeStyle({ ...none, background: '#fafafa' })).toMatchObject({
      '--foreground': '#000000',
    });
  });

  it('prefers the chosen text color', () => {
    expect(
      wikiThemeStyle({ ...none, background: '#101820', text: '#ffcc00' })
    ).toMatchObject({ '--background': '#101820', '--foreground': '#ffcc00' });
    const textOnly = wikiThemeStyle({ ...none, text: '#222222' });
    expect(textOnly).toMatchObject({ '--foreground': '#222222' });
    expect(textOnly).not.toHaveProperty('--background');
  });

  it('derives the shades from the chosen colors', () => {
    const style = wikiThemeStyle({ ...none, background: '#101820' }) as Record<
      string,
      string
    >;
    for (const name of [
      '--muted',
      '--muted-foreground',
      '--border',
      '--accent',
    ]) {
      expect(style[name]).toContain('var(--foreground)');
      expect(style[name]).toContain('var(--background)');
    }
  });
});

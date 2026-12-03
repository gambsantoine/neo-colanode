import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DiagramPreview } from '@colanode/ui/components/diagrams/diagram-preview';
import { ThemeContext } from '@colanode/ui/contexts/theme';
import { DiagramLanguage } from '@colanode/ui/lib/diagram-languages';

// jsdom has no PointerEvent: a mouse event carries the same coordinates.
vi.stubGlobal('PointerEvent', MouseEvent);

const language = {
  name: 'Test',
  render: async () => '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
} as unknown as DiagramLanguage;

// jsdom does not lay anything out: the viewport and the image are given
// sizes by hand.
const setup = async (zoom?: number) => {
  const onZoomChange = vi.fn();
  render(
    <ThemeContext.Provider value={{ mode: 'light' } as never}>
      <DiagramPreview
        language={language}
        code="a"
        zoom={zoom}
        interactive
        onZoomChange={onZoomChange}
      />
    </ThemeContext.Provider>
  );

  const image = await screen.findByRole('img', { hidden: true });
  const viewport = image.parentElement!;
  Object.defineProperty(viewport, 'clientWidth', { value: 800 });
  Object.defineProperty(viewport, 'clientHeight', { value: 600 });
  Object.defineProperty(image, 'naturalWidth', { value: 400 });
  Object.defineProperty(image, 'naturalHeight', { value: 300 });
  await act(async () => {
    fireEvent.load(image);
  });
  return { image, viewport, onZoomChange };
};

describe('interactive DiagramPreview', () => {
  it('zooms with the wheel', async () => {
    const { viewport, onZoomChange } = await setup(1);

    fireEvent.wheel(viewport, { deltaY: -100, clientX: 400, clientY: 300 });
    expect(onZoomChange).toHaveBeenLastCalledWith(expect.any(Number));
    expect(onZoomChange.mock.lastCall![0]).toBeGreaterThan(1);

    fireEvent.wheel(viewport, { deltaY: 100, clientX: 400, clientY: 300 });
    expect(onZoomChange.mock.lastCall![0]).toBeLessThan(1);
  });

  it('moves the diagram when dragged', async () => {
    const { image, viewport } = await setup(1);
    const before = parseFloat(image.style.left);

    fireEvent.pointerDown(viewport, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(viewport, { clientX: 160, clientY: 130 });
    fireEvent.pointerUp(viewport);

    expect(parseFloat(image.style.left)).toBe(before + 60);
  });

  it('goes back to the fitted view on double click', async () => {
    const { viewport, onZoomChange } = await setup(2);

    fireEvent.doubleClick(viewport);
    expect(onZoomChange).toHaveBeenCalledWith(undefined);
  });
});

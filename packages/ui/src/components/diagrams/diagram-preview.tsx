import {
  PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

import { Spinner } from '@colanode/ui/components/ui/spinner';
import { useTheme } from '@colanode/ui/contexts/theme';
import { DiagramLanguage } from '@colanode/ui/lib/diagram-languages';
import { svgToDataUrl } from '@colanode/ui/lib/svg';
import { cn } from '@colanode/ui/lib/utils';

interface DiagramPreviewProps {
  language: DiagramLanguage;
  code: string;
  // Delay before re-rendering after `code` changes (useful for live editing).
  debounceMs?: number;
  // Scale applied to the natural size of the diagram. When omitted the
  // diagram is shrunk to fit the available width.
  zoom?: number;
  // The diagram fills its parent and can be moved with the mouse (drag)
  // and zoomed with the wheel. `onZoomChange` receives the new zoom.
  interactive?: boolean;
  onZoomChange?: (zoom: number | undefined) => void;
  className?: string;
}

interface PreviewState {
  // Last successful rendering, kept while the code contains an error so the
  // diagram does not flicker away on every typo.
  src: string | null;
  error: string | null;
  pending: boolean;
}

interface NaturalSize {
  src: string;
  width: number;
  height: number;
}

export const DiagramPreview = ({
  language,
  code,
  debounceMs = 0,
  zoom,
  interactive,
  onZoomChange,
  className,
}: DiagramPreviewProps) => {
  const theme = useTheme();
  const dark = theme.mode === 'dark';
  const [state, setState] = useState<PreviewState>({
    src: null,
    error: null,
    pending: true,
  });
  const [naturalSize, setNaturalSize] = useState<NaturalSize | null>(null);

  useEffect(() => {
    let cancelled = false;
    setState((previous) => ({ ...previous, pending: true }));

    const timeout = setTimeout(() => {
      language
        .render(code, { dark })
        .then((svg) => {
          if (!cancelled) {
            setState({ src: svgToDataUrl(svg), error: null, pending: false });
          }
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            setState((previous) => ({
              src: previous.src,
              error: error instanceof Error ? error.message : String(error),
              pending: false,
            }));
          }
        });
    }, debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [language, code, dark, debounceMs]);

  if (!state.src) {
    if (state.error) {
      return <DiagramError message={state.error} className={className} />;
    }

    return (
      <div
        className={cn(
          'flex items-center justify-center p-6 text-muted-foreground',
          className
        )}
      >
        <Spinner />
      </div>
    );
  }

  if (interactive) {
    return (
      <PannableDiagram
        src={state.src}
        alt={`${language.name} diagram`}
        error={state.error}
        zoom={zoom}
        onZoomChange={onZoomChange}
        className={className}
      />
    );
  }

  const size =
    zoom !== undefined && naturalSize?.src === state.src
      ? {
          width: naturalSize.width * zoom,
          height: naturalSize.height * zoom,
        }
      : undefined;

  return (
    <div className={cn('flex flex-col items-center gap-3', className)}>
      {state.error && <DiagramError message={state.error} stale />}
      <img
        src={state.src}
        alt={`${language.name} diagram`}
        draggable={false}
        onLoad={(event) => {
          const image = event.currentTarget;
          setNaturalSize({
            src: image.currentSrc || image.src,
            width: image.naturalWidth,
            height: image.naturalHeight,
          });
        }}
        style={size ? { width: size.width, height: size.height } : undefined}
        className={cn(
          'max-w-none',
          !size && 'max-w-full h-auto',
          state.error && 'opacity-50'
        )}
      />
    </div>
  );
};

interface DiagramErrorProps {
  message: string;
  // The displayed diagram is the last valid one, not the current code.
  stale?: boolean;
  className?: string;
}

const DiagramError = ({ message, stale, className }: DiagramErrorProps) => {
  return (
    <pre
      className={cn(
        'w-full text-xs text-destructive whitespace-pre-wrap rounded-md border border-destructive/40 p-3',
        className
      )}
    >
      {stale && (
        <span className="mb-1 block font-sans font-medium">
          Showing the last valid diagram:
        </span>
      )}
      {message}
    </pre>
  );
};

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8;
const FIT_MARGIN = 32;

interface PannableDiagramProps {
  src: string;
  alt: string;
  error: string | null;
  zoom: number | undefined;
  onZoomChange?: (zoom: number | undefined) => void;
  className?: string;
}

// Diagram in a viewport: the wheel zooms around the pointer, dragging moves
// it, a double click brings it back to the fitted view.
const PannableDiagram = ({
  src,
  alt,
  error,
  zoom,
  onZoomChange,
  className,
}: PannableDiagramProps) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [natural, setNatural] = useState<NaturalSize | null>(null);
  // Offset of the diagram from the center of the viewport.
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const element = viewportRef.current;
    if (!element) {
      return;
    }

    const observer = new ResizeObserver(() =>
      setViewport({ width: element.clientWidth, height: element.clientHeight })
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const loaded = natural?.src === src ? natural : null;
  const fitScale = loaded
    ? Math.min(
        1,
        Math.max(viewport.width - FIT_MARGIN, 1) / loaded.width,
        Math.max(viewport.height - FIT_MARGIN, 1) / loaded.height
      )
    : 1;
  const scale = zoom ?? fitScale;

  // The fitted view is centered again when the zoom goes back to "fit".
  useEffect(() => {
    if (zoom === undefined) {
      setPan({ x: 0, y: 0 });
    }
  }, [zoom]);

  const latest = useRef({ scale, pan, loaded, viewport, onZoomChange });
  latest.current = { scale, pan, loaded, viewport, onZoomChange };

  // Not a React handler: wheel listeners must be non passive to keep the
  // page from scrolling.
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) {
      return;
    }

    const onWheel = (event: WheelEvent) => {
      const { scale, pan, loaded, viewport, onZoomChange } = latest.current;
      if (!loaded) {
        return;
      }

      event.preventDefault();
      const next = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, scale * Math.exp(-event.deltaY * 0.0015))
      );
      if (next === scale) {
        return;
      }

      // Keeps the point under the pointer still.
      const rect = element.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const left = viewport.width / 2 - (loaded.width * scale) / 2 + pan.x;
      const top = viewport.height / 2 - (loaded.height * scale) / 2 + pan.y;
      const u = (px - left) / scale;
      const v = (py - top) / scale;
      setPan({
        x: px - u * next - (viewport.width / 2 - (loaded.width * next) / 2),
        y: py - v * next - (viewport.height / 2 - (loaded.height * next) / 2),
      });
      onZoomChange?.(next);
    };

    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }

    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { x: event.clientX - pan.x, y: event.clientY - pan.y };
    setDragging(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current) {
      setPan({
        x: event.clientX - drag.current.x,
        y: event.clientY - drag.current.y,
      });
    }
  };

  const stopDragging = () => {
    drag.current = null;
    setDragging(false);
  };

  return (
    <div
      ref={viewportRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      onDoubleClick={() => {
        setPan({ x: 0, y: 0 });
        onZoomChange?.(undefined);
      }}
      className={cn(
        'relative h-full w-full touch-none select-none overflow-hidden',
        dragging ? 'cursor-grabbing' : 'cursor-grab',
        className
      )}
    >
      {error && (
        <div className="absolute inset-x-0 top-0 z-10 p-2">
          <DiagramError message={error} stale className="bg-background" />
        </div>
      )}
      <img
        src={src}
        alt={alt}
        draggable={false}
        onLoad={(event) => {
          const image = event.currentTarget;
          setNatural({
            src: image.currentSrc || image.src,
            width: image.naturalWidth,
            height: image.naturalHeight,
          });
        }}
        style={
          loaded
            ? {
                position: 'absolute',
                left: viewport.width / 2 - (loaded.width * scale) / 2 + pan.x,
                top: viewport.height / 2 - (loaded.height * scale) / 2 + pan.y,
                width: loaded.width * scale,
                height: loaded.height * scale,
              }
            : { visibility: 'hidden' }
        }
        className={cn('max-w-none', error && 'opacity-50')}
      />
    </div>
  );
};

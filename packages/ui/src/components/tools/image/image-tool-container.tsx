import { Download, ImageUp } from 'lucide-react';
import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react';

import { ToolContainer } from '@colanode/ui/components/tools/tool-container';
import { ToolSegmented } from '@colanode/ui/components/tools/tool-segmented';
import { Button } from '@colanode/ui/components/ui/button';
import { Input } from '@colanode/ui/components/ui/input';
import { Label } from '@colanode/ui/components/ui/label';
import { downloadBlob } from '@colanode/ui/lib/download';
import {
  convertedFileName,
  fitWidth,
  formatBytes,
  ImageFormat,
  imageFormats,
} from '@colanode/ui/lib/image-convert';

const MAX_SOURCE_SIZE = 25 * 1024 * 1024;

interface Source {
  file: File;
  bitmap: ImageBitmap;
}

interface Result {
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

export const ImageToolContainer = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [format, setFormat] = useState<ImageFormat>('image/webp');
  const [quality, setQuality] = useState(80);
  const [maxWidth, setMaxWidth] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const load = async (file: File) => {
    setError(null);
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      setError('Choose a PNG, JPEG, WebP or GIF image.');
      return;
    }

    if (file.size > MAX_SOURCE_SIZE) {
      setError('The image is too large (25 MB max).');
      return;
    }

    try {
      const bitmap = await createImageBitmap(file);
      setSource((previous) => {
        previous?.bitmap.close();
        return { file, bitmap };
      });
    } catch {
      setError(`Could not read ${file.name}.`);
    }
  };

  // Converts again whenever the source or an option changes.
  useEffect(() => {
    if (!source) {
      return;
    }

    let cancelled = false;
    const { width, height } = fitWidth(
      source.bitmap.width,
      source.bitmap.height,
      maxWidth
    );
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }

    // JPEG has no transparency: fill with white instead of black.
    if (format === 'image/jpeg') {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(source.bitmap, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (cancelled) {
          return;
        }
        if (!blob) {
          setError('This browser cannot export this format.');
          return;
        }
        setError(null);
        setResult((previous) => {
          if (previous) {
            URL.revokeObjectURL(previous.url);
          }
          return { blob, url: URL.createObjectURL(blob), width, height };
        });
      },
      format,
      quality / 100
    );

    return () => {
      cancelled = true;
    };
  }, [source, format, quality, maxWidth]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      void load(file);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) {
      void load(file);
    }
  };

  return (
    <ToolContainer>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 lg:px-10">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-8 text-center ${
            dragging ? 'border-primary bg-primary/5' : 'border-input'
          }`}
        >
          <ImageUp className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Drop an image here (PNG, JPEG, WebP, GIF)
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => inputRef.current?.click()}
          >
            Choose an image
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={handleChange}
          />
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        {source && (
          <>
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex flex-col gap-2">
                <Label>Format</Label>
                <ToolSegmented
                  value={format}
                  onChange={setFormat}
                  options={imageFormats.map((f) => ({
                    value: f.id,
                    label: f.label,
                  }))}
                  aria-label="Format"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="image-max-width">
                  Max width (px, 0 = keep)
                </Label>
                <Input
                  id="image-max-width"
                  type="number"
                  min={0}
                  max={10000}
                  value={maxWidth}
                  onChange={(event) =>
                    setMaxWidth(
                      Math.min(
                        10000,
                        Math.max(0, Number(event.target.value) || 0)
                      )
                    )
                  }
                  className="w-40"
                />
              </div>
              {format !== 'image/png' && (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="image-quality">Quality ({quality}%)</Label>
                  <input
                    id="image-quality"
                    type="range"
                    min={10}
                    max={100}
                    value={quality}
                    onChange={(event) => setQuality(Number(event.target.value))}
                    className="w-40 accent-primary"
                  />
                </div>
              )}
            </div>

            {result && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                  <span>
                    {source.bitmap.width}×{source.bitmap.height} ·{' '}
                    {formatBytes(source.file.size)}
                  </span>
                  <span>→</span>
                  <span className="font-medium text-foreground">
                    {result.width}×{result.height} ·{' '}
                    {formatBytes(result.blob.size)}
                    {source.file.size > 0 &&
                      ` (${Math.round((result.blob.size / source.file.size) * 100)}%)`}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    className="ml-auto"
                    onClick={() =>
                      downloadBlob(
                        result.blob,
                        convertedFileName(source.file.name, format)
                      )
                    }
                  >
                    <Download className="size-4" />
                    Download
                  </Button>
                </div>
                <div className="rounded-md border bg-[repeating-conic-gradient(#8881_0%_25%,transparent_0%_50%)] bg-[length:16px_16px] p-2">
                  <img
                    src={result.url}
                    alt="Converted"
                    className="mx-auto max-h-96 max-w-full object-contain"
                  />
                </div>
              </div>
            )}
          </>
        )}
        <p className="text-xs text-muted-foreground">
          The image is converted in your browser: it is never uploaded.
        </p>
      </div>
    </ToolContainer>
  );
};

// Pure helpers of the image converter tool.

export type ImageFormat = 'image/webp' | 'image/jpeg' | 'image/png';

export const imageFormats: { id: ImageFormat; label: string; ext: string }[] = [
  { id: 'image/webp', label: 'WebP', ext: 'webp' },
  { id: 'image/jpeg', label: 'JPEG', ext: 'jpg' },
  { id: 'image/png', label: 'PNG', ext: 'png' },
];

// Size fitting in `maxWidth` (0 = no limit), ratio kept, never enlarged.
export const fitWidth = (
  width: number,
  height: number,
  maxWidth: number
): { width: number; height: number } => {
  if (maxWidth <= 0 || width <= maxWidth) {
    return { width, height };
  }

  return {
    width: maxWidth,
    height: Math.max(1, Math.round((height * maxWidth) / width)),
  };
};

export const convertedFileName = (
  name: string,
  format: ImageFormat
): string => {
  const ext = imageFormats.find((f) => f.id === format)?.ext ?? 'png';
  return `${name.replace(/\.[^.]+$/, '') || 'image'}.${ext}`;
};

export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
};

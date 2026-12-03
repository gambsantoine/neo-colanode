import { Check, Copy, ExternalLink, Globe, Link2, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { LocalWikiNode } from '@colanode/client/types';
import {
  colorContrast,
  hasNodeRole,
  isValidWikiSlug,
  isWikiColor,
  MIN_TEXT_CONTRAST,
  NodeRole,
  slugify,
  WikiAccess,
  WikiColors,
} from '@colanode/core';
import { Button } from '@colanode/ui/components/ui/button';
import { Input } from '@colanode/ui/components/ui/input';
import { Label } from '@colanode/ui/components/ui/label';
import { WikiPublicationNotice } from '@colanode/ui/components/wikis/wiki-publication-notice';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import { useDebouncedValue } from '@colanode/ui/hooks/use-debounced-value';
import { useMutation } from '@colanode/ui/hooks/use-mutation';
import { useQuery } from '@colanode/ui/hooks/use-query';
import { cn } from '@colanode/ui/lib/utils';

type PublicationMode = 'private' | WikiAccess;

const MODES: {
  value: PublicationMode;
  label: string;
  description: string;
  icon: typeof Lock;
}[] = [
  {
    value: 'private',
    label: 'Private',
    description:
      'Only the collaborators of this wiki can read it, in Colanode.',
    icon: Lock,
  },
  {
    value: 'link',
    label: 'Anyone with the link',
    description:
      'People with the secret access link can read it, without an account. Not indexed by search engines.',
    icon: Link2,
  },
  {
    value: 'public',
    label: 'Public',
    description:
      'Anyone can read it at its address. Search engines can index it.',
    icon: Globe,
  },
];

const NO_COLORS: WikiColors = { accent: null, background: null, text: null };

// What the reader uses without a chosen color.
const DEFAULT_COLORS = {
  accent: '#171717',
  background: '#ffffff',
  text: '#0a0a0a',
};

const COLOR_FIELDS: { key: keyof WikiColors; label: string; help: string }[] = [
  { key: 'accent', label: 'Accent', help: 'Links, active entries, buttons' },
  { key: 'background', label: 'Background', help: 'Page background' },
  { key: 'text', label: 'Text', help: 'Body text' },
];

const sameColors = (a: WikiColors, b: WikiColors) =>
  a.accent === b.accent && a.background === b.background && a.text === b.text;

const ColorField = ({
  id,
  label,
  help,
  value,
  fallback,
  onChange,
}: {
  id: string;
  label: string;
  help: string;
  value: string | null;
  fallback: string;
  onChange: (value: string | null) => void;
}) => {
  const [draft, setDraft] = useState(value ?? '');
  useEffect(() => setDraft(value ?? ''), [value]);

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} color`}
          value={value ?? fallback}
          onChange={(event) => onChange(event.target.value.toLowerCase())}
          className="h-9 w-10 shrink-0 cursor-pointer rounded-md border bg-transparent p-1"
        />
        <Input
          id={id}
          value={draft}
          placeholder="Default"
          maxLength={7}
          className="font-mono"
          onChange={(event) => {
            const next = event.target.value.trim();
            setDraft(next);
            if (next === '') {
              onChange(null);
            } else if (isWikiColor(next)) {
              onChange(next.toLowerCase());
            }
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={value === null}
          onClick={() => onChange(null)}
        >
          Reset
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{help}</p>
    </div>
  );
};

const WikiColorSettings = ({
  colors,
  onChange,
}: {
  colors: WikiColors;
  onChange: (colors: WikiColors) => void;
}) => {
  const background = colors.background ?? DEFAULT_COLORS.background;
  const text = colors.text ?? DEFAULT_COLORS.text;
  const accent = colors.accent ?? DEFAULT_COLORS.accent;
  const textContrast = colorContrast(background, text);
  const accentContrast = colorContrast(background, accent);
  const weak =
    textContrast < MIN_TEXT_CONTRAST || accentContrast < MIN_TEXT_CONTRAST;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-sm font-medium">Colors</h3>
        <p className="text-xs text-muted-foreground">
          Applied to the published wiki, in light and dark mode. Leave empty to
          follow the default theme.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {COLOR_FIELDS.map((field) => (
          <ColorField
            key={field.key}
            id={`wiki-color-${field.key}`}
            label={field.label}
            help={field.help}
            value={colors[field.key]}
            fallback={DEFAULT_COLORS[field.key]}
            onChange={(value) => onChange({ ...colors, [field.key]: value })}
          />
        ))}
      </div>
      <div
        className="rounded-md border p-4 text-sm"
        style={{ backgroundColor: background, color: text }}
        aria-label="Preview"
      >
        <p className="font-semibold">Preview</p>
        <p>
          Body text with a{' '}
          <span style={{ color: accent }} className="underline">
            link
          </span>
          .
        </p>
      </div>
      {weak && (
        <p role="alert" className="text-xs text-amber-600">
          These colors are hard to read together (contrast{' '}
          {Math.min(textContrast, accentContrast).toFixed(1)}:1, at least{' '}
          {MIN_TEXT_CONTRAST}:1 recommended).
        </p>
      )}
    </div>
  );
};

const CopyField = ({ id, value }: { id: string; value: string }) => {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Could not copy. Select the address and copy it.');
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Input id={id} value={value} readOnly className="font-mono text-xs" />
      <Button type="button" variant="outline" size="icon" onClick={copy}>
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      </Button>
      <Button type="button" variant="outline" size="icon" asChild>
        <a href={value} target="_blank" rel="noreferrer" aria-label="Open">
          <ExternalLink className="size-4" />
        </a>
      </Button>
    </div>
  );
};

interface WikiPublicationProps {
  wiki: LocalWikiNode;
  role: NodeRole;
}

export const WikiPublication = ({ wiki, role }: WikiPublicationProps) => {
  const workspace = useWorkspace();
  const isAdmin = hasNodeRole(role, 'admin');
  const { mutate, isPending } = useMutation();

  const publicationQuery = useQuery(
    { type: 'wiki.publication.get', userId: workspace.userId, wikiId: wiki.id },
    { enabled: isAdmin }
  );
  const publication = publicationQuery.data?.publication ?? null;

  const [mode, setMode] = useState<PublicationMode>('private');
  const [slug, setSlug] = useState(() => slugify(wiki.name));
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [colors, setColors] = useState<WikiColors>(NO_COLORS);

  const savedColors = publication?.colors ?? NO_COLORS;
  useEffect(() => {
    if (publication) {
      setMode(publication.access);
      // The address of a wiki shared by link is internal: never edited.
      if (publication.access === 'public') {
        setSlug(publication.slug);
      }
      setColors(publication.colors ?? NO_COLORS);
    }
  }, [
    publication?.access,
    publication?.slug,
    publication?.colors?.accent,
    publication?.colors?.background,
    publication?.colors?.text,
  ]);

  const normalizedSlug = slug.trim().toLowerCase();
  const debouncedSlug = useDebouncedValue(normalizedSlug, 400);
  const slugValid = isValidWikiSlug(normalizedSlug);
  const availabilityQuery = useQuery(
    {
      type: 'wiki.slug.availability',
      userId: workspace.userId,
      wikiId: wiki.id,
      slug: debouncedSlug,
    },
    {
      // Only once the stored publication is known and typing has paused:
      // otherwise the address derived from the name is checked for nothing.
      enabled:
        isAdmin &&
        publicationQuery.data !== undefined &&
        mode === 'public' &&
        debouncedSlug === normalizedSlug &&
        isValidWikiSlug(debouncedSlug) &&
        debouncedSlug !== publication?.slug,
    }
  );
  const slugTaken =
    availabilityQuery.data?.slug === normalizedSlug &&
    availabilityQuery.data.available === false;

  if (!isAdmin) {
    return (
      <p className="text-sm text-muted-foreground">
        Only the admins of this wiki can publish it or change how it is shared.
      </p>
    );
  }

  const isDirty =
    (publication?.access ?? 'private') !== mode ||
    (mode !== 'private' &&
      ((mode === 'public' && publication?.slug !== normalizedSlug) ||
        !sameColors(colors, savedColors)));

  const save = () => {
    if (mode === 'private') {
      mutate({
        input: {
          type: 'wiki.publication.delete',
          userId: workspace.userId,
          wikiId: wiki.id,
        },
        onSuccess() {
          setLinkUrl(null);
          publicationQuery.refetch();
          toast.success('The wiki is private again.');
        },
        onError(error) {
          toast.error(error.message);
        },
      });
      return;
    }

    mutate({
      input: {
        type: 'wiki.publication.update',
        userId: workspace.userId,
        wikiId: wiki.id,
        ...(mode === 'public' ? { slug: normalizedSlug } : {}),
        access: mode,
        colors,
      },
      onSuccess(output) {
        publicationQuery.refetch();
        if (output.access === 'link' && !output.hasLink) {
          createLink();
        }
        toast.success(
          output.access === 'public'
            ? 'The wiki is public.'
            : 'The wiki can be read with its access link.'
        );
      },
      onError(error) {
        toast.error(error.message);
      },
    });
  };

  const createLink = () => {
    mutate({
      input: {
        type: 'wiki.publication.link.create',
        userId: workspace.userId,
        wikiId: wiki.id,
      },
      onSuccess(output) {
        setLinkUrl(output.linkUrl);
        publicationQuery.refetch();
      },
      onError(error) {
        toast.error(error.message);
      },
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
        {MODES.map((item) => (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={mode === item.value}
            onClick={() => setMode(item.value)}
            className={cn(
              'flex flex-col items-start gap-1 rounded-md border p-3 text-left cursor-pointer transition-colors',
              mode === item.value
                ? 'border-primary bg-accent'
                : 'border-border hover:bg-accent/50'
            )}
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              <item.icon className="size-4" />
              {item.label}
            </span>
            <span className="text-xs text-muted-foreground">
              {item.description}
            </span>
          </button>
        ))}
      </div>

      {mode === 'public' && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="wiki-slug">Address</Label>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground whitespace-nowrap">
              /wiki/
            </span>
            <Input
              id="wiki-slug"
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              placeholder="product-docs"
              className="font-mono"
            />
          </div>
          <p
            className={cn(
              'text-xs',
              !slugValid || slugTaken ? 'text-red-600' : 'text-muted-foreground'
            )}
          >
            {!slugValid
              ? 'Use 3 to 64 lowercase letters, digits and dashes.'
              : slugTaken
                ? 'This address is already used by another wiki.'
                : 'Pages get readable addresses from their names, for example /wiki/' +
                  normalizedSlug +
                  '/getting-started.'}
          </p>
        </div>
      )}

      {mode !== 'private' && (
        <WikiColorSettings colors={colors} onChange={setColors} />
      )}

      {mode !== 'private' && <WikiPublicationNotice wikiId={wiki.id} />}

      <div className="flex justify-end">
        <Button
          type="button"
          onClick={save}
          disabled={
            isPending ||
            !isDirty ||
            (mode === 'public' && (!slugValid || slugTaken))
          }
        >
          {mode === 'private'
            ? publication
              ? 'Unpublish'
              : 'Save'
            : publication
              ? 'Update publication'
              : 'Publish'}
        </Button>
      </div>

      {publication && (
        <div className="flex flex-col gap-4 rounded-md border p-4">
          {publication.access === 'public' && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="wiki-url">Public address</Label>
              <CopyField id="wiki-url" value={publication.url} />
            </div>
          )}

          {publication.access === 'link' && (
            <div className="flex flex-col gap-2">
              <Label htmlFor="wiki-link">Access link</Label>
              {linkUrl ? (
                <>
                  <CopyField id="wiki-link" value={linkUrl} />
                  <p className="text-xs text-muted-foreground">
                    Copy this link now: it is shown only once. Share it with the
                    people who should read the wiki.
                  </p>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {publication.hasLink
                    ? 'An access link exists. For security it is not shown again. Create a new one to share it; the previous link stops working.'
                    : 'No access link yet.'}
                </p>
              )}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={createLink}
                  disabled={isPending}
                >
                  {publication.hasLink
                    ? 'Create a new link'
                    : 'Create the link'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

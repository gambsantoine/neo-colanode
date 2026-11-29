import { Download } from 'lucide-react';
import { ReactNode, useEffect, useState } from 'react';

import type { WikiBlock, WikiFileRef, WikiInline } from '@colanode/core';
import { fetchWikiFile } from '@colanode/web/wiki/api';
import { Link } from '@colanode/web/wiki/router';
import { readerHref } from '@colanode/web/wiki/routes';

const formatSize = (size: number) => {
  if (size < 1024) {
    return `${size} o`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(0)} Ko`;
  }

  return `${(size / 1024 / 1024).toFixed(1)} Mo`;
};

const saveBlob = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

export const FileDownload = ({
  slug,
  file,
  children,
}: {
  slug: string;
  file: WikiFileRef;
  children?: ReactNode;
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <button
      type="button"
      className="inline-flex items-center gap-2 text-primary underline-offset-2 hover:underline"
      onClick={async () => {
        try {
          setFailed(false);
          saveBlob(await fetchWikiFile(slug, file), file.name);
        } catch {
          setFailed(true);
        }
      }}
    >
      {children ?? (
        <>
          <Download className="size-4" />
          <span>{file.name}</span>
          <span className="text-xs text-muted-foreground">
            {formatSize(file.size)}
          </span>
        </>
      )}
      {failed && <span className="text-xs text-destructive">Échec</span>}
    </button>
  );
};

const FileImage = ({ slug, file }: { slug: string; file: WikiFileRef }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    fetchWikiFile(slug, file)
      .then((blob) => {
        if (cancelled) {
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [slug, file.id, file.name]);

  if (failed) {
    return <FileDownload slug={slug} file={file} />;
  }

  return url ? (
    <img src={url} alt={file.name} className="h-auto max-w-full rounded-md" />
  ) : (
    <div className="h-32 animate-pulse rounded-md bg-muted" />
  );
};

export const FileView = ({
  slug,
  file,
}: {
  slug: string;
  file: WikiFileRef;
}) =>
  file.image ? (
    <figure className="my-4">
      <FileImage slug={slug} file={file} />
    </figure>
  ) : (
    <div className="my-2">
      <FileDownload slug={slug} file={file} />
    </div>
  );

const InlineView = ({ inline }: { inline: WikiInline }) => {
  if (inline.type === 'hardBreak') {
    return <br />;
  }

  if (inline.type === 'mention') {
    return (
      <span className="rounded bg-primary/10 px-1 text-primary">
        @{inline.name}
      </span>
    );
  }

  let node: ReactNode = inline.text ?? '';
  for (const mark of inline.marks ?? []) {
    switch (mark.type) {
      case 'bold':
        node = <strong>{node}</strong>;
        break;
      case 'italic':
        node = <em>{node}</em>;
        break;
      case 'underline':
        node = <u>{node}</u>;
        break;
      case 'strike':
        node = <s>{node}</s>;
        break;
      case 'code':
        node = (
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">
            {node}
          </code>
        );
        break;
      case 'highlight':
        node = (
          <mark className="bg-yellow-200 dark:bg-yellow-700/60">{node}</mark>
        );
        break;
      case 'link':
        // The server already filters links; this is a second barrier.
        if (!/^(https?:|mailto:)/i.test(mark.href ?? '')) {
          break;
        }
        node = (
          <a
            href={mark.href}
            rel="noopener noreferrer nofollow"
            target="_blank"
            className="text-primary underline underline-offset-2"
          >
            {node}
          </a>
        );
        break;
    }
  }

  return <>{node}</>;
};

const Inlines = ({ content }: { content?: WikiInline[] }) => (
  <>
    {(content ?? []).map((inline, index) => (
      <InlineView key={index} inline={inline} />
    ))}
  </>
);

const HEADING_CLASSES: Record<number, string> = {
  2: 'mt-8 mb-3 text-2xl font-semibold',
  3: 'mt-6 mb-2 text-xl font-semibold',
  4: 'mt-5 mb-2 text-lg font-semibold',
};

const BlockView = ({ block, slug }: { block: WikiBlock; slug: string }) => {
  const children = () => (
    <BlockList blocks={block.children ?? []} slug={slug} />
  );

  switch (block.type) {
    case 'paragraph':
      return (
        <p className="my-3 leading-7">
          <Inlines content={block.content} />
        </p>
      );
    case 'heading': {
      const level = Number(block.attrs?.level) || 2;
      const anchor = String(block.attrs?.anchor ?? '');
      const Tag = `h${Math.min(Math.max(level, 2), 4)}` as 'h2' | 'h3' | 'h4';
      return (
        <Tag
          id={anchor}
          className={`group scroll-mt-20 ${HEADING_CLASSES[level]}`}
        >
          <a
            href={`#${anchor}`}
            aria-hidden="true"
            className="mr-2 text-muted-foreground opacity-0 group-hover:opacity-100"
          >
            #
          </a>
          <Inlines content={block.content} />
        </Tag>
      );
    }
    case 'blockquote':
      return (
        <blockquote className="my-4 border-l-4 pl-4 text-muted-foreground">
          {children()}
        </blockquote>
      );
    case 'bulletList':
      return <ul className="my-3 list-disc pl-6">{children()}</ul>;
    case 'orderedList':
      return <ol className="my-3 list-decimal pl-6">{children()}</ol>;
    case 'listItem':
      return <li>{children()}</li>;
    case 'taskList':
      return <ul className="my-3 space-y-1">{children()}</ul>;
    case 'taskItem': {
      const checked = block.attrs?.checked === true;
      return (
        <li className="flex items-start gap-2">
          <span
            role="img"
            aria-label={checked ? 'Fait' : 'À faire'}
            className="mt-1.5 flex size-4 shrink-0 items-center justify-center rounded border text-xs"
          >
            {checked ? '✓' : ''}
          </span>
          <div className={checked ? 'text-muted-foreground line-through' : ''}>
            {children()}
          </div>
        </li>
      );
    }
    case 'horizontalRule':
      return <hr className="my-6" />;
    case 'codeBlock':
    case 'plantuml': {
      const language =
        block.type === 'plantuml'
          ? 'PlantUML'
          : String(block.attrs?.language ?? '');
      const code = String(block.attrs?.code ?? '');
      return (
        <div className="my-4 overflow-hidden rounded-md border bg-muted/40">
          {language && (
            <div className="border-b px-3 py-1 text-xs text-muted-foreground">
              {language}
            </div>
          )}
          <pre className="overflow-x-auto p-3 text-sm">
            <code className="font-mono">{code}</code>
          </pre>
        </div>
      );
    }
    case 'table':
      return (
        <div className="my-4 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <tbody>{children()}</tbody>
          </table>
        </div>
      );
    case 'tableRow':
      return <tr>{children()}</tr>;
    case 'tableHeader':
    case 'tableCell': {
      const Tag = block.type === 'tableHeader' ? 'th' : 'td';
      return (
        <Tag
          colSpan={Number(block.attrs?.colspan) || undefined}
          rowSpan={Number(block.attrs?.rowspan) || undefined}
          className={`border px-3 py-1.5 text-left align-top ${block.type === 'tableHeader' ? 'bg-muted/50 font-medium' : ''}`}
        >
          {children()}
        </Tag>
      );
    }
    case 'file':
      return block.file ? <FileView slug={slug} file={block.file} /> : null;
    case 'nodeLink':
      return block.link ? (
        <Link
          href={readerHref(slug, block.link.path)}
          className="my-2 flex items-center gap-2 rounded-md border px-3 py-2 hover:bg-muted"
        >
          <span className="text-xs uppercase text-muted-foreground">
            {block.link.nodeType === 'folder' ? 'Dossier' : 'Page'}
          </span>
          {block.link.name}
        </Link>
      ) : null;
    default:
      return children();
  }
};

export const BlockList = ({
  blocks,
  slug,
}: {
  blocks: WikiBlock[];
  slug: string;
}) => (
  <>
    {blocks.map((block) => (
      <BlockView key={block.id} block={block} slug={slug} />
    ))}
  </>
);

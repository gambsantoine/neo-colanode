import {
  Block,
  BlockLeaf,
  slugify,
  uniqueSlug,
  WikiBlock,
  WikiFileRef,
  WikiHeadingRef,
  WikiInline,
} from '@colanode/core';
import { isSafeUrl } from '@colanode/server/lib/wikis/html';

export interface WikiLinkTarget {
  // Path of the page inside the wiki ('' for its home).
  path: string;
  name: string;
  type: string;
}

export interface BlockRenderContext {
  // Link to another node of the published wiki, null when it is not public.
  nodeLink: (nodeId: string) => WikiLinkTarget | null;
  file: (fileId: string) => WikiFileRef | null;
  userName: (userId: string) => string | null;
}

export type WikiHeading = WikiHeadingRef;

export interface RenderedDocument {
  blocks: WikiBlock[];
  headings: WikiHeading[];
}

// Images that browsers display safely. SVG is excluded on purpose: it can
// carry scripts and is always served as a download.
export const INLINE_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
]);

const HEADING_LEVELS: Record<string, number> = {
  heading1: 2,
  heading2: 3,
  heading3: 4,
};

// Containers whose children are rendered as they are.
const CONTAINER_TYPES = new Set([
  'blockquote',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
]);

const plainText = (leafs: BlockLeaf[] | null | undefined) =>
  (leafs ?? []).map((leaf) => leaf.text ?? '').join('');

class BlockRenderer {
  private readonly childrenByParent = new Map<string, Block[]>();
  private readonly headingIds = new Set<string>();
  public readonly headings: WikiHeading[] = [];

  constructor(
    blocks: Record<string, Block>,
    private readonly context: BlockRenderContext
  ) {
    for (const block of Object.values(blocks)) {
      const list = this.childrenByParent.get(block.parentId) ?? [];
      list.push(block);
      this.childrenByParent.set(block.parentId, list);
    }

    for (const list of this.childrenByParent.values()) {
      list.sort((a, b) => (a.index < b.index ? -1 : a.index > b.index ? 1 : 0));
    }
  }

  public renderChildren(parentId: string, depth = 0): WikiBlock[] {
    // Documents are shallow; the limit protects against corrupted cycles.
    if (depth > 50) {
      return [];
    }

    const rendered: WikiBlock[] = [];
    for (const block of this.childrenByParent.get(parentId) ?? []) {
      rendered.push(...this.renderBlock(block, depth));
    }

    return rendered;
  }

  private renderBlock(block: Block, depth: number): WikiBlock[] {
    const children = () => this.renderChildren(block.id, depth + 1);
    const inline = () => this.renderLeafs(block.content);

    switch (block.type) {
      case 'paragraph':
        return [{ type: 'paragraph', id: block.id, content: inline() }];
      case 'heading1':
      case 'heading2':
      case 'heading3': {
        const level = HEADING_LEVELS[block.type]!;
        const text = plainText(block.content);
        const anchor = uniqueSlug(slugify(text) || 'section', this.headingIds);
        this.headingIds.add(anchor);
        this.headings.push({ id: anchor, level, text });
        return [
          {
            type: 'heading',
            id: block.id,
            attrs: { level, anchor },
            content: inline(),
          },
        ];
      }
      case 'taskItem':
        return [
          {
            type: 'taskItem',
            id: block.id,
            attrs: { checked: block.attrs?.checked === true },
            children: children(),
          },
        ];
      case 'tableHeader':
      case 'tableCell': {
        const attrs: Record<string, unknown> = {};
        if (Number(block.attrs?.colspan) > 1) {
          attrs.colspan = Number(block.attrs?.colspan);
        }
        if (Number(block.attrs?.rowspan) > 1) {
          attrs.rowspan = Number(block.attrs?.rowspan);
        }

        return [
          { type: block.type, id: block.id, attrs, children: children() },
        ];
      }
      case 'horizontalRule':
        return [{ type: 'horizontalRule', id: block.id }];
      case 'codeBlock':
        return [
          {
            type: 'codeBlock',
            id: block.id,
            attrs: {
              language:
                typeof block.attrs?.language === 'string'
                  ? block.attrs.language
                  : '',
              code: plainText(block.content),
            },
          },
        ];
      case 'plantuml':
        return [
          {
            type: 'plantuml',
            id: block.id,
            attrs: {
              code:
                typeof block.attrs?.code === 'string' ? block.attrs.code : '',
            },
          },
        ];
      case 'file': {
        const file = this.context.file(block.id);
        return file ? [{ type: 'file', id: block.id, file }] : [];
      }
      case 'page':
      case 'folder': {
        const target = this.context.nodeLink(block.id);
        return target
          ? [
              {
                type: 'nodeLink',
                id: block.id,
                link: {
                  path: target.path,
                  name: target.name,
                  nodeType: target.type,
                },
              },
            ]
          : [];
      }
      case 'database':
        // Databases are not allowed in wikis and never published.
        return [];
      default:
        if (CONTAINER_TYPES.has(block.type)) {
          return [{ type: block.type, id: block.id, children: children() }];
        }

        // Unknown containers still show their content.
        return children();
    }
  }

  private renderLeafs(leafs: BlockLeaf[] | null | undefined): WikiInline[] {
    return (leafs ?? []).map((leaf) => this.renderLeaf(leaf));
  }

  private renderLeaf(leaf: BlockLeaf): WikiInline {
    if (leaf.type === 'hardBreak') {
      return { type: 'hardBreak' };
    }

    if (leaf.type === 'mention') {
      const target =
        typeof leaf.attrs?.target === 'string' ? leaf.attrs.target : null;
      return {
        type: 'mention',
        name: (target ? this.context.userName(target) : null) ?? 'utilisateur',
      };
    }

    const marks = (leaf.marks ?? []).flatMap((mark) => {
      if (mark.type === 'link') {
        // Only http(s) and mailto links are kept on public pages.
        return isSafeUrl(mark.attrs?.href)
          ? [{ type: 'link', href: mark.attrs!.href as string }]
          : [];
      }

      return [
        'bold',
        'italic',
        'underline',
        'strike',
        'code',
        'highlight',
      ].includes(mark.type)
        ? [{ type: mark.type }]
        : [];
    });

    return marks.length > 0
      ? { text: leaf.text ?? '', marks }
      : { text: leaf.text ?? '' };
  }
}

export const renderDocumentBlocks = (
  documentId: string,
  blocks: Record<string, Block> | null | undefined,
  context: BlockRenderContext
): RenderedDocument => {
  if (!blocks) {
    return { blocks: [], headings: [] };
  }

  const renderer = new BlockRenderer(blocks, context);
  const rendered = renderer.renderChildren(documentId);
  return { blocks: rendered, headings: renderer.headings };
};

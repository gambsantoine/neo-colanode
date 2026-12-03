import { describe, expect, it } from 'vitest';

import { Block, BlockLeaf, WikiFileRef } from '@colanode/core';
import {
  BlockRenderContext,
  INLINE_IMAGE_TYPES,
  renderDocumentBlocks,
} from '@colanode/server/lib/wikis/render-blocks';

const files: Record<string, WikiFileRef> = {
  png: {
    id: 'png',
    name: 'a "b".png',
    mimeType: 'image/png',
    size: 10,
    image: true,
  },
  ko: {
    id: 'ko',
    name: 'a.pdf',
    mimeType: 'application/pdf',
    size: 5420,
    image: false,
  },
};

const context: BlockRenderContext = {
  nodeLink: (id) => {
    if (id === 'page-ok') {
      return { path: 'page', name: 'Page <1>', type: 'page' };
    }
    if (id === 'folder-ok') {
      return { path: 'dir', name: 'Dir', type: 'folder' };
    }
    return null;
  },
  file: (id) => files[id] ?? null,
  userName: (id) => (id === 'u1' ? 'Ada <Lovelace>' : null),
};

let counter = 0;
const block = (
  type: string,
  parentId: string,
  extra: Partial<Block> = {}
): Block => ({
  id: extra.id ?? `b${counter++}`,
  type,
  parentId,
  index: extra.index ?? `a${String(counter).padStart(4, '0')}`,
  ...extra,
});

const text = (value: string, marks?: BlockLeaf['marks']): BlockLeaf => ({
  type: 'text',
  text: value,
  marks,
});

const render = (blocks: Block[]) =>
  renderDocumentBlocks(
    'doc',
    Object.fromEntries(blocks.map((b) => [b.id, b])),
    context
  );

const blocksOf = (blocks: Block[]) => render(blocks).blocks;

describe('renderDocumentBlocks', () => {
  it('returns empty output for missing blocks', () => {
    expect(renderDocumentBlocks('doc', null, context)).toEqual({
      blocks: [],
      headings: [],
    });
    expect(renderDocumentBlocks('doc', undefined, context)).toEqual({
      blocks: [],
      headings: [],
    });
    expect(renderDocumentBlocks('doc', {}, context).blocks).toEqual([]);
  });

  it('keeps root blocks sorted by index', () => {
    const result = blocksOf([
      block('paragraph', 'doc', { id: 'b', index: 'a2' }),
      block('paragraph', 'doc', { id: 'a', index: 'a1' }),
      block('paragraph', 'other', { id: 'x', index: 'a0' }),
    ]);
    expect(result.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('keeps blocks with equal indexes', () => {
    const result = blocksOf([
      block('paragraph', 'doc', { id: 'a', index: 'a1' }),
      block('paragraph', 'doc', { id: 'b', index: 'a1' }),
    ]);
    expect(result).toHaveLength(2);
  });

  it('returns text as data, never as markup', () => {
    const result = blocksOf([
      block('paragraph', 'doc', { content: [text('<b>1 & 2</b>')] }),
      block('paragraph', 'doc'),
    ]);
    expect(result).toMatchObject([
      { type: 'paragraph', content: [{ text: '<b>1 & 2</b>' }] },
      { type: 'paragraph', content: [] },
    ]);
  });

  describe('headings', () => {
    it('maps heading1-3 to levels 2-4 with anchors and collects them', () => {
      const result = render([
        block('heading1', 'doc', { content: [text('Hello World')] }),
        block('heading2', 'doc', { content: [text('Sub'), text(' title')] }),
        block('heading3', 'doc', { content: [text('Deep')] }),
      ]);

      expect(result.blocks).toMatchObject([
        { type: 'heading', attrs: { level: 2, anchor: 'hello-world' } },
        { type: 'heading', attrs: { level: 3, anchor: 'sub-title' } },
        { type: 'heading', attrs: { level: 4, anchor: 'deep' } },
      ]);
      expect(result.headings).toEqual([
        { id: 'hello-world', level: 2, text: 'Hello World' },
        { id: 'sub-title', level: 3, text: 'Sub title' },
        { id: 'deep', level: 4, text: 'Deep' },
      ]);
    });

    it('gives unique anchors to duplicate and empty headings', () => {
      const result = render([
        block('heading1', 'doc', { content: [text('Same')] }),
        block('heading1', 'doc', { content: [text('Same')] }),
        block('heading2', 'doc'),
        block('heading2', 'doc'),
      ]);
      expect(result.headings.map((heading) => heading.id)).toEqual([
        'same',
        'same-2',
        'section',
        'section-2',
      ]);
    });

    it('resets anchors between documents', () => {
      const heading = block('heading1', 'doc', { content: [text('Same')] });
      expect(render([heading]).headings[0]!.id).toBe('same');
      expect(render([heading]).headings[0]!.id).toBe('same');
    });
  });

  it('keeps quotes and lists with their children', () => {
    const quote = block('blockquote', 'doc', { id: 'q' });
    const list = block('bulletList', 'doc', { id: 'l' });
    const item = block('listItem', 'l', { id: 'i' });
    const result = blocksOf([
      quote,
      block('paragraph', 'q', { content: [text('Quoted')] }),
      list,
      item,
      block('paragraph', 'i', { content: [text('Item')] }),
      block('orderedList', 'doc'),
    ]);

    expect(result).toMatchObject([
      { type: 'blockquote', children: [{ type: 'paragraph' }] },
      {
        type: 'bulletList',
        children: [
          {
            type: 'listItem',
            children: [{ content: [{ text: 'Item' }] }],
          },
        ],
      },
      { type: 'orderedList', children: [] },
    ]);
  });

  it('keeps the state of task items', () => {
    const result = blocksOf([
      block('taskList', 'doc', { id: 'tl' }),
      block('taskItem', 'tl', { attrs: { checked: true } }),
      block('taskItem', 'tl', { attrs: { checked: 'yes' } }),
      block('taskItem', 'tl'),
    ]);
    expect(result[0]!.children!.map((item) => item.attrs!.checked)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('keeps horizontal rules', () => {
    expect(blocksOf([block('horizontalRule', 'doc')])).toMatchObject([
      { type: 'horizontalRule' },
    ]);
  });

  describe('code blocks', () => {
    it('keeps the code and its language', () => {
      const result = blocksOf([
        block('codeBlock', 'doc', {
          attrs: { language: 'ts' },
          content: [text('const a = "<x>";'), text('\nlet b')],
        }),
      ]);
      expect(result[0]!.attrs).toEqual({
        language: 'ts',
        code: 'const a = "<x>";\nlet b',
      });
    });

    it('handles code without language and without content', () => {
      const result = blocksOf([
        block('codeBlock', 'doc', { attrs: { language: 3 } }),
        block('codeBlock', 'doc'),
      ]);
      expect(result.map((item) => item.attrs)).toEqual([
        { language: '', code: '' },
        { language: '', code: '' },
      ]);
    });

    it('does not keep marks inside code', () => {
      const result = blocksOf([
        block('codeBlock', 'doc', {
          content: [text('x', [{ type: 'bold' }])],
        }),
      ]);
      expect(result[0]!.content).toBeUndefined();
      expect(result[0]!.attrs!.code).toBe('x');
    });
  });

  it('keeps the PlantUML source for the reader', () => {
    const result = blocksOf([
      block('plantuml', 'doc', { attrs: { code: 'A -> B : <b>' } }),
      block('plantuml', 'doc', { attrs: { code: 12 } }),
    ]);
    expect(result.map((item) => [item.type, item.attrs])).toEqual([
      ['plantuml', { code: 'A -> B : <b>' }],
      ['plantuml', { code: '' }],
    ]);
  });

  it('keeps tables with header, cells and spans', () => {
    const result = blocksOf([
      block('table', 'doc', { id: 't' }),
      block('tableRow', 't', { id: 'r' }),
      block('tableHeader', 'r', { attrs: { colspan: 2, rowspan: 1 } }),
      block('tableCell', 'r', { id: 'c', attrs: { rowspan: 3 } }),
      block('paragraph', 'c', { content: [text('Cell')] }),
    ]);

    const [header, cell] = result[0]!.children![0]!.children!;
    expect(result[0]!.type).toBe('table');
    expect(header).toMatchObject({
      type: 'tableHeader',
      attrs: { colspan: 2 },
    });
    expect(header!.attrs).not.toHaveProperty('rowspan');
    expect(cell).toMatchObject({
      type: 'tableCell',
      attrs: { rowspan: 3 },
      children: [{ content: [{ text: 'Cell' }] }],
    });
  });

  describe('files', () => {
    it('gives the reader what it needs to show or download a file', () => {
      const result = blocksOf([
        block('file', 'doc', { id: 'png' }),
        block('file', 'doc', { id: 'ko' }),
      ]);
      expect(result.map((item) => item.file)).toEqual([files.png, files.ko]);
    });

    it('accepts all inline image types but not SVG', () => {
      expect([...INLINE_IMAGE_TYPES].sort()).toEqual([
        'image/avif',
        'image/gif',
        'image/jpeg',
        'image/png',
        'image/webp',
      ]);
    });

    it('drops a file that is not public', () => {
      expect(blocksOf([block('file', 'doc', { id: 'secret' })])).toEqual([]);
    });
  });

  describe('node links', () => {
    it('keeps page and folder links as paths', () => {
      const result = blocksOf([
        block('page', 'doc', { id: 'page-ok' }),
        block('folder', 'doc', { id: 'folder-ok' }),
      ]);
      expect(result.map((item) => [item.type, item.link])).toEqual([
        ['nodeLink', { path: 'page', name: 'Page <1>', nodeType: 'page' }],
        ['nodeLink', { path: 'dir', name: 'Dir', nodeType: 'folder' }],
      ]);
    });

    it('drops the link when the target is not published', () => {
      expect(blocksOf([block('page', 'doc', { id: 'hidden' })])).toEqual([]);
    });
  });

  it('never keeps database blocks', () => {
    expect(blocksOf([block('database', 'doc', { id: 'db-ok' })])).toEqual([]);
  });

  it('keeps the content of unknown containers', () => {
    const result = blocksOf([
      block('callout', 'doc', { id: 'c' }),
      block('paragraph', 'c', { content: [text('Inside')] }),
    ]);
    expect(result).toMatchObject([
      { type: 'paragraph', content: [{ text: 'Inside' }] },
    ]);
  });

  it('stops on deeply nested (cyclic) blocks', () => {
    const blocks = [block('blockquote', 'doc', { id: 'loop' })];
    blocks.push(block('blockquote', 'loop', { id: 'loop2' }));
    blocks.push(block('blockquote', 'loop2', { id: 'loop' }));
    expect(() => render(blocks)).not.toThrow();
  });

  describe('inline leafs', () => {
    const inline = (...leafs: BlockLeaf[]) =>
      blocksOf([block('paragraph', 'doc', { content: leafs })])[0]!.content;

    it('keeps hard breaks', () => {
      expect(inline(text('a'), { type: 'hardBreak' })).toEqual([
        { text: 'a' },
        { type: 'hardBreak' },
      ]);
    });

    it('resolves mentions to user names', () => {
      expect(inline({ type: 'mention', attrs: { target: 'u1' } })).toEqual([
        { type: 'mention', name: 'Ada <Lovelace>' },
      ]);
    });

    it('uses a placeholder for unknown or invalid mentions', () => {
      expect(
        inline(
          { type: 'mention', attrs: { target: 'nobody' } },
          { type: 'mention', attrs: { target: 3 } },
          { type: 'mention' }
        )
      ).toEqual([
        { type: 'mention', name: 'utilisateur' },
        { type: 'mention', name: 'utilisateur' },
        { type: 'mention', name: 'utilisateur' },
      ]);
    });

    it.each(['bold', 'italic', 'underline', 'strike', 'code', 'highlight'])(
      'keeps the %s mark',
      (mark) => {
        expect(inline(text('x', [{ type: mark }]))).toEqual([
          { text: 'x', marks: [{ type: mark }] },
        ]);
      }
    );

    it('drops unknown marks', () => {
      expect(inline(text('x', [{ type: 'unknownMark' }]))).toEqual([
        { text: 'x' },
      ]);
    });

    it('keeps marks in their order', () => {
      expect(inline(text('x', [{ type: 'bold' }, { type: 'italic' }]))).toEqual(
        [{ text: 'x', marks: [{ type: 'bold' }, { type: 'italic' }] }]
      );
    });

    it('keeps safe links', () => {
      expect(
        inline(
          text('a', [{ type: 'link', attrs: { href: 'https://x.test/?a=1' } }]),
          text('b', [{ type: 'link', attrs: { href: 'mailto:a@x.test' } }])
        )
      ).toEqual([
        { text: 'a', marks: [{ type: 'link', href: 'https://x.test/?a=1' }] },
        { text: 'b', marks: [{ type: 'link', href: 'mailto:a@x.test' }] },
      ]);
    });

    it('drops unsafe or missing link targets but keeps the text', () => {
      expect(
        inline(
          text('a', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]),
          text('b', [{ type: 'link', attrs: { href: 'data:text/html,x' } }]),
          text('c', [{ type: 'link' }])
        )
      ).toEqual([{ text: 'a' }, { text: 'b' }, { text: 'c' }]);
    });

    it('treats a null marks list as no marks', () => {
      expect(inline({ type: 'text', text: 'x', marks: null as never })).toEqual(
        [{ text: 'x' }]
      );
    });
  });
});

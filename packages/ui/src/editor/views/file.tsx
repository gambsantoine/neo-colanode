import { type NodeViewProps } from '@tiptap/core';
import { NodeViewWrapper } from '@tiptap/react';

import { FileBlock } from '@colanode/ui/components/files/file-block';
import { getEditorLightboxItems } from '@colanode/ui/components/files/image-lightbox';

export const FileNodeView = ({ node, editor }: NodeViewProps) => {
  const id = node.attrs.id;
  if (!id) {
    return null;
  }

  return (
    <NodeViewWrapper>
      <FileBlock
        id={id}
        getLightboxItems={() => getEditorLightboxItems(editor)}
      />
    </NodeViewWrapper>
  );
};

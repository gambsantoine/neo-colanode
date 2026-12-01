import { eq, useLiveQuery } from '@tanstack/react-db';
import { useState } from 'react';

import { LocalFileNode } from '@colanode/client/types';
import { FileIcon } from '@colanode/ui/components/files/file-icon';
import { FilePreview } from '@colanode/ui/components/files/file-preview';
import {
  ImageLightbox,
  LightboxItem,
} from '@colanode/ui/components/files/image-lightbox';
import { Link } from '@colanode/ui/components/ui/link';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import { canPreviewFile } from '@colanode/ui/lib/files';

interface FileBlockProps {
  id: string;
  /**
   * Returns the items around this file (e.g. every image and diagram of the
   * document, in order), so the image viewer can navigate between them.
   */
  getLightboxItems?: () => LightboxItem[];
}

const previewClassName =
  'flex h-72 max-h-72 max-w-lg w-full cursor-pointer overflow-hidden rounded-md p-2 hover:bg-muted/50 items-center justify-center';

export const FileBlock = ({ id, getLightboxItems }: FileBlockProps) => {
  const workspace = useWorkspace();
  const [lightboxItems, setLightboxItems] = useState<LightboxItem[] | null>(
    null
  );

  const fileGetQuery = useLiveQuery(
    (q) =>
      q
        .from({ nodes: workspace.collections.nodes })
        .where(({ nodes }) => eq(nodes.id, id))
        .findOne(),
    [workspace.userId, id]
  );

  if (
    fileGetQuery.isLoading ||
    !fileGetQuery.data ||
    fileGetQuery.data.type !== 'file'
  ) {
    return null;
  }

  const file = fileGetQuery.data as LocalFileNode;
  const canPreview = canPreviewFile(file.subtype);

  if (file.subtype === 'image') {
    const openLightbox = () =>
      setLightboxItems(getLightboxItems?.() ?? [{ type: 'file', key: id, id }]);

    return (
      <>
        <div
          role="button"
          tabIndex={0}
          className={previewClassName}
          onClick={() => openLightbox()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openLightbox();
            }
          }}
        >
          <FilePreview file={file} />
        </div>
        {lightboxItems && (
          <ImageLightbox
            items={lightboxItems}
            initialKey={id}
            onClose={() => setLightboxItems(null)}
          />
        )}
      </>
    );
  }

  return (
    <Link
      from="/workspace/$userId/$nodeId"
      to="modal/$modalNodeId"
      params={{ modalNodeId: id }}
    >
      {canPreview ? (
        <div className={previewClassName}>
          <FilePreview file={file} />
        </div>
      ) : (
        <div className="flex flex-row gap-4 items-center w-full cursor-pointer overflow-hidden rounded-md p-2 pl-0 hover:bg-accent">
          <FileIcon mimeType={file.mimeType} className="size-10" />
          <div className="flex flex-col gap-1">
            <div className="text-sm font-medium">{file.name}</div>
            <div className="text-xs text-muted-foreground">{file.mimeType}</div>
          </div>
        </div>
      )}
    </Link>
  );
};

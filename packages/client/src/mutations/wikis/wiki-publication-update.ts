import { WikiAccess, WikiColors, WikiPublicationOutput } from '@colanode/core';

export type WikiPublicationUpdateMutationInput = {
  type: 'wiki.publication.update';
  userId: string;
  wikiId: string;
  // Public wikis only.
  slug?: string;
  access: WikiAccess;
  homeNodeId?: string | null;
  // Left out: the colors are kept.
  colors?: Partial<WikiColors>;
};

export type WikiPublicationUpdateMutationOutput = WikiPublicationOutput;

declare module '@colanode/client/mutations' {
  interface MutationMap {
    'wiki.publication.update': {
      input: WikiPublicationUpdateMutationInput;
      output: WikiPublicationUpdateMutationOutput;
    };
  }
}

import { z } from 'zod/v4';

export const wikiAccessEnum = z.enum(['link', 'public']);

export type WikiAccess = z.infer<typeof wikiAccessEnum>;

// Colors of the published wiki, as #rrggbb. `null` keeps the default theme.
export const wikiColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .nullable();

export const wikiColorsSchema = z.object({
  // Links, active entries and buttons.
  accent: wikiColorSchema,
  background: wikiColorSchema,
  text: wikiColorSchema,
});

export type WikiColors = z.infer<typeof wikiColorsSchema>;

export const wikiPublicationInputSchema = z.object({
  // Only used by public wikis: a wiki shared by link gets an internal
  // address from the server.
  slug: z.string().max(64).optional(),
  access: wikiAccessEnum,
  homeNodeId: z.string().nullable().optional(),
  // Left out: the colors are kept as they are.
  colors: wikiColorsSchema.partial().optional(),
});

export type WikiPublicationInput = z.infer<typeof wikiPublicationInputSchema>;

export const wikiPublicationOutputSchema = z.object({
  wikiId: z.string(),
  slug: z.string(),
  access: wikiAccessEnum,
  homeNodeId: z.string().nullable(),
  colors: wikiColorsSchema,
  // Readable address of the wiki. In `link` mode it only works for visitors
  // who opened the access link first.
  url: z.string(),
  hasLink: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string().nullable(),
});

export type WikiPublicationOutput = z.infer<typeof wikiPublicationOutputSchema>;

export const wikiPublicationGetOutputSchema = z.object({
  publication: wikiPublicationOutputSchema.nullable(),
});

export type WikiPublicationGetOutput = z.infer<
  typeof wikiPublicationGetOutputSchema
>;

export const wikiPublicationLinkOutputSchema = z.object({
  // Shown once: only a hash is stored on the server.
  linkUrl: z.string(),
});

export type WikiPublicationLinkOutput = z.infer<
  typeof wikiPublicationLinkOutputSchema
>;

export const wikiSlugAvailabilityOutputSchema = z.object({
  slug: z.string(),
  valid: z.boolean(),
  available: z.boolean(),
});

export type WikiSlugAvailabilityOutput = z.infer<
  typeof wikiSlugAvailabilityOutputSchema
>;

// Content of a published wiki, as served to readers. The server only
// returns data: every link is a path inside the wiki (empty for its home)
// and every file is a reference, the reader builds the screens.

export interface WikiFileRef {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  // Common images, displayed in the page. Anything else is a download.
  image: boolean;
}

export interface WikiMark {
  type: string;
  href?: string;
}

export interface WikiInline {
  text?: string;
  type?: 'hardBreak' | 'mention';
  // Name of the mentioned user (mentions only).
  name?: string;
  marks?: WikiMark[];
}

export interface WikiBlock {
  type: string;
  id: string;
  attrs?: Record<string, unknown>;
  content?: WikiInline[];
  children?: WikiBlock[];
  // Resolved targets of `file`, `page` and `folder` blocks.
  file?: WikiFileRef;
  link?: { path: string; name: string; nodeType: string };
}

export interface WikiHeadingRef {
  id: string;
  level: number;
  text: string;
}

export interface WikiChildRef {
  path: string;
  name: string;
  type: string;
}

export interface WikiPageOutput {
  path: string;
  nodeId: string;
  type: string;
  title: string;
  description: string | null;
  updatedAt: string | null;
  headings: WikiHeadingRef[];
  blocks: WikiBlock[];
  // Pages under this one, or the sections of a category, folder or wiki.
  children: WikiChildRef[];
  files: WikiFileRef[];
  // Previous and next pages in reading order.
  previous: WikiChildRef | null;
  next: WikiChildRef | null;
}

export interface WikiNavItem {
  path: string;
  name: string;
  type: string;
  children: WikiNavItem[];
}

export interface WikiSiteOutput {
  slug: string;
  title: string;
  description: string | null;
  access: 'link' | 'public';
  colors: WikiColors;
  // Path of the page shown first, null when the wiki has no page.
  homePath: string | null;
  nav: WikiNavItem[];
}

export interface WikiAccessResolveOutput {
  slug: string;
}

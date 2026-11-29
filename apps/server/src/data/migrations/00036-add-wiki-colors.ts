import { Kysely, Migration } from 'kysely';

// Colors chosen for a published wiki (#rrggbb), null for the default theme.
export const addWikiColors: Migration = {
  up: async (db: Kysely<unknown>) => {
    for (const column of ['accent_color', 'background_color', 'text_color']) {
      await db.schema
        .alterTable('wiki_publications')
        .addColumn(column, 'varchar(7)')
        .execute();
    }
  },
  down: async (db: Kysely<unknown>) => {
    for (const column of ['accent_color', 'background_color', 'text_color']) {
      await db.schema
        .alterTable('wiki_publications')
        .dropColumn(column)
        .execute();
    }
  },
};

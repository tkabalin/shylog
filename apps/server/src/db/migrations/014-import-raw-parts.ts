import type { Migration } from "../migrate.ts"

// A dive the watch split in two is joined from both computer dives, so it
// keeps a fragment for each part, with the part's start in seconds after the
// first's, which the export shifts its passed-through waypoints by.
export const importRawParts: Migration = {
  version: 14,
  name: "import-raw-parts",
  up(db) {
    db.exec(`
      CREATE TABLE import_raw_parts (
        dive_id TEXT NOT NULL REFERENCES dives (id),
        part INTEGER NOT NULL CHECK (part >= 0),
        offset_seconds INTEGER NOT NULL CHECK (offset_seconds >= 0),
        fragment TEXT NOT NULL,
        PRIMARY KEY (dive_id, part)
      ) STRICT;
      INSERT INTO import_raw_parts (dive_id, part, offset_seconds, fragment)
        SELECT dive_id, 0, 0, fragment FROM import_raw;
      DROP TABLE import_raw;
      ALTER TABLE import_raw_parts RENAME TO import_raw;
    `)
  },
}

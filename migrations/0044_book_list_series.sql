-- Rebuild both tables together so existing entry IDs and contribution records survive.
-- Drop the old child table first to avoid ON DELETE CASCADE removing contributions.
CREATE TABLE book_list_entries_new (
  id TEXT PRIMARY KEY NOT NULL,
  list_id TEXT NOT NULL REFERENCES book_lists(id) ON DELETE CASCADE,
  book_id TEXT REFERENCES books(id) ON DELETE CASCADE,
  series_id TEXT REFERENCES series(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  CONSTRAINT book_list_entries_one_subject CHECK (
    (book_id IS NOT NULL AND series_id IS NULL) OR
    (book_id IS NULL AND series_id IS NOT NULL)
  )
);
INSERT INTO book_list_entries_new (id, list_id, book_id, position, note)
SELECT id, list_id, book_id, position, note FROM book_list_entries;

CREATE TABLE book_list_contributions_new (
  entry_id TEXT NOT NULL REFERENCES book_list_entries_new(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  private_note TEXT,
  consented_at TEXT,
  PRIMARY KEY (entry_id, user_id)
);
INSERT INTO book_list_contributions_new (entry_id, user_id, private_note, consented_at)
SELECT entry_id, user_id, private_note, consented_at FROM book_list_contributions;

DROP TABLE book_list_contributions;
DROP TABLE book_list_entries;
ALTER TABLE book_list_entries_new RENAME TO book_list_entries;
ALTER TABLE book_list_contributions_new RENAME TO book_list_contributions;

CREATE UNIQUE INDEX book_list_entries_list_book ON book_list_entries(list_id, book_id);
CREATE UNIQUE INDEX book_list_entries_list_series ON book_list_entries(list_id, series_id);
CREATE INDEX idx_book_list_entries_order ON book_list_entries(list_id, position, id);

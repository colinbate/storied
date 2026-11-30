CREATE TABLE book_lists (
  id TEXT PRIMARY KEY NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'members', 'public')),
  numbered INTEGER NOT NULL DEFAULT 0 CHECK (numbered IN (0, 1)),
  show_contributors INTEGER NOT NULL DEFAULT 0 CHECK (show_contributors IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE book_list_entries (
  id TEXT PRIMARY KEY NOT NULL,
  list_id TEXT NOT NULL REFERENCES book_lists(id) ON DELETE CASCADE,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  note TEXT
);
CREATE UNIQUE INDEX book_list_entries_list_book ON book_list_entries(list_id, book_id);
CREATE INDEX idx_book_list_entries_order ON book_list_entries(list_id, position, id);
CREATE TABLE book_list_contributions (
  entry_id TEXT NOT NULL REFERENCES book_list_entries(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  private_note TEXT,
  consented_at TEXT,
  PRIMARY KEY (entry_id, user_id)
);

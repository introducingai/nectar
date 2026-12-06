CREATE TABLE lounge_events (
 id TEXT PRIMARY KEY NOT NULL, at INTEGER NOT NULL, alias TEXT NOT NULL,
 role TEXT NOT NULL, kind TEXT NOT NULL, content TEXT NOT NULL,
 slot INTEGER UNIQUE, hidden INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX lounge_recent ON lounge_events(at DESC);
--> statement-breakpoint
CREATE INDEX lounge_chat ON lounge_events(hidden,kind,at DESC);

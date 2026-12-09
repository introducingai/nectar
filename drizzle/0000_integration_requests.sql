CREATE TABLE integration_requests (
  request_id TEXT PRIMARY KEY NOT NULL,
  received_day TEXT NOT NULL,
  created_at TEXT NOT NULL,
  project TEXT NOT NULL,
  program TEXT NOT NULL,
  contact TEXT NOT NULL,
  question TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX integration_requests_day ON integration_requests(received_day);

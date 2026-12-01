-- Optimistic locking: a client sends the version it last saw and a stale write gets 409.
ALTER TABLE "cards" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "board_lists" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0;

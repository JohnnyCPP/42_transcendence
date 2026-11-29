-- Archived cards retain their history without reserving an active position.
DROP INDEX "cards_list_id_position_key";
CREATE UNIQUE INDEX "cards_active_list_id_position_key"
  ON "cards" ("list_id", "position")
  WHERE "archived_at" IS NULL;

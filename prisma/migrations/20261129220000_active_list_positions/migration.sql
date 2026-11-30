-- Archived lists keep their history but must not reserve an active list position.
DROP INDEX "board_lists_board_id_position_key";

CREATE UNIQUE INDEX "board_lists_active_board_id_position_key"
  ON "board_lists" ("board_id", "position")
  WHERE "archived_at" IS NULL;

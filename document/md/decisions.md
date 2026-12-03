# Decisions

Interpretations and design choices that are not obvious from the code. Each entry says what was decided, why, and what was left out.

## Real-time collaboration: shared workspaces via live board presence and mutation sync

**Context.** The subject's "real-time collaborative features" module can be read in several ways, and its examples include shared workspaces and collaborative editing. TaskFlow already claims the WebSockets module (Epic 5), so the collaboration module (Epic 9) has to be clearly something more than the transport.

**Decision.** In TaskFlow, real-time collaboration means that a board is a shared workspace. Everyone who has it open works on the same live state:

- **Presence:** everyone on the board sees who else is viewing it (avatars in the board header). A user with several tabs counts once.
- **Mutation sync:** creating, editing, moving and deleting cards and lists appear on every other open board at once, without reloading.
- **Live awareness:** a card shows who has it open for editing, and the task modal warns when someone else is editing the same task.
- **Safe concurrent edits:** two people changing the same card or list never corrupt data. Every card and list has a version: the first write wins, the second gets `409` and keeps what the user typed, and both boards end with the same state. Concurrent moves never produce duplicate positions.

**Why:**

- **It fits the app.** TaskFlow is a kanban board shared by a team. The question a team asks is "who is here, and what are they changing?", so presence and live board updates are the core of working together on it.
- **It matches the subject's examples.** A board that several people edit at the same time is a shared workspace with collaborative editing.
- **It can be demonstrated in minutes.** Two browsers on the same board show every part of it in about 90 seconds (see the demo in the README's Modules section). The latency and conflict guarantees are also covered by automated tests.

**Not chosen:**

- **Character-by-character collaborative text editing** (OT or CRDT on card descriptions). Descriptions are short, so the extra complexity would not pay off. The version check is enough to make sure no edit is overwritten silently.
- **Live cursors.** A board is a list of cards, not a canvas, so a cursor says little. "X is editing this card" gives the same awareness where it matters.
- **Chat.** It is a different module (user interaction), and not part of working on the board itself.

**Consequences:**

- Presence and editing indicators live in memory in one backend process (`src/ws/boardRooms.ts`). Running several backend instances would need a shared store, such as Redis pub/sub.
- Missed events are not replayed. After a reconnection, the board page refetches the board through the REST API.
- Last write wins for clients that do not send a version (the public API). The board page always sends one.

Implementation details: README sections "Real-time updates and real-time collaboration are two modules", "WebSockets", "Concurrent edits (Story 9.3)" and "Editing indicators (Story 9.4)".

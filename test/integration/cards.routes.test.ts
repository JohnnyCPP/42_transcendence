import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../../src/app.js";

describe("card priority", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let listId: string;
  let cookie: string;

  // Build an authenticated owner and a board/list to exercise the HTTP routes.
  beforeAll(async () => {
    app = await buildApp();
    const user = await app.testContext.usersService.createUser({ username: "priority-owner" });
    const session = await app.testContext.sessionsService.createSession({ userId: user.id });
    cookie = `${process.env.SESSION_COOKIE_NAME ?? "sid"}=${session.token}`;
    const org = await app.testContext.organizationsService.createOrganization({ name: "Priority org", createdByUserId: user.id });
    const boardResponse = await app.inject({ method: "POST", url: `/api/v1/organizations/${org.id}/boards`, headers: { cookie }, payload: { name: "Board" } });
    const listResponse = await app.inject({ method: "POST", url: `/api/v1/boards/${boardResponse.json().board.id}/lists`, headers: { cookie }, payload: { name: "List" } });
    listId = listResponse.json().list.id;
  });
  afterAll(async () => { await app.close(); });

  it("creates, updates and reloads a priority, rejecting invalid values", async () => {
    // Creation and editing must return the selected priority, and listing must retain it.
    const create = await app.inject({ method: "POST", url: `/api/v1/lists/${listId}/cards`, headers: { cookie }, payload: { title: "Task", priority: "Urgent" } });
    expect(create.statusCode).toBe(200);
    expect(create.json().card.priority).toBe("Urgent");
    const cardId = create.json().card.id;
    const update = await app.inject({ method: "PATCH", url: `/api/v1/cards/${cardId}`, headers: { cookie }, payload: { priority: "Enhancement" } });
    expect(update.json().card.priority).toBe("Enhancement");
    const list = await app.inject({ method: "GET", url: `/api/v1/lists/${listId}/cards`, headers: { cookie } });
    expect(list.json().cards[0].priority).toBe("Enhancement");
    // An unsupported priority is rejected without changing the saved value.
    const invalid = await app.inject({ method: "PATCH", url: `/api/v1/cards/${cardId}`, headers: { cookie }, payload: { priority: "invalid" } });
    expect(invalid.statusCode).toBe(400);
    const read = await app.inject({ method: "GET", url: `/api/v1/cards/${cardId}`, headers: { cookie } });
    expect(read.json().card.priority).toBe("Enhancement");
    // Existing clients that omit priority still receive the Low default.
    const defaultCard = await app.inject({ method: "POST", url: `/api/v1/lists/${listId}/cards`, headers: { cookie }, payload: { title: "Existing default" } });
    expect(defaultCard.json().card.priority).toBe("Low");
  });

  it("checks the version on edits and moves, and ignores it when omitted (Story 9.3)", async () => {
    const send = (method: "PATCH" | "POST", url: string, payload: object) =>
      app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, payload });
    const card = (await send("POST", `/lists/${listId}/cards`, { title: "Versioned" })).json().card;
    expect(card.version).toBe(0);

    const edited = await send("PATCH", `/cards/${card.id}`, { title: "First edit", version: 0 });
    expect(edited.json().card.version).toBe(1);
    // A client that still has version 0 cannot overwrite the first edit.
    const stale = await send("PATCH", `/cards/${card.id}`, { title: "Stale edit", version: 0 });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error).toBe("CARD_VERSION_CONFLICT");
    const staleMove = await send("POST", `/cards/${card.id}/move`, { targetListId: listId, version: 0 });
    expect(staleMove.json().error).toBe("CARD_VERSION_CONFLICT");
    // Moving within the same list sends the card to the bottom and counts as a change.
    const moved = await send("POST", `/cards/${card.id}/move`, { targetListId: listId, version: 1 });
    expect(moved.json().card.version).toBe(2);
    // Without a version the write is applied: last write wins.
    const unversioned = await send("PATCH", `/cards/${card.id}`, { title: "Old client" });
    expect(unversioned.json().card).toMatchObject({ title: "Old client", version: 3 });
  });
});

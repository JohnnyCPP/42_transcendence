*This project has been created as part of the 42 curriculum by pablgarc, jonnavar, gsoteldo, jorexpos.*

# TaskFlow

## Table of Contents

- Description
- Instructions
- Resources
- Team Information
- Project Management
- Technical Stack
- Database
- Features List
- Modules
- Individual Contributions
- Public API
- Testing

## Tree


```text
.
├── docker-compose.yml
├── Dockerfile.backend
├── Dockerfile.frontend
├── document
│   ├── md
│   ├── pdf
│   └── png
├── package.json
├── package-lock.json
├── prisma
│   ├── migrations
│   └── schema.prisma
├── src
│   ├── app.ts
│   ├── config
│   ├── db
│   ├── modules
│   │   ├── apiKeys
│   │   ├── authentication
│   │   ├── authorization
│   │   ├── boards
│   │   ├── cards
│   │   ├── comments
│   │   ├── friends
│   │   ├── labels
│   │   ├── lists
│   │   ├── notifications
│   │   ├── organizations
│   │   ├── publicApi
│   │   ├── sessions
│   │   ├── twoFactor
│   │   └── users
│   ├── server.ts
│   ├── shared
│   │   ├── crypto
│   │   ├── errors
│   │   └── http
│   └── ws
├── test
│   ├── integration
│   └── smoke
├── frontend
│   ├── app
│   ├── components
│   ├── lib
│   ├── types
│   ├── next.config.ts
│   ├── package.json
│   ├── README.md
│   └── FRONTEND_DOCS.md
├── tsconfig.json
├── vitest.config.integration.ts
├── vitest.config.postgres.ts
└── vitest.config.ts
```

## Description

TaskFlow is a work-management web application inspired by Trello.

Users can authenticate, enable two-factor authentication, create shared organizations and boards, organize work into ordered lists, and create, edit, move, or archive cards.

Key features:

- Create your user account, choose to enable/disable two factor authentication
- Browse other users, add/remove friends, see your friendlist
- Manage organizations, add/remove users from your organization
- Manage boards to have your work in one place, boards are created under one organization and its members
- Manage card lists in your board to organize work items in a structured fashion
- Configure user roles in a three-layered system: App roles, organization roles, and board roles
- Collaborate in boards with board members in real time
- Integrate third-party tools to the TaskFlow Server with TaskFlow Public API
- Experience a modular SSR GUI Next.js application with the TaskFlow Client
- Receive notifications when actions happen regarding your work items: Assignments, comments, and membership changes

## Instructions

The whole stack (PostgreSQL, Fastify backend and Next.js frontend) runs with Docker Compose. No Node.js or PostgreSQL installation is needed on the host.

```text
Browser --HTTPS:443--> nextjs (Next.js + TLS) --HTTP--> fastify (API) --TCP--> postgres
```

Only the `nextjs` container publishes a port (`443`). `fastify` and `postgres` are reachable only inside the Compose network, so every browser request goes through HTTPS.

### Prerequisites

- Docker Engine with the Compose plugin (`docker compose version` must work).
- OpenSSL, only to generate the TOTP key below.
- Port `443` free on the host.

### Quick start

1. Create your environment file from the example:

   ```bash
   cp .env.example .env
   ```

2. Replace `TOTP_ENCRYPTION_KEY_BASE64` in `.env` with a real key (32 random bytes, Base64):

   ```bash
   openssl rand -base64 32
   ```

3. Build and start everything:

   ```bash
   docker compose up --build
   ```

   Startup order is enforced by healthchecks: `postgres` becomes healthy, then `fastify` applies the Prisma migrations (`prisma migrate deploy`) and becomes healthy, then `nextjs` starts.

   PostgreSQL uses `pg_isready`. Fastify's `/health` runs `SELECT 1` via Prisma and returns HTTP 503 when the database is unavailable. Next.js checks its own HTTPS homepage using `curl --insecure` because the local certificate is self-signed. Compose reports these checks with `docker compose ps`; an unhealthy status does not itself restart a container. The dependency checks control initial startup, not recovery after a later outage.

4. Open the application:

   ```text
   https://localhost/
   ```

   The certificate is self-signed, so the browser shows a security warning the first time. Accept it, or trust the certificate as described below.

### Stopping and resetting

| Command | Effect |
| --- | --- |
| `docker compose down` | Stops and removes the containers; database data is kept |
| `docker compose down -v` | Also deletes the `postgres_data` volume (empty database on next start) |
| `docker compose ps` | Shows each service and its health |
| `docker compose logs -f fastify` | Follows the logs of one service |

### Environment variables used by Compose

Compose reads `${VAR}` values from the root `.env` file.

| Variable | Used by | Notes |
| --- | --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | postgres, fastify | Database credentials; `fastify` builds its `DATABASE_URL` from them, pointing to the `postgres` service |
| `TOTP_ENCRYPTION_KEY_BASE64` | fastify | Required; 32 random bytes in Base64 |
| `SESSION_COOKIE_NAME`, `SESSION_TTL_DAYS`, `TOTP_ISSUER` | fastify | Optional; defaults `sid`, `14`, `Transcendence` |

Fixed values are set by the images or by `docker-compose.yml`: `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT=3000`, `COOKIE_SECURE=true`, `INTERNAL_API_URL=http://fastify:3000` (build-time and runtime, used by the Next.js rewrites), `HTTPS_CERT_PATH` and `HTTPS_KEY_PATH`.

#### Configuration by container

The root `.env.example` is the single template. Copy it to `.env`, replace the example PostgreSQL password with a local password containing URL-safe characters, and generate a TOTP encryption key. The sample credentials are for local development only. Compose interpolates the root `.env`; it does not pass every value from that file into every container.

**PostgreSQL (runtime):** `POSTGRES_DB` and `POSTGRES_USER` default to `transcendence` and `postgres`; `POSTGRES_PASSWORD` is required. Compose also uses these values to construct the backend connection URL.

**Fastify (runtime):** `NODE_ENV` is `production` in Docker (`development`, `test`, or `production` elsewhere); `HOST` and `PORT` are `0.0.0.0` and `3000` in Docker. `DATABASE_URL` is a PostgreSQL URL required outside test: Compose constructs it for the container, while the template's value is for running the backend on the host. `TOTP_ENCRYPTION_KEY_BASE64` must decode to 32 random bytes and is required outside test; tests use a fixed non-secret key if omitted. `COOKIE_SECURE` is `true` in Compose and accepts `true` or `false`; `SESSION_COOKIE_NAME` defaults to `sid`, `SESSION_TTL_DAYS` to `14` positive whole days, and `TOTP_ISSUER` to `Transcendence`.

### Enable two-factor authentication

Apply the Prisma migrations before starting the server. Sign in and open **Seguridad de la cuenta** from the profile menu. Confirm the password, scan the locally generated QR code or enter the manual key in an authenticator app, then enter its six-digit code. Save the ten recovery codes securely; they are shown only once.

The session API uses versioned routes. `GET /api/v1/two-factor/status` reports whether 2FA is enabled. After `POST /api/v1/reauthenticate` with `{ "password": "..." }`, call `POST /api/v1/two-factor/begin` to receive a `provisioningUri`. `POST /api/v1/two-factor/confirm` with a six-digit `code` activates 2FA and returns `recoveryCodes`. Invalid setup codes return 400. TOTP accepts one 30-second step of clock drift and an accepted time step cannot be reused. Keep the provisioning URI and recovery codes private.

When 2FA is enabled, `POST /api/v1/login` returns `requires_2fa` and a challenge instead of a session cookie. Complete it with `POST /api/v1/two-factor/login`, passing `challengeToken`, `code`, and `method` (`totp` or `recovery_code`). Expired or consumed challenges return 401. Successful challenges and recovery codes cannot be reused.

Password login is limited to five failures per IP-and-identity combination and 30 per IP in 15 minutes. Second-factor login is limited to five failures per challenge and 30 per IP in five minutes; setup confirmation allows five attempts per user in ten minutes. Registration and reauthentication are also limited. Limits are held in memory per backend process, reset on restart, and return `429` with a `Retry-After` header. A shared store is needed for consistent limits across multiple instances.

`GET /api/v1/two-factor/recovery-codes/remaining` returns the remaining count. To regenerate or disable 2FA, first reauthenticate at `POST /api/v1/reauthenticate` with the password, `secondFactorMethod` and `secondFactorCode`. Then use `POST /api/v1/two-factor/regenerate` or `DELETE /api/v1/two-factor`. Regeneration returns ten new codes and invalidates the old ones. Disabling invalidates recovery codes, revokes other sessions and keeps the current session active.

**Next.js (build and runtime):** `INTERNAL_API_URL` is the server-side backend URL, set to `http://fastify:3000` by Compose both at build time and runtime. Rewrites are generated at build time, so changing only its runtime value does not update them: rebuild the image when changing it. At runtime `HOST` and `PORT` default to `0.0.0.0` and `3000`; `HTTPS_CERT_PATH` and `HTTPS_KEY_PATH` point to the generated certificate and private key. `server.mjs` requires those paths and `INTERNAL_API_URL` and exits if they are missing. The image sets `NODE_ENV=production` and `NEXT_TELEMETRY_DISABLED=1`; Compose also passes `COOKIE_SECURE=true`, although the current frontend code does not use it.

`NEXT_PUBLIC_API_BASE` optionally overrides the frontend API base path, which defaults to `/api/v1`. Next.js embeds public variables at build time; rebuild the frontend when changing them and never put secrets in them.

### HTTPS and the self-signed certificate

- `frontend/server.mjs` is a small Node.js HTTPS server that wraps Next.js, because `next start` cannot serve HTTPS.
- `frontend/scripts/generate-cert.sh` creates the certificate with OpenSSL while the image is built (valid for `localhost` and `127.0.0.1`, 365 days). It is never committed.
- `frontend/next.config.ts` proxies `/api/*` requests to Fastify without changing the path, so the browser only talks to `https://localhost`.
- `frontend/server.mjs` also forwards WebSocket upgrades on `/ws` to Fastify (see below).

#### How to trust the certificate locally

The warning is expected and safe to accept for local evaluation. To remove it, export the certificate and add it as a trusted authority:

```bash
docker compose cp nextjs:/app/certs/cert.pem ./localhost-cert.pem
```

- **Windows:** double-click `localhost-cert.pem` (rename it to `.crt` if needed), choose *Install Certificate*, *Local Machine*, and place it in *Trusted Root Certification Authorities*.
- **macOS:** open it with *Keychain Access*, add it to the *System* keychain and set *Always Trust*.
- **Linux (Chrome):** `chrome://settings/certificates`, *Authorities*, *Import*.
- **Firefox (any OS):** *Settings*, *Privacy & Security*, *View Certificates*, *Authorities*, *Import*.

A new certificate is generated every time the `nextjs` image is rebuilt, so import it again after a rebuild. Delete `localhost-cert.pem` afterwards; it is ignored by Git.

#### WebSockets

Next.js rewrites only handle normal HTTP requests, so `server.mjs` listens for the HTTP `upgrade` event and forwards connections to `/ws` (and `/ws?...`) to `${INTERNAL_API_URL}/ws` with [`http-proxy`](https://github.com/http-party/node-http-proxy). The browser opens `wss://localhost/ws`: TLS ends in the `nextjs` container and the connection continues as plain `ws://fastify:3000/ws` inside the Compose network. Cookies are forwarded with the handshake. Upgrades to any other path are closed, and a proxy error closes only that connection without stopping the server. On `SIGTERM` or `SIGINT`, `server.mjs` also destroys the open WebSocket connections, because `server.close()` would otherwise wait for them and Docker would kill the container after 10 seconds; the board page then reconnects on its own.

On the backend, `src/ws/registerWebSocket.ts` registers `@fastify/websocket` and authenticates `/ws` with the session cookie (`sid`), the same one used by the REST API. Connections without a valid session are closed with code `4401` (WebSocket close codes must be between 1000 and 4999, so 4000 + HTTP 401 is used). Accepted connections receive `{"type":"ready","user":{...},"socketId":"..."}`; `socketId` identifies this connection (see live board mutations below). To check it, log in at `https://localhost` and run in the browser console:

```js
const ws = new WebSocket(`wss://${location.host}/ws`);
ws.onmessage = (event) => console.log('message:', event.data);
ws.onclose = (event) => console.log('closed', event.code, event.reason);
```

In a private window without logging in, the same code prints `closed 4401 Unauthorized`.

Messages are JSON objects with a `type` field. Client messages are validated with zod (`src/ws/types.ts`); an invalid message gets an `error` reply but does not close the connection. Messages larger than 64 KiB close the connection with code `1009`.

| Direction | Message | When |
| --- | --- | --- |
| client → server | `{"type":"subscribe:board","boardId"}` | When opening a board |
| client → server | `{"type":"unsubscribe:board","boardId"}` | Optional; closing the socket also leaves every board |
| client → server | `{"type":"card:editing:start","boardId","cardId"}` | The user opens the task modal of a card (Story 9.4) |
| client → server | `{"type":"card:editing:stop","boardId","cardId"}` | The user closes the task modal |
| server → subscriber | `{"type":"presence:list","boardId","users":[...],"editing":[...]}` | Confirms the subscription and lists who is already viewing the board, including the subscriber, and who is editing which card (without the subscriber's own cards) |
| server → room | `{"type":"presence:joined","boardId","user"}` | Another user starts viewing the board |
| server → room | `{"type":"presence:left","boardId","userId"}` | A user stops viewing the board or disconnects |
| server → room | `{"type":"card:editing:started","boardId","cardId","userId","username","displayName","avatarUrl"}` | Another user opens a card; sent once per user and card |
| server → room | `{"type":"card:editing:stopped","boardId","cardId","userId"}` | That user closes the card in their last tab, leaves the board, disconnects, or the card is deleted |
| server → sender | `{"type":"error","code","message","boardId?"}` | `INVALID_JSON`, `INVALID_MESSAGE`, `BOARD_FORBIDDEN`, `CARD_EDIT_FORBIDDEN` or `BOARD_NOT_SUBSCRIBED` |

Before joining the room of a board, the server checks access with the same rule as `GET /api/v1/boards/:boardId` (observers included). Rooms live in memory in `src/ws/boardRooms.ts`, which is enough with a single backend container. A user with several tabs open on the same board counts once: `presence:joined` is sent with their first socket and `presence:left` when their last one leaves. Users are always sent as their public profile (`id`, `username`, `displayName`, `avatarUrl`); in presence messages they also carry `joinedAt`, the time their first tab joined the board. Access is checked when subscribing: a user removed from the organization keeps the subscription until their socket closes, and the next subscription (for example after a reconnection) is rejected. In that case the board page hides the presence list.

On the frontend, `frontend/lib/useBoardSocket.ts` opens the connection from the board page, subscribes after `ready` and keeps the presence list, which `BoardPresence` shows in the board header as a stack of avatars ordered by `joinedAt` (up to five, then `+N`). To check it, open the same board in a normal window and in a private window logged in as another member of the organization: each one sees the other, and closing one window removes that user from the other's list.

**Where board presence is stored (Story 9.1):** only in memory, in `BoardRooms` (`src/ws/boardRooms.ts`), as `Map<boardId, Map<userId, { user, sockets }>>`. Keying by `userId` is what makes two tabs count as one collaborator: each entry keeps the set of that user's open sockets on the board. Presence is not stored in the database and does not survive a backend restart; after a restart the board pages reconnect and subscribe again (see [Real-time resilience](#real-time-resilience)), so the list rebuilds itself within seconds. A tab that closes normally leaves at once; a connection that dies silently is removed by the heartbeat (see [Keepalive and graceful shutdown](#keepalive-and-graceful-shutdown)). This is separate from the friends presence service below, which tracks who is online in the whole app.

Changes to lists and cards are published to the board's room as soon as they are saved. The lists and cards services publish them through a small `BoardEventPublisher` interface (`src/ws/boardEvents.ts`) that `BoardRooms` implements, so every route that changes a list or a card (including the public API) sends the event, and nothing is published when a request is rejected.

| Event | Sent when | Payload |
| --- | --- | --- |
| `list:created` | A list is created | `list` |
| `list:updated` | A list is renamed, or once per list after a reorder | `list` |
| `list:deleted` | A list is archived | `listId` |
| `card:created` | A card is created | `card` |
| `card:updated` | A card is edited | `card` |
| `card:moved` | A card is moved to another list | `card`, `fromListId` |
| `card:deleted` | A card is archived, or moved to a list of another board | `cardId`, `listId` |

Every event also carries the data needed to reconcile it (Story 9.2): `boardId`, `entityId` (the id of the card or list it is about), `actorUserId` (who made the change) and `timestamp` (server time, ISO 8601). For example:

```json
{"type":"card:moved","boardId":"...","card":{...},"fromListId":"...","entityId":"<card id>","actorUserId":"<user id>","timestamp":"2026-12-01T10:15:00.000Z"}
```

**Live board mutations (Story 9.2).** The socket that made a change does not receive its own event: the page already has the result from the REST response. The board page sends the `socketId` from `ready` in an `X-Socket-Id` header on every REST request (`frontend/lib/apiClient.ts`). A `preHandler` hook keeps it in an `AsyncLocalStorage` for the duration of the request (`src/ws/originSocket.ts`), so the services do not need it as a parameter, and `BoardRooms.publish` skips that socket. Only a socket of the user who made the change is skipped, so a foreign id in the header cannot hide events from someone else. The user's other tabs, and requests without the header (the public API, or a page that is still reconnecting), still get the event.

On the board page, every change goes through one path. Events from other users and the results of the user's own REST requests become the same board events and are applied with `applyBoardEvent` (`frontend/components/board/applyBoardEvent.ts`) on the current state (`useBoardSync`, `useKanbanHandlers`). The function is idempotent: cards and lists are always looked up by id, so receiving the same change twice does not duplicate anything. Moves are applied from the event (the server always appends the card to the target list), without refetching the board. To check it, open the same board in two windows with two members and create, edit, move and delete cards and lists in one of them: the other window shows each change at once, and DevTools → Network → WS shows no event for the window that made the change.

Moving or creating cards uses a single database transaction with a per-list advisory lock, and `@@unique([listId, position])` with retries as a safety net, so concurrent moves never produce duplicate positions. `npm run test:cards:integration` checks it against a temporary PostgreSQL container: it moves several cards to the same list at once and verifies that every position is unique and that each move publishes its event.

#### Concurrent edits (Story 9.3)

Every card and list has a `version` number that starts at 0 and goes up by one with every change: edit, move, rename, reorder or archive. Clients send the version they last saw with a change (`PATCH /cards/:cardId`, `POST /cards/:cardId/move` and `PATCH /lists/:listId` accept an optional `version` in the body). The repository locks the row (`SELECT ... FOR UPDATE`), compares the version and writes the change in the same transaction, so of two requests made from the same version only the first one is applied. The second one gets `409` with `CARD_VERSION_CONFLICT` or `LIST_VERSION_CONFLICT`, and nothing is written.

**Conflict resolution policy:**

- **Same card or list, with a version (the board page always sends it):** the first write wins; the server's lock order decides which one is first. The other user gets 409. The board page refetches the board, so both users see the same state within the time of one request, and the task modal keeps what the user typed and says that someone else changed the task. The user reopens the task, which now shows the other change, and saves again.
- **Same card or list, without a version (the public API or older clients):** last write wins. Each write is applied and published, in order: the second edit gets the next version and its `card:updated` event replaces the first one on every client. Fields that one request does not send are not touched, so two edits of different fields both survive.
- **Different cards, even in the same list:** both changes succeed. Moves into a list are serialized by its advisory lock, so each card gets its own position, and both events reach every client.
- **Reordering lists:** `POST /boards/:boardId/lists/reorder` rewrites every position in one transaction, first to temporary negative values and then to the final ones, so the active `(board_id, position)` index never sees a duplicate. If any step fails, PostgreSQL rolls the whole transaction back and the positions stay as they were. Two reorders at the same time run one after the other; the last one wins.
- **Out-of-order events:** `applyBoardEvent` ignores a card or list event with a lower version than the one the page already shows, for example a WebSocket event that arrives after the REST response of a newer change, or a change replayed on top of a newer snapshot after a reconnection.

No unique-constraint error (`P2002`) reaches the user in any of these cases: position collisions are prevented by the locks and retried as a last resort, and a stale write ends as a 409. `npm run test:cards:integration` checks every case with two users and two WebSocket clients against a temporary PostgreSQL container (`test/integration/concurrency.postgres.test.ts`), including a reorder that fails half-way through.

**Known limitations:**

- There is no edit history: a rejected edit is not stored. The user who gets the 409 still has the text in the open task modal and can save it again on top of the new version.
- Archiving a card or a list does not take a version, so archiving wins over an edit that is in progress; that edit then gets `404`.
- Renaming a list sends the version the page shows when the rename is confirmed, so it only protects against changes that have not reached the page yet. The rename dialog does not show errors; after a 409 the board is refetched and keeps the other rename.
- Moves always append the card to the bottom of the target list, also when the target is the same list: there is no drag-and-drop reordering of cards yet.

#### Editing indicators (Story 9.4)

When a user opens the task modal of a card, the board page sends `card:editing:start`, and `card:editing:stop` when the modal closes. The server checks that the card belongs to that board and that the user can edit it (`write` permission, so observers cannot announce anything), and that the socket is subscribed to the board. Then it sends `card:editing:started` to the other users of the room. Every card where someone else is editing shows their avatars and "Ana está editando" at the bottom, and the open task modal says when someone else has the same task open, so the user knows that saving may end in the conflict described above.

- **Where it is stored:** only in memory, next to the board presence in `BoardRooms`: each user's presence keeps `Map<cardId, Set<socket>>`. Nothing is written to the database.
- **One indicator per user and card:** a repeated start does nothing, and a user with the same card open in two tabs is announced once; `card:editing:stopped` is sent when the last of those tabs closes the modal. A socket edits one card per board at a time: opening another card stops the previous one.
- **Always cleared:** leaving the board (`unsubscribe:board`), closing the tab or a socket removed by the heartbeat stops every card of that socket, and the room gets `card:editing:stopped` before `presence:left`. Deleting a card, or moving it to another board, also clears its indicators.
- **Own indicators are not shown:** the user's own sockets never receive their `started`/`stopped` messages, and `presence:list` leaves out the subscriber's own cards.
- **Reconnection:** the page forgets the indicators when the connection drops (the new `presence:list` brings them back) and sends `card:editing:start` again after subscribing if the modal is still open, because the server forgot it when the old socket closed.
- **Order:** messages from one socket are handled one at a time, in order. Otherwise a `stop` sent right after a `start` could be handled while the `start` is still checking permissions in the database, and the card would stay marked.

To check it, open the same board in a normal window and in a private window with another member, and open a task in one of them: the card shows the editor's avatar in the other window, and it disappears when the modal closes or the window is closed. DevTools → Network → WS shows the `card:editing:*` messages. `test/integration/websocket.routes.test.ts` covers each rule above.

#### Real-time resilience

Connections drop: the backend restarts, the Wi-Fi goes down, the laptop goes to sleep. The board page recovers on its own:

- **Reconnection:** when the socket closes, `useBoardSocket` retries with exponential backoff (1 s, 2 s, 4 s ... up to 30 s). Each delay is multiplied by a random factor between 0.5 and 1 (jitter), so clients do not all reconnect at the same moment after a restart. The counter goes back to 1 s once a connection opens. While it retries, `BoardPresence` shows that the real-time connection is down.
- **No retry without a session:** a close with code `4401` is not retried, because the session will not come back by itself. Leaving the board closes the socket with `1000` and cancels any pending retry.
- **Resync:** every new connection subscribes again to the current board after `ready`. On a reconnection, once the server confirms the subscription with `presence:list`, the page refetches the board through the REST API (`getBoardColumns`). The server does not replay events missed while offline. See the frontend follow-up below for races between the refetch, REST responses, and live events.
- **Concurrent writes:** a card mutation that was authorized against an outdated list returns `409 CARD_MOVED`, and a change made from an old `version` returns `409 CARD_VERSION_CONFLICT` or `LIST_VERSION_CONFLICT` (see Concurrent edits above). The board page refetches the board after any 409. Events can still arrive out of commit order, but each one carries the card or list `version`, and the page ignores the older ones.
- **Server cleanup:** a socket is removed from every board room as soon as its `close` event fires, and the other members get `presence:left` within milliseconds. This covers closing or reloading a tab, the browser crashing, and the proxy losing the connection. A connection that dies silently (no TCP close, for example a suspended laptop) only fires `close` once the heartbeat below detects it, so it is removed after 60 to 90 seconds.

**Frontend board synchronization**

- **REST responses no longer overwrite live changes (Story 9.2).** `useKanbanHandlers.ts` turns every successful REST mutation into a board event and applies it on the current state with the same ID-based logic as WebSocket events, so a change from another user that arrives while a request is pending is kept, and a change is never added twice.
- **A reconnect snapshot no longer overwrites live changes (Story 9.2).** While the refetch after a reconnection is in flight, `useBoardSync.ts` records every change it applies and applies them again on top of the snapshot when it arrives. A snapshot is ignored if another refetch started, the socket closed again or the user left the board.
- **Ordering changes to the same item (Story 9.3).** Cards and lists carry a `version` in REST responses, snapshots and events. `applyBoardEvent` ignores an event older than what the page shows, and edits send the version they started from, so they cannot overwrite a change they have not seen.

To check it, open a board and restart the backend with `docker compose restart fastify`: the page shows that it is reconnecting, comes back on its own, and DevTools → Network shows a new `/ws` and the REST requests of the refetch. To check the resync, open the same board in two windows, set one of them offline in DevTools for a few seconds while creating a card in the other one, and then go back online: the card appears after the reconnection.

#### Keepalive and graceful shutdown

- **Heartbeat:** `src/ws/heartbeat.ts` sends a ping frame to every connected socket every 30 seconds. Browsers answer with a pong automatically, and the server stores the time of the last one in `lastPongAt`. A socket with no pong for more than 60 seconds is terminated, and its `close` event removes it from the board rooms like any other close. A healthy client that misses one pong still gets the next round, so only two lost rounds in a row cut it.
- **Shutdown:** `app.close()` runs the `preClose` hook of `@fastify/websocket` in `src/ws/registerWebSocket.ts`. It stops the heartbeat, sends a close frame with code `1001` ("Server shutting down") to every open socket, waits for the clients to answer (5 seconds at most), terminates whatever is left and closes the WebSocket server. Then the other `onClose` hooks run, such as the Prisma disconnect. The board page sees `1001` as a normal reason to reconnect.
- **Signals:** `src/server.ts` calls `app.close()` on `SIGTERM` (sent by `docker compose stop` and `down`) and on `SIGINT` (Ctrl+C), then exits with code 0. Without it, Node runs as PID 1 in the container and ignores `SIGTERM`, so Docker waited 10 seconds and killed it with `SIGKILL`.

`docker compose down` stops `nextjs` before `fastify`, so in that case the browser sees the proxy closing the connection rather than `1001`. To check it, open a board with DevTools → Network → WS and run `time docker compose stop fastify`: it takes about a second instead of ten, `docker compose logs fastify` shows `shutting down`, and the page starts reconnecting. An idle board stays connected for minutes, which shows that the pongs arrive.

### Backend development without Docker (optional)

PostgreSQL is not published on the host, so to run the backend with npm publish it temporarily:

```bash
docker compose run --rm -d -p 127.0.0.1:5432:5432 --name transcendence-db postgres
npm install
npm run prisma:migrate:deploy
npm run build
npm start                      # http://127.0.0.1:3000/
docker stop transcendence-db   # when finished
```

This uses the local values of `.env` (`HOST=127.0.0.1`, `DATABASE_URL` pointing to `127.0.0.1`).

### Available scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Compile TypeScript continuously in watch mode |
| `npm run build` | Generate Prisma Client and compile `src/` into `dist/` |
| `npm start` | Start `dist/server.js` |
| `npm run prisma:generate` | Regenerate Prisma Client |
| `npm run prisma:migrate:dev` | Create and apply a migration during development |
| `npm run prisma:migrate:deploy` | Apply pending migrations in staging or production |
| `npm run prisma:migrate:status` | Show migration status |
| `npm run prisma:format` | Format `prisma/schema.prisma` |
| `npm run prisma:validate` | Validate the Prisma schema |

## Resources

Primary technical references:

- [Fastify documentation](https://fastify.dev/docs/latest/)
- [GNU Bash Manual](https://www.gnu.org/software/bash/manual/)
- [Node.js Crypto documentation](https://nodejs.org/api/crypto.html)
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [PostgreSQL documentation](https://www.postgresql.org/docs/)
- [Prisma documentation](https://www.prisma.io/docs)
- [Vitest API](https://vitest.dev/api/test)
- [Vitest configuration](https://vitest.dev/config/)
- [WCAG 2.1](https://www.w3.org/TR/WCAG21/)
- [Zod documentation](https://zod.dev/)

### AI usage

AI was not used for any task or any part of the project.

## Team Information

### pablgarc

Pablo (pablgarc) is the technical lead and also a developer of the team.

He provides support mostly for backend development, supplied the initial skeleton of the backend from which we started the implementation.

He suggested the technical stack at the beginning for Fastify/Prisma, the backend modular/layered architectural pattern, and bootstrapped Prisma's schema.

Wrote most of the backend endpoints for many modules: Authentication, authorization, boards, cards, comments, lists, organizations, sessions, twoFactor, and users.

He's also responsible for writing unit and integration tests for most backend modules.

### jonnavar

Jonathan (jonnavar) is the product owner and also a developer.

He supported development flow analyzing subject requirements, writing checklists, epics and user stories to streamline work with clear acceptance criteria.

He is responsible for documenting most of the project, writing this README file, configuring Swagger and documenting all backend endpoints.

He provided support updating backend routes for boards, lists, and cards on top of Pablo's work. He standardized endpoint formats for consistency and suggested development standards.

Initial policies for unit tests, integration tests, and smoke tests have been provided by him.

The implementation of API keys and the public API comes from him.

### gsoteldo

The one in charge of the whole frontend development is Gabriel (gsoteldo), developer and project manager of the team.

He began implementing the TaskFlow Client from scratch with Next.js, and all frontend features are provided by him.

He participated actively in many team decissions from the beginning, in many development areas.

He identified frontend needs regarding backend lacks, which have been implemented in demand.

### jorexpos

Our DevOps engineer and developer is Jorge (jorexpos), who's responsible of container configuration and orchestration for the whole application stack.

He configured the frontend container, providing an environment to run TaskFlow Client.

Also configured the backend container and a DB container for postgres, which executes Prisma commands to always have an updated database in the production environment.

HTTPS configuration and TLS certificate provisioning has been provided by Jorge.

To enable HTTPS from the frontend container, an embedded HTTP server was needed in the frontend container, which was configured by him.

He supported the implementation of WebSockets and collaborative features in the backend development.

## Project Management

The team organized the work through task distribution using a public GitHub Project [Transcendence](https://github.com/users/JohnnyCPP/projects/5), organizing tasks into user stories and those into epics.

Meetings (through Google Meet) have been few, only to discuss very urgent and blocking team decissions.

WhatsApp has been used for asynchronous communication.

A high level of diligence and implication was required from each team member for this management model to work.

Sprints were not strictly defined, user stories were being developed arbitrarily depending on complexity and personal needs.

## Technical Stack

| Area | Technology | Reason for use |
| --- | --- | --- |
| Runtime | Node.js with ESM | Modern JavaScript runtime and native cryptographic APIs |
| Language | TypeScript 5.9, strict mode | Static checks across routes, services, and repositories |
| Backend framework | Fastify 5 | Routing, lifecycle hooks, plugins, and request injection |
| Frontend framework | Next.js 16 | File-based routing, multiple rendering per-page, image optimization, font optimization, code splitting |
| Validation | Zod 4 and `fastify-type-provider-zod` | Runtime validation with inferred request types |
| Database | PostgreSQL 16 | Relational integrity, transactions, and concurrency controls |
| ORM | Prisma 6 | Typed database access and schema relationships |
| Test doubles | In-memory repositories | Fast tests without a database; never used outside `NODE_ENV=test` |
| Authentication | Cookies, `scrypt`, TOTP | Stateful sessions and optional second-factor protection |
| Local infrastructure | Docker Compose | Reproducible PostgreSQL service for development |

## Database

### Database Schema

The schema is defined in [`prisma/schema.prisma`](./prisma/schema.prisma). A generated Entity-Relationship Diagram (ERD) is available at [`document/ERD.svg`](./document/ERD.svg) and is regenerated automatically every time "prisma generate" runs.

![TaskFlow Entity-Relationship Diagram](./document/ERD.svg)

### Domain model

The application is built around a five-level hierarchy:

```text
User → Organization → Board → List → Card
```

- User: A user can belong to multiple organizations and be assigned to cards across boards.
- Organization: The top-level container for shared work. Each organization has its own membership list and its own set of boards. A user's role inside an organization determines what they can do within it.
- Board: A workspace inside an organization. It contains ordered lists and its own set of labels. Boards are the primary unit users open to view and manipulate work.
- List: An ordered column inside a board. Lists hold cards and enforce a unique constraint (board_id, position) so that ordering is stable.
- Card: The atomic unit of work. A card belongs to a list and carries a title, description, optional due date, assignees, labels, and comments.

Secondary entities hang off the hierarchy:
- Comment: Attached to a card, authored by a user.
- Label: Scoped to a board, assignable to many cards through the "card_labels" join table.
- CardAssignee: The many-to-many link between users and cards.
- OrganizationMember / BoardMember: Explicit membership tables that carry a role and a join timestamp.

Authentication entities (PasswordCredential, Session, LoginChallenge, TwoFactorTotp, RecoveryCode) are isolated from the domain hierarchy and are only referenced by the User model.

### Roles

Roles are scoped at three levels, which allows a user to have different permissions in different contexts:

| Level | Model | Example roles | Controls |
| --- | --- | --- | --- |
| Application | "User.role" | "user", "moderator", "admin" | Application roles define how much authority users have over the platform as a whole, independent of any organization |
| Organization | "OrganizationMember.role" | "owner", "admin", "member" | Organization roles define how much authority users have over one organization: Its members, its boards, its settings, and its lifecycle |
| Board | "BoardMember.role" | "admin", "member", "observer" | Board roles define how much authority users have over one board and its contents, including lists, cards, comments, and board-level membership |

### Deletion strategies

The schema uses two deletion strategies, chosen based on the entity's role in the domain:

- Soft deletes: "Board.archivedAt", "BoardList.archivedAt", "Card.archivedAt", "Organization.archivedAt", "Comment.deletedAt". These entities retain their row in the database, allowing recovery, audit trails, and referential integrity with historical data. Application queries filter on "archivedAt IS NULL" or "deletedAt IS NULL" by default.
- Hard deletes (cascade): When an Organization is physically deleted, its Boards are deleted ("onDelete: Cascade"), and so on down the hierarchy. Membership rows ("OrganizationMember", "BoardMember"), join rows ("CardAssignee", "CardLabel"), and dependent entities ("Comment", "BoardList", "Card") also cascade. This ensures that removing a parent does not leave orphaned rows.

### Composite primary keys

Four junction tables use composite primary keys instead of a surrogate "id" column. This enforces uniqueness at the database level and prevents duplicate relationships:

| Table | Composite key | Purpose |
| --- | --- | --- |
| "organization_members" | "(organization_id, user_id)" | A user can join an organization only once |
| "board_members" | "(board_id, user_id)" | A user can join a board only once |
| "card_assignees" | "(card_id, user_id)" | A user can be assigned to a card only once |
| "card_labels" | "(card_id, label_id)" | A label can be applied to a card only once |

Because the primary key is the natural composite, no additional unique index is required, and the database enforces the invariant without application-level checks.

### Database Migrations

Prisma Migrate is the only migration system used by the project, migration history is stored in `prisma/migrations`.

The initial migration contains the current schema:

1. `prisma/migrations/20260920120000_init/migration.sql`: users, credentials, sessions, 2FA, organizations, boards, lists, cards, board members, assignees, comments, and labels.

### Add a Migration

First, edit “prisma/schema.prisma” to add or modify a model in the schema file.

Then, run the following command:

```bash
prisma migrate dev --name <migration_name>
```

- The command detects drifts, checking if the database schema is out of sync with the migration history.
- It compares the new “schema.prisma” with the previous migration state and generates a new SQL migration file in “prisma/migrations/TIMESTAMP_name/migration.sql”.
- It runs the SQL file against the development database in the postgres container.
- It runs “prisma generate” automatically, regenerating the TypeScript client and updating its types.

Review the generated “migration.sql” file, check that Prisma didn’t do anything unexpected.

Finally, commit both the updated “schema.prisma” and the new migration directory to Git.

### Migration lock

The "migration_lock.toml" exists to lock the database provider for the migration history.
Its primary purpose is to prevent accidentally applying a set of migrations that were generated for one database type to a completely different database type.

```bash
find ./ -name "migration_lock.toml"
```

Prisma Migrate generates raw SQL files that are specific to the database provider being used.
The SQL syntax differs for different database providers.

If the provider is changed in the schema.prisma but the old migration files are kept, Prisma will fail attempting to run SQL files whose syntax does not match the database provider.

### Raw queries

All database access in this project goes through the Prisma Client API (`prisma.model.operation()`) with full type safety.
The exceptions are documented here.

```bash
# list all raw queries
grep -rn '\$queryRaw\|\$executeRaw\|\$queryRawUnsafe\|\$executeRawUnsafe' ./src
```

**File:** `src/modules/cards/cards.prismaRepository.ts`
**Functions:** `create()`, `move()`

**Why:** The `cards` table has a uniqueness constraint on `(list_id, position)`.
When two users create or move cards in the same list concurrently, both transactions would compute the same next position and one would fail with `P2002`.
To prevent this, we acquire a PostgreSQL transaction-scoped advisory lock keyed by the target list ID before computing the next position.
This serializes position computation per list, while allowing unrelated lists to proceed in parallel.

**Why not a Prisma query API:** Prisma has no API for advisory locks. 
They are a PostgreSQL-specific concurrency primitive. 
The alternative would be an application-level mutex (which wouldn't protect across multiple backend instances) or dropping the unique constraint (which would weaken data integrity).

**Safety:** The query uses Prisma's tagged-template `$queryRaw`, which parameterizes `${...}` values as SQL bind parameters (`$1`, `$2`, ...).
No string interpolation occurs. 
The lock is scoped to the enclosing transaction and released automatically on commit or rollback.

**Additional safety:** A retry wrapper (`withPositionRetry`) retries up to three times on `P2002` (unique constraint) and `P2034` (deadlock / serialization failure) errors, providing defense in depth against transient contention.

**File:** `src/modules/lists/lists.prismaRepository.ts`
**Functions:** `create()`, `reorder()`

**Why:** The create() and reorder() methods in lists.prismaRepository.ts use raw queries for the exact same purpose as the create() and move() methods in cards.prismaRepository.ts.
They prevent race conditions when calculating the next available integer for an ordered list, while working around PostgreSQL's @@unique constraint.

### In-memory repositories

The project uses the **repository pattern**: every data-access concern is expressed as an interface (e.g., `UsersRepository`, `BoardsRepository`), with two implementations.

| Implementation | Location | Purpose |
| --- | --- | --- |
| `Prisma*Repository` | `src/modules/*/<module>.prismaRepository.ts` | Production implementation, backed by Prisma Client |
| `InMemory*Repository` | `src/modules/*/<module>.repository.ts` | Test-only implementation, backed by `Map` and `Set` |

In-memory repositories exist solely to support unit tests without a database. They are never used in development, production, or the Docker deployment.

This invariant is enforced by two independent guards, so a misconfigured deployment fails loudly instead of silently degrading:

1. Configuration guard: Uses Zod's "superRefine" to require "DATABASE_URL" whenever "NODE_ENV" is "development" or "production". The application refuses to start if the variable is missing outside "NODE_ENV=test".
2. Composition guard: Selects the repository implementation based on "NODE_ENV". In any environment other than "test", it throws at startup if "createPrismaClient()" returned "null".

A misconfigured production container therefore exits immediately rather than serving requests against an empty in-memory store.

## Features List

This section lists every implemented feature, grouped by domain. Each feature has an identifier, a short description, the team members who built it, and the modules it supports. Identifiers are referenced from the Modules and Individual Contributions sections to cross-check coverage. 

The Module column maps each feature to the module it validates. Every module claimed in the Modules section is represented by at least one feature here. Features that support multiple modules list them all.

### Legend

- Team member codes: **P** = pablgarc, **J** = jonnavar, **G** = gsoteldo, **R** = jorexpos.
- Module abbreviations:
  - `WEB-FW`: Web: frontend + backend frameworks (Major)
  - `WEB-RT`: Web: real-time updates (Major)
  - `WEB-API`: Web: public API (Major)
  - `WEB-ORM`: Web: ORM (Minor)
  - `WEB-NOTIF`: Web: notifications (Minor)
  - `WEB-COLLAB`: Web: real-time collaboration (Minor)
  - `UM-ORG`: User Management: organizations CRUD (Major)
  - `UM-RBAC`: User Management: roles & permissions (Major)
  - `UM-2FA`: User Management: 2FA (Minor)
  - `UM-STD`: User Management: standard user management (Major, bonus)
  - `WEB-DESIGN`: Web: custom-made design system (Minor, bonus)
  - `WEB-TEST`: Web: testing infrastructure (Major, bonus)

### Infrastructure and delivery

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| INFRA-1 | Single-command full-stack startup | `docker compose up` brings up `postgres`, `fastify`, and `nextjs`, with startup order enforced by healthchecks; Prisma migrations run automatically. | R | `WEB-FW` |
| INFRA-2 | HTTPS at the edge | Next.js terminates TLS with a self-signed certificate; all browser-to-API traffic goes through the same HTTPS origin. | R | `WEB-FW` |
| INFRA-3 | Environment-driven configuration | All secrets and environment-specific values come from `.env`; `.env.example` is the single template; guards fail loudly if `DATABASE_URL` is missing outside test. | R, P | `WEB-FW` |
| INFRA-4 | Observability | `/health` checks DB connectivity; each container declares a healthcheck; `docker compose ps` shows service health. | R, P | `WEB-FW` |
| INFRA-5 | Persistent storage volumes | PostgreSQL data and uploaded avatars are stored in named volumes so they survive `docker compose down`. | R | `WEB-FW`, `UM-STD` |
| INFRA-6 | Backend framework usage | Fastify plugins, decorators, lifecycle hooks, schema validation, and centralized error handling structure the entire backend. | P, J | `WEB-FW` |
| INFRA-7 | Frontend framework usage | Next.js App Router, layouts, Server Components, routing, and rewrites structure the entire frontend. | G | `WEB-FW` |
| INFRA-8 | Prisma ORM | Typed schema, migrations, generated client, and raw queries only where justified (advisory locks). | P, J | `WEB-ORM` |

### Testing infrastructure

TaskFlow's correctness depends on concurrency-sensitive behavior: advisory locks around card positions, WebSocket presence fan-out, TOTP replay protection, and RBAC enforced at both route and service layers. The testing infrastructure is designed to make these properties verifiable, not just smoke-tested.

The suite has multiple layers, each with its own configuration, runtime characteristics, and target:

| Layer | Config | Runtime | Scope |
|---|---|---|---|
| Unit | `vitest.config.ts` | In-memory repositories, no I/O | A single service or repository in isolation |
| Integration (in-memory) | `vitest.config.integration.ts` | Fastify app built in-process, in-memory repositories | Route → Service → Repository, no real DB |
| Integration (PostgreSQL) | `vitest.config.postgres.ts` | Disposable PostgreSQL container, real migrations | Route → Service → Repository → DB, concurrency and persistence checks |
| Smoke | `test/smoke/*.sh` | Live stack (Compose) | End-to-end API exercise via `curl` |
| Disposable stack runners | `test/run-*.integration.mjs` | Isolated Compose project per run | Real containerized deployment, teardown guaranteed |

#### Feature rows

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| TEST-1 | Three-tier test configuration | Unit, in-memory integration, and PostgreSQL integration suites, each with its own Vitest config, scripts, and conventions. | P, J | `WEB-TEST` |
| TEST-2 | Colocated unit tests | Service-level unit tests live beside the source file they cover, using in-memory repositories as test doubles. | P, J | `WEB-TEST` |
| TEST-3 | In-memory integration suite | Route-level tests run against a Fastify app built with in-memory repositories — fast feedback without a database. | P, J | `WEB-TEST` |
| TEST-4 | PostgreSQL-backed integration suite | A subset of tests runs against a real, disposable PostgreSQL container with applied migrations, exercising concurrency, advisory locks, and persistence. | P, R | `WEB-TEST` |
| TEST-5 | Disposable Compose test runners | `test/run-rbac.integration.mjs`, `run-2fa.integration.mjs`, and `run-cards.integration.mjs` spin up an isolated Compose project, apply migrations, run tests, and tear down. | P, R | `WEB-TEST` |
| TEST-6 | Concurrency tests | Card moves and creations run in parallel in the PostgreSQL suite to prove that `@@unique(list_id, position)` holds under contention and that every move publishes exactly one WebSocket event. | P, R | `WEB-TEST`, `WEB-RT` |
| TEST-7 | RBAC permission matrix tests | Every allowed and forbidden transition in the global, organization, and board role matrices is exercised in both the in-memory and PostgreSQL suites. | P, J | `WEB-TEST`, `UM-RBAC` |
| TEST-8 | 2FA lifecycle tests | TOTP enrollment, confirmation, replay rejection, recovery-code consumption, and disable/regenerate flows run against a disposable PostgreSQL container. | P, J | `WEB-TEST`, `UM-2FA` |
| TEST-9 | WebSocket route tests | Subscription, presence join/leave, editing indicators, and message validation are exercised in the in-memory suite; friend-presence and board-presence are covered end-to-end. | P, R | `WEB-TEST`, `WEB-RT` |
| TEST-10 | Shell-based smoke suite | `test/smoke/public-api.sh` exercises the public API end-to-end against the live Compose stack, including rate-limit and revocation paths. | J | `WEB-TEST`, `WEB-API` |
| TEST-11 | Coverage tooling | `@vitest/coverage-v8` is configured for both the unit and in-memory integration suites, producing per-file coverage reports. | J | `WEB-TEST` |
| TEST-12 | Isolated test data and credentials | Every disposable runner uses test-only credentials and an ephemeral database; the application's primary database is never touched by tests. | R, J | `WEB-TEST` |

#### Justification (Module of Choice)

Testing infrastructure is not listed in the subject's module catalog. It is claimed here under Modules of Choice because the work meets the subject's stated bar: it is substantial, it demonstrates technical complexity, and it is directly relevant to the project's hardest requirements.

- Why we chose it: the subject's mandatory requirements include concurrency safety (multi-user without data corruption) and real-time correctness (WebSocket presence, idempotent event application). These cannot be verified by inspection. A test infrastructure was the only way to demonstrate the guarantees rather than claim them.
- What technical challenges it addresses: concurrent position assignment with PostgreSQL advisory locks, event publishing under contention, presence across multiple sockets per user, TOTP replay protection, and RBAC enforcement consistency across three scopes. Each of these has a dedicated test that fails visibly if the guarantee breaks.
- How it adds value: every module claim in the Modules section is backed by at least one test that exercises the feature. The Features List and the Modules section reference these tests, so an evaluator can verify claims mechanically.
- Why Major: the infrastructure spans multiple layers (unit, in-memory integration, real PostgreSQL, Compose runners, shell smoke tests), uses tooling chosen specifically for this project (`@vitest/coverage-v8`, disposable Compose projects per run, in-memory repositories as test doubles), and required nontrivial design decisions (isolated credentials, guaranteed teardown, test-image pinning). It is not a "we wrote some tests" claim; it is a small testing platform.

### Authentication

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| AUTH-1 | User registration | Create an account with username, email, and password. Password is hashed with scrypt and never stored in plaintext. | P, J, G | `UM-STD` |
| AUTH-2 | Password login | Authenticate with email and password; on success a session cookie is issued. | P, J, G | `UM-STD` |
| AUTH-3 | Session management | Session cookie with server-side revocation, expiration, and `lastSeenAt` tracking; logout revokes the session. | P | `UM-STD` |
| AUTH-4 | Rate-limited auth endpoints | Login, registration, reauthentication, and 2FA attempts are rate-limited per IP and per challenge with `429` and `Retry-After`. | P | `UM-STD`, `UM-2FA` |
| AUTH-5 | Reauthentication | Sensitive actions (email change, password change, 2FA changes) require re-entering the password in the same session, with TTL. | P, G | `UM-STD`, `UM-2FA` |
| AUTH-6 | Password change with session revocation | Change the password after reauthentication; other sessions of the same user are revoked. | P, G | `UM-STD` |

### Authorization

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| AUTHZ-1 | Three-scope role model | Roles are enforced at three levels: application (`user`/`moderator`/`admin`), organization (`member`/`admin`/`owner`), and board (`observer`/`member`/`admin`). | P, J | `UM-RBAC` |
| AUTHZ-2 | Route-level role guards | `requireAuth`, `requireRole`, and `requireScopeRole` middleware reject unauthorized requests with `401`/`403` and machine-readable error codes. | P, J | `UM-RBAC` |
| AUTHZ-3 | Service-layer permission checks | Organization, board, list, card and comment services enforce permission in context, not only at the route level. | P, J | `UM-RBAC` |
| AUTHZ-4 | Last-admin protection | Transactions serialize changes that could remove the last active administrator; self-demotion and self-deletion by the last admin are rejected. | P, J | `UM-RBAC` |
| AUTHZ-5 | Role-based frontend rendering | UI hides or disables actions the current user cannot perform; the backend remains authoritative. | G | `UM-RBAC` |

### Users and profiles

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| USER-1 | Self-service profile editing | Update display name, biography, and optional email from `/profile`; email changes require recent reauthentication. | P, G | `UM-STD` |
| USER-2 | Avatar upload with default fallback | Upload a PNG/JPEG/WebP up to 2 MiB; images are stored in a persistent volume and served under immutable URLs. A generated default is shown when no avatar is set. | P, G | `UM-STD` |
| USER-3 | Avatar deletion | Remove the current avatar and revert to the default. | P, G | `UM-STD` |
| USER-4 | Profile page | `/people/:userId` shows basic profile information and friendship actions. The public profile API provides biography, join date and role for the frontend to integrate. | G, P | `UM-STD` |
| USER-5 | Friendships | Send, accept, decline, and remove friend requests; view the accepted friends list. Symmetric friendship stored as one row per pair. | P, G | `UM-STD` |
| USER-6 | Friends-only presence | Online status is visible to accepted friends only, delivered via the WebSocket presence service with `lastSeenAt` persisted as a fallback. | P, R, G | `UM-STD`, `WEB-RT` |
| USER-7 | Admin user management | `GET /users`, `PATCH /users/:id`, `DELETE /users/:id` allow admins to manage other users; `moderator` can list and read but not mutate. | P, J, G | `UM-RBAC` |

### Two Factor Authentication

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| 2FA-1 | TOTP enrollment | Begin TOTP setup, scan the provisioning URI in an authenticator app, confirm with a 6-digit code. TOTP secret is encrypted at rest. | P, G | `UM-2FA` |
| 2FA-2 | Recovery codes | Ten one-time recovery codes are generated on enrollment and on regeneration; old codes are invalidated. | P, G | `UM-2FA` |
| 2FA-3 | Second-factor login | Login with 2FA enabled returns a challenge; completing it with a TOTP code or recovery code issues the session. Challenges are single-use and expire. | P, G | `UM-2FA` |
| 2FA-4 | 2FA disable & regeneration | Disable 2FA or regenerate recovery codes after reauthentication; disabling invalidates recovery codes and revokes other sessions. | P, G | `UM-2FA` |
| 2FA-5 | Replay and drift protection | Accepted TOTP time-steps cannot be reused; one 30-second step of clock drift is tolerated. | P | `UM-2FA` |

### Organizations

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| ORG-1 | Organization CRUD | Create, read, update (name, slug, optional description), and archive an organization. | P, J, G | `UM-ORG` |
| ORG-2 | Membership management | Add and remove members, change member roles; invitations are by username; owners cannot be removed or demoted. | P, J, G | `UM-ORG`, `UM-RBAC` |
| ORG-3 | Organization role enforcement | `requireOrgRole` guards and service checks enforce the organization role matrix; the API never discloses the existence of an organization the caller cannot access. | P, J | `UM-ORG`, `UM-RBAC` |

### Boards

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| BOARD-1 | Board CRUD | Create, read, update, and archive boards within an organization. | P, J, G | `UM-ORG` |
| BOARD-2 | Board membership and roles | Add, change, and remove board members; roles are `observer`, `member`, and `admin`. Org owners and admins have implicit board administration. | P, J, G | `UM-RBAC` |
| BOARD-3 | Board access rules | Organization members can read boards they have access to; explicit board observers are read-only; organization owners and admins retain implicit access. | P, J | `UM-RBAC` |

### Lists

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| LIST-1 | List CRUD | Create, rename, archive, and reorder lists within a board. | P, J, G | `WEB-COLLAB` |
| LIST-2 | Stable list ordering | `@@unique(board_id, position)` plus advisory locks and retries prevent duplicate positions under concurrent reorder. | P, R | `WEB-COLLAB`, `WEB-RT` |
| LIST-3 | Real-time list events | `list:created`, `list:updated`, and `list:deleted` are published to the board room. | R, P | `WEB-RT`, `WEB-COLLAB` |

### Cards

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| CARD-1 | Card CRUD | Create, edit, archive, and move cards between lists; cards carry title, description, due date, assignees, labels, and comments. | P, J, G | `WEB-COLLAB` |
| CARD-2 | Concurrent card moves | Moves run in a single transaction with a per-list advisory lock; `@@unique(list_id, position)` is retried on `P2002`/`P2034`. No duplicate positions under concurrency. | P, R | `WEB-COLLAB`, `WEB-RT` |
| CARD-3 | Real-time card events | `card:created`, `card:updated`, `card:moved`, and `card:deleted` are published to the board room; events are idempotent on the client. | R, P | `WEB-RT`, `WEB-COLLAB` |
| CARD-4 | Card assignees and labels | Assign users to a card and apply board-scoped labels through join tables. | P, G | `WEB-COLLAB` |

### Comments

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| CMT-1 | Comment CRUD | Create, edit, and soft-delete comments on cards; anyone with write access to the card may edit or delete a comment. | P, G | `WEB-COLLAB` |
| CMT-2 | Comment soft deletion | Comments are marked with `deletedAt` and filtered from default queries; related activity is preserved for audit. | P | `WEB-COLLAB` |

### Real-time (WebSockets)

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| RT-1 | WebSocket authentication | `/ws` upgrades are authenticated with the same session cookie as the REST API; unauthenticated sockets are closed with `4401`. | R, P | `WEB-RT` |
| RT-2 | Board subscription rooms | Clients subscribe with `subscribe:board`; the server checks board access before joining the in-memory room; disconnect removes the socket from all boards. | R, P | `WEB-RT`, `WEB-COLLAB` |
| RT-3 | Presence within a board | `presence:list`, `presence:joined`, `presence:left` are broadcast to the board room; multiple tabs per user are reference-counted; the board header shows an avatar stack of who is viewing. | R, P | `WEB-RT`, `WEB-COLLAB` |
| RT-4 | Friends presence subscription | `subscribe:friends` returns a snapshot and then streams `friend:presence` changes for accepted friends only. | R, P | `WEB-RT`, `UM-STD` |
| RT-5 | Heartbeat and silent-failure detection | The server pings every 30 s and terminates sockets with no pong for more than 60 s; the client reconnects with exponential backoff and jitter. | R | `WEB-RT` |
| RT-6 | Graceful shutdown | `SIGTERM`/`SIGINT` close WebSockets with `1001`, wait up to 5 s, then close the server and Prisma connections. | R | `WEB-RT` |
| RT-7 | Reconnection and resync | Clients reconnect with backoff, resubscribe, refetch board state through the REST API, and apply events idempotently. | G, R | `WEB-RT`, `WEB-COLLAB` |
| RT-8 | Next.js WS proxy | `server.mjs` forwards `wss://localhost/ws` to `ws://fastify:3000/ws` so WebSockets share the HTTPS origin. | R | `WEB-RT`, `WEB-FW` |
| RT-9 | Live board mutations | Events carry `entityId`, `actorUserId` and `timestamp`; the socket that made the change is skipped (`X-Socket-Id`); REST results and live events go through the same idempotent `applyBoardEvent`, also during a resync. | R | `WEB-RT`, `WEB-COLLAB` |
| RT-10 | Concurrent edits | Cards and lists carry a `version`; a write made from an old version gets `409` and the page refetches; older events are ignored; tested with two users against PostgreSQL. | R | `WEB-RT`, `WEB-COLLAB` |
| RT-11 | Editing indicators | `card:editing:started`/`card:editing:stopped` show who has a card open, on the card and in the task modal; one indicator per user and card, in memory only, cleared on close, disconnect or card deletion. | R | `WEB-RT`, `WEB-COLLAB` |

### Public API

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| API-1 | API key creation and revocation | Create API keys from the authenticated UI or `POST /api/v1/api-keys`; keys are shown once, stored as SHA-256 hashes, and revocable immediately. | J | `WEB-API` |
| API-2 | API-key authentication | `X-API-Key` header authenticates public API requests; API keys are scoped to the owning user's permissions. | J | `WEB-API` |
| API-3 | Public API endpoints | Versioned public API under `/api/v1/public/` exposing at least `GET`, `POST`, `PUT`, and `DELETE` for boards and related resources. | J | `WEB-API` |
| API-4 | Rate limiting per key | Fixed-window rate limit per API key with `429` and `Retry-After`; limits are configurable via `PUBLIC_API_RATE_LIMIT_RPM` and `PUBLIC_API_RATE_LIMIT_WINDOW_MS`. | J | `WEB-API` |
| API-5 | Interactive API documentation | Swagger UI at `/api/docs` and OpenAPI spec at `/api/docs/json`, with an "Authorize" button for API keys. | J | `WEB-API` |

### Notifications

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| NOTIF-1 | Notification endpoints | Notifications can be managed through API endpoints. | J | `WEB-NOTIF` |
| NOTIF-2 | Triggers for creation events | User-relevant creation events are notified, when: A card is assigned, a comment is created, a board member is added, an organization member is added. | J | `WEB-NOTIF` |
| NOTIF-3 | Triggers for update events | User-relevant update events are notified, when: A card is moved between lists, a card due date is changed, an organization member's role is changed. | J | `WEB-NOTIF` |
| NOTIF-4 | Triggers for delete events | User-relevant delete events are notified, when: A board member is removed, an organization member is removed, a card is deleted. | J | `WEB-NOTIF` |
| NOTIF-5 | Testing coverage for notifications | All notification events are covered with tests: Card, comment, board, and organization events. | J | `WEB-NOTIF` |
| NOTIF-6 | Frontend notification bell and unread count | A bell icon is displayed in the header showing the number of unread notifications. | G | `WEB-NOTIF` |
| NOTIF-7 | Frontend notification list and read actions | User notifications are displayed in a list and can be marked as read. | G | `WEB-NOTIF` |

### Web Design

| ID | Feature | Description | Team | Module(s) |
|---|---|---|---|---|
| DESIGN-1 | Custom design tokens | A single source of truth for colors, typography, spacing, shadows, and motion, consumed by every component. | G | `WEB-DESIGN` |
| DESIGN-2 | Reusable component library (≥10 components) | A library of typed, accessible, reusable components consumed across the app without modification. | G | `WEB-DESIGN` |
| DESIGN-3 | Curated icon set | A re-exported, consistently used icon set, with size and color driven by tokens. | G | `WEB-DESIGN` |

### Users and roles

#### Self-service profile

From **Mi perfil** (`/profile`), signed-in users can edit their display name, biography, and email.

- `GET /api/v1/users/me` returns the current user's profile, including nullable `bio` and `avatarUrl`.
- `PATCH /api/v1/users/me` accepts `displayName` (1–100 characters), `bio` (up to 500 characters), and a valid `email`. Send `null` to clear the display name or bio; an email cannot be removed. The response contains the updated profile.
- Sending `email` requires recent reauthentication via `POST /api/v1/reauthenticate` in the same session, including a second factor when enabled. Duplicate email addresses return `409 Conflict`.

#### Public profile

`GET /api/v1/users/:id/profile` accepts the user ID returned by the people search. Any signed-in user can read the public profile of an active account. The response is `{ user: { id, username, displayName, avatarUrl, bio, createdAt, role } }`. The display name, avatar URL, and biography can be null. The join date is an ISO 8601 timestamp. Missing, disabled, and deleted accounts return `404 USER_NOT_FOUND`.

The profile response excludes email and account status. The signed-in user's own profile is available at `GET /api/v1/users/me`. For online status and last-seen time, use `GET /api/v1/users/:id/presence`, which is available to the profile owner and accepted friends.

#### Profile avatar

- `POST /api/v1/users/me/avatar` accepts a single multipart file in the `avatar` field. PNG, JPEG and WebP are supported up to 2 MiB. It returns `201` with the new `avatarUrl` and removes the previous file.
- `DELETE /api/v1/users/me/avatar` returns `204` and restores the default avatar. The profile offers a preview before upload and shows upload progress.
- Images are served from `/api/v1/avatars/:filename` under immutable URLs. Docker Compose persists files in the `uploads_data` volume. Outside Compose, set `UPLOADS_DIR` to a writable directory (default `uploads`). Avatar files are stored in its `avatars` subdirectory.

#### Friendships

All endpoints below require an authenticated session. Use `GET /api/v1/users/search?q=...` to find active users by username or display name. Search ignores letter case, excludes the caller, and supports `limit` and `offset`. Results contain the user's ID, username, display name and avatar URL.

1. Send `POST /api/v1/friends/requests` with `{ "userId": "..." }`. A new request returns `201 Created`. A request to yourself returns `400`. An existing pending request in either direction or an accepted friendship returns `409`.
2. The recipient sees the pending request in `GET /api/v1/friends/requests`. Only the recipient can resolve it with `POST /api/v1/friends/requests/:id/accept` or `POST /api/v1/friends/requests/:id/decline`. Declining deletes the request, so a new request can be sent later.
3. After acceptance, both users see the friendship and its `onlineStatus` in `GET /api/v1/friends`. Either user can remove it with `DELETE /api/v1/friends/:userId`.

The sender can retrieve their pending outgoing requests with `GET /api/v1/friends/requests/outgoing`. The response contains `requests` with `id`, `createdAt` and `recipient` (the recipient's public summary: `id`, `username`, `displayName` and `avatarUrl`). Accepted or declined requests disappear from this list.

Authenticated users can view an active user's accepted friends with `GET /api/v1/users/:id/friends`. It returns `{ friends: [{ id, username, displayName, avatarUrl, onlineStatus }] }`; pending requests are excluded. `onlineStatus` is `online` or `offline` only for the viewer and their accepted friends, and `null` for everyone else. Missing, disabled, or deleted profile users return `404`.

After a new request is saved, the server sends `{"type":"friends:request","requestId":"...","senderId":"..."}` to the recipient's authenticated connections on `/ws`. The server routes it by the session user, so the client does not send a user ID or need `subscribe:friends` for this notification. Fetch `GET /api/v1/friends/requests` on connection, on this event and after accepting or declining a request to keep the incoming-request badge in sync. Events are not replayed after reconnecting.

Online status is provided by the WebSocket presence service; `lastSeenAt` is the persisted fallback. An authenticated client should keep a connection to `/ws` open throughout the application and send `{"type":"subscribe:friends"}` after `ready`. It receives `{"type":"friends:presence:state","users":[{"id":"...","status":"online"}]}` followed by `{"type":"friend:presence","userId":"...","status":"offline"}` changes for accepted friends only. After reconnecting, subscribe again to get a fresh snapshot. `GET /api/v1/users/:id/presence` returns status and last-seen time to that user or an accepted friend; `GET /api/v1/friends` also includes `onlineStatus`. Presence is maintained in memory for the single backend process, counts all authenticated sockets, and waits 10 seconds after the last disconnect before reporting offline. After a restart users are offline until they reconnect. A silently broken connection can take the WebSocket heartbeat timeout plus the grace period to appear offline. The global connection and friend/profile UI are frontend work still to be integrated.

| Scope | Roles | Meaning |
| --- | --- | --- |
| Global | `user`, `moderator`, `admin` | Moderators and admins can read users; admins can manage them. |
| Organization | `member`, `admin`, `owner` | Membership roles used by organization operations. |
| Board | `observer`, `member`, `admin` | Observers have read-only access; members and admins have broader board permissions. |

Roles are defined in `src/modules/authorization/roles.ts` and constrained by Prisma enums. The role migration preserves existing values and fails on unknown values; inspect and correct any such records before applying it. Global roles apply to user administration; organization and board membership roles apply to their respective resources. A global administrator does not automatically become an organization or board administrator.

The tables below describe the current **backend API**, not frontend visibility. All listed operations require an authenticated session. A missing or invalid session returns `401`; insufficient roles normally return `403` with a machine-readable error code. Missing, archived, or inaccessible organizations and boards can return `404` rather than disclose their existence. Prefix the relative paths below with `/api/v1` for both browser and direct backend requests.

#### Global roles

| Action | `user` | `moderator` | `admin` |
| --- | --- | --- | --- |
| Read own account (`GET /me`) | Yes | Yes | Yes |
| List and read other users | No | Yes | Yes |
| Edit or soft-delete other users | No | No | Yes |
| Use `GET /admin-users` | No | No | Yes |

| Endpoint | Required global role | Purpose |
| --- | --- | --- |
| `GET /users` | moderator or admin | List users with `limit`, `offset`, optional `role` and `status` filters; deleted users are excluded by default. |
| `GET /users/:id` | moderator or admin | Read a user's public account fields. |
| `PATCH /users/:id` | admin | Update display name, email, role, or active/disabled status. |
| `DELETE /users/:id` | admin | Soft-delete another user, preserving related records. |
| `GET /admin-users` | admin | Administrator-only listing endpoint. |

Administrators cannot change their own role, disable their own account, or delete themselves. A database transaction serializes changes that could remove the last active administrator. Disabled and deleted accounts cannot authenticate. User responses do not contain password hashes, TOTP secrets or recovery codes.

#### Organization roles

Any authenticated user can create an organization and becomes its `owner`. The following permissions apply within an organization to which the user belongs:

`POST /api/v1/organizations` and `PATCH /api/v1/organizations/:organizationId` accept an optional `description` (up to 5,000 characters). Creation returns 201 with the organization and its owner role. PATCH accepts `null` to clear it. Existing organizations have a null description until one is set.

| Action | `member` | `admin` | `owner` |
| --- | --- | --- | --- |
| Read the organization and list its boards | Yes | Yes | Yes |
| Update organization settings | No | Yes | Yes |
| Create a board | No | Yes | Yes |
| Add an active user as `member` | No | Yes | Yes |
| Add an active user as `admin` | No | No | Yes |
| Change an existing member's role | No | No | Yes, except an `owner` role |
| Remove a `member` | No | Yes | Yes |
| Remove an `admin` | No | No | Yes |
| Remove an `owner` or change their role | No | No | No |
| Archive the organization | No | No | Yes |

`PUT /organizations/:organizationId/members/:userId` adds a user or sets their role; its body contains `role: "member"` or `role: "admin"`. An organization admin may repeat an unchanged `member` assignment, but cannot assign an admin role or change an existing role. `DELETE /organizations/:organizationId/members/:userId` removes a membership and its board memberships in that organization. `DELETE /organizations/:organizationId` archives the organization. These are soft archives of the organization itself; membership removal deletes the relevant membership records.

`POST /api/v1/organizations/:organizationId/members` adds an active user by username with `{ "username": "...", "role": "member" }`; `role` defaults to `member`. Owners may add admins. A duplicate returns 409 `ORGANIZATION_MEMBER_EXISTS`. Owners cannot be removed or demoted; attempts return 403 `ORGANIZATION_OWNER_IMMUTABLE`.

#### Board roles

The user must belong to the board's organization. Organization `owner` and `admin` roles grant implicit board administration. An organization `member` without an explicit board membership has the effective board `member` role and can write; an explicit `observer` is read-only. An explicit board `member` can write, and an explicit board `admin` can manage the board.

| Action | Board `observer` | Org member without board membership or board `member` | Board `admin` | Org `admin` | Org `owner` |
| --- | --- | --- | --- | --- | --- |
| Read board, lists, cards and comments | Yes | Yes | Yes | Yes | Yes |
| Create or edit lists, cards and comments; archive cards | No | Yes | Yes | Yes | Yes |
| Edit board settings | No | No | Yes | Yes | Yes |
| Add, change or remove board members | No | No | Yes | Yes | Yes |
| Archive board | No | No | Yes | Yes | Yes |

Board members being added must already belong to the organization. The current API lets a board administrator assign any of the three board roles and remove board memberships; organization owners and admins retain their implicit access even if an explicit board membership is removed. A member with write access may edit or soft-delete any comment on an accessible card, regardless of its author.

| Endpoint | Required scope |
| --- | --- |
| `GET /organizations/:organizationId/boards` | Organization member |
| `POST /organizations/:organizationId/boards` | Organization admin or owner |
| `GET /boards/:boardId` | Organization member |
| `PATCH /boards/:boardId` | Board admin, organization admin or owner |
| `PUT /boards/:boardId/members/:userId` | Board admin, organization admin or owner; body `role` is `observer`, `member` or `admin` |
| `DELETE /boards/:boardId/members/:userId` | Board admin, organization admin or owner |
| `DELETE /boards/:boardId` | Board admin, organization admin or owner; archives the board |
| `GET /boards/:boardId/lists`, `GET /lists/:listId/cards`, `GET /cards/:cardId`, `GET /cards/:cardId/comments` | Organization member with read access |
| `POST /boards/:boardId/lists`, `PATCH /lists/:listId`, `POST /boards/:boardId/lists/reorder` | Board member or admin, organization admin or owner |
| `POST /lists/:listId/cards`, `PATCH /cards/:cardId`, `POST /cards/:cardId/move`, `DELETE /cards/:cardId` | Board member or admin, organization admin or owner; moving a card requires write access to both lists |
| `POST /cards/:cardId/comments`, `PATCH /cards/:cardId/comments/:commentId`, `DELETE /cards/:cardId/comments/:commentId` | Board member or admin, organization admin or owner |

Scoped route guards are implemented in `src/modules/authorization/requireScopeRole.ts`; organization, board, list, card and comment services also check the applicable permissions. User-administration routes use `requireRole` and the user service. Global user mutations use an advisory transaction lock to protect the last active administrator. These backend checks remain authoritative even when a future frontend hides actions.

Organization routes apply `requireAuth` followed by `requireOrgRole`. Requests without a session receive 401 and non-members receive 404. Only owners can archive an organization.

Real administrative accounts need to be provisioned securely by the team. Run `npm run test:rbac:integration` to exercise the 11.7 global, organization and board role matrices against the real API and PostgreSQL. It requires Node.js, Docker and Docker Compose. The command builds the backend, creates a uniquely named isolated Compose project, applies migrations, runs `test/integration/rbac.postgres.test.ts`, and removes its containers and network afterward. The database uses ephemeral storage and no host ports; it does not connect to the application's existing database. The fixed credentials in `test/compose.rbac.yml` are only for that isolated test project.

For a faster check, `npm run test:rbac` runs `test/integration/rbac.routes.test.ts` using in-memory test repositories. Both suites include allowed and forbidden cases; the PostgreSQL suite also checks persistent membership removal and concurrent protection of the last active administrator.

For an isolated example of the three roles, see [the RBAC demo](document/md/rbac-demo.md). Its explicit development-only `npm run seed:demo` command requires a disposable database whose name ends in `_demo` and the confirmation variable `DEMO_SEED_CONFIRM=yes`. The example accounts are `demo_admin` (`admin@example.com`), `demo_moderator` (`moderator@example.com`), and `demo_user` (`user@example.com`); their example-only password is `ChangeMe123456!`. Sign in with the username. Never use these credentials on shared or production data.

`GET /api/v1/organizations/:organizationId/members` provides an organization's member names and roles to its members. Backend authorization remains authoritative.

### Coverage cross-check

This table shows that every claimed module is backed by at least one feature above.

| Module | Points | Backing features |
|---|---|---|
| `WEB-FW` | 2 | INFRA-1 through INFRA-7 |
| `WEB-RT` | 2 | RT-1 through RT-11; LIST-2, LIST-3, CARD-2, CARD-3; USER-7 |
| `WEB-API` | 2 | API-1 through API-5 |
| `WEB-ORM` | 1 | INFRA-8 |
| `WEB-NOTIF` | 1 | NOTIF-1 through NOTIF-7 |
| `WEB-COLLAB` | 1 | LIST-1 through LIST-3; CARD-1 through CARD-4; CMT-1, CMT-2; RT-2, RT-3, RT-7, RT-9, RT-10, RT-11 |
| `UM-ORG` | 2 | ORG-1, ORG-2, ORG-3; BOARD-1 |
| `UM-RBAC` | 2 | AUTHZ-1 through AUTHZ-5; USER-8; ORG-2, ORG-3; BOARD-2, BOARD-3 |
| `UM-2FA` | 1 | 2FA-1 through 2FA-5 |
| `UM-STD` | 2 (bonus) | AUTH-1 through AUTH-6; USER-1 through USER-7; USER-4; USER-5; SEARCH-1 |
| `WEB-DESIGN` | 1 (bonus) | DESIGN-1 through DESIGN-3 |
| `WEB-TEST` | 2 (bonus) | TEST-1 through TEST-12 |

## Modules

- Web: frontend + backend frameworks (Major)
- Web: real-time updates (Major)
- Web: public API (Major)
- Web: ORM (Minor)
- Web: notifications (Minor)
- Web: real-time collaboration (Minor)
- User Management: organizations CRUD (Major)
- User Management: roles & permissions (Major)
- User Management: 2FA (Minor)
- User Management: standard user management (Major, bonus)
- Web: custom-made design system (Minor, bonus)
- Web: user interaction / chat (Major, bonus)

Total major modules: 7 points
Total minor modules: 5 points

Calculation of total points: (7 pt * 2 pt) + 5 pt = 19 points

### Real-time updates and real-time collaboration are two modules

We claim two distinct modules: (1) Real-time updates via WebSockets — the infrastructure that pushes server-side changes to connected clients. (2) Real-time collaborative features — the shared experience layer on top of that infrastructure: presence (who is viewing), live awareness (who is editing what), and conflict-free concurrent editing. The two are related but distinct; the first is a transport, the second is a collaboration feature.

In practice, the first module knows nothing about boards, cards or users working together: it would work the same for any other data. The second one decides who is on a board, what each change means for the others, and what happens when two people change the same thing. The interpretation we chose for the collaboration module, and why, is recorded in [document/md/decisions.md](document/md/decisions.md).

#### Web: real-time updates via WebSockets (Major, `WEB-RT`, Epic 5)

The transport: one authenticated, long-lived connection per browser tab that the server can push to and that survives restarts.

| What | Where |
| --- | --- |
| WebSocket proxy in the custom HTTPS server: forwards `wss://localhost/ws` to Fastify | [`frontend/server.mjs`](frontend/server.mjs) |
| `/ws` endpoint, message dispatch and graceful shutdown | [`src/ws/registerWebSocket.ts`](src/ws/registerWebSocket.ts) |
| Authentication of the upgrade with the session cookie (`4401` otherwise) | [`src/ws/authenticateSocket.ts`](src/ws/authenticateSocket.ts) |
| Validation of every client message with zod | [`src/ws/types.ts`](src/ws/types.ts) |
| Heartbeat: ping every 30 s, dead sockets terminated after 60 s | [`src/ws/heartbeat.ts`](src/ws/heartbeat.ts) |
| Interface the services use to push an event to a board, without knowing about sockets | [`src/ws/boardEvents.ts`](src/ws/boardEvents.ts) |
| Client connection, reconnection with exponential backoff and jitter, resubscription | [`frontend/lib/useBoardSocket.ts`](frontend/lib/useBoardSocket.ts) |

Features: RT-1, RT-2, RT-4 to RT-8. Tests: [`test/integration/websocket.routes.test.ts`](test/integration/websocket.routes.test.ts) (authentication, validation, subscriptions, cleanup of dropped sockets) and [`src/ws/heartbeat.test.ts`](src/ws/heartbeat.test.ts).

#### Web: real-time collaborative features (Minor, `WEB-COLLAB`, Epic 9)

The collaboration layer: who is on the board, what the others are doing, and no lost or corrupted data when two people change the same thing.

| What | Where |
| --- | --- |
| Presence store: who is viewing each board, one entry per user however many tabs they have | `BoardRooms` (`join`, `leave`, `remove`) in [`src/ws/boardRooms.ts`](src/ws/boardRooms.ts); shown by [`BoardPresence.tsx`](frontend/components/board/boardPresence/BoardPresence.tsx) |
| Fan-out of every change to the board's room, skipping the socket that made it | `this.boardEvents.publish(...)` in [`src/modules/cards/cards.service.ts`](src/modules/cards/cards.service.ts) and [`src/modules/lists/lists.service.ts`](src/modules/lists/lists.service.ts); `BoardRooms.publish` and [`src/ws/originSocket.ts`](src/ws/originSocket.ts) |
| Applying changes on the board page: REST results and live events, idempotent, older versions ignored | [`applyBoardEvent.ts`](frontend/components/board/applyBoardEvent.ts), [`useBoardSync.ts`](frontend/components/board/useBoardSync.ts), [`useKanbanHandlers.ts`](frontend/components/board/kanbanBoard/useKanbanHandlers.ts) |
| Conflict resolution transaction: row lock, version check and write in one transaction, `409` for a stale write | `lockActiveCard`, `update` and `move` in [`src/modules/cards/cards.prismaRepository.ts`](src/modules/cards/cards.prismaRepository.ts); `update` in [`src/modules/lists/lists.prismaRepository.ts`](src/modules/lists/lists.prismaRepository.ts) |
| Unique positions under concurrent moves: per-list advisory lock and retries | `retryPositions` and `lockActiveLists` in [`src/modules/cards/cards.prismaRepository.ts`](src/modules/cards/cards.prismaRepository.ts) |
| Live awareness: who is editing which card | `startEditing` and `stopEditing` in [`src/ws/boardRooms.ts`](src/ws/boardRooms.ts); [`CardEditors.tsx`](frontend/components/board/taskCard/CardEditors.tsx) and the notice in [`TaskModal.tsx`](frontend/components/board/taskModal/TaskModal.tsx) |

Features: RT-3, RT-9 to RT-11, CARD-2, LIST-2. Tests: presence, live mutations and editing indicators in [`test/integration/websocket.routes.test.ts`](test/integration/websocket.routes.test.ts); two users editing the same card and list against PostgreSQL in [`test/integration/concurrency.postgres.test.ts`](test/integration/concurrency.postgres.test.ts) (`npm run test:cards:integration`). How each part works is described in [WebSockets](#websockets), [Concurrent edits](#concurrent-edits-story-93) and [Editing indicators](#editing-indicators-story-94).

#### Real-time collaboration demo (two browsers, about 90 seconds)

Before starting: run `docker compose up --build`, register two users (Alice and Bob) at `https://localhost/signup`, and as Alice create a workspace, add Bob to it as a member in the workspace settings, and create a board with two lists and one card. Use a normal window for Alice and a private window (or another browser) for Bob, so that they do not share the session cookie.

1. **Presence.** Alice opens the board. Bob opens the same board. Within two seconds, each header shows both avatars. Hovering an avatar shows the name.
2. **Live changes.** Alice creates a card, edits its title, and moves it to the other list. Bob's board shows each change at once, without reloading.
3. **Who is editing.** Alice opens the card. In Bob's board, the card shows Alice's avatar and "Alice está editando". Bob opens the same card: his task modal says that Alice is editing it.
4. **Concurrent edit.** With both modals open on that card, Alice changes the title and saves. Then Bob changes the title and saves. Bob's save is rejected without losing anything: his modal keeps what he typed and says that someone else changed the task, and his board shows Alice's title. Both boards now show the same card. Bob reopens the task and can save again on top of Alice's change.
5. **Leaving.** Alice closes her window. Within a second, Bob's header no longer shows her, and no card shows her as editing.

Optional: with both windows open, run `docker compose restart fastify`. Both boards show that the real-time connection is down, reconnect on their own, and keep working.

- **User Management — Organization system** ([three-minute organizations demo](document/md/organizations.md))

## Individual Contributions

### pablgarc

Pablo contributed in the backend development of the following modules:

- Authentication
- Authorization
- Boards
- Cards
- Comments
- Lists
- Organizations
- Sessions
- TwoFactor
- Users

### jonnavar

Jonathan was in charge of project documentation, as well as writing of epics and user stories in the GitHub Project.

He also contributed in the backend development of the following modules:

- ApiKeys
- Authentication
- Boards
- Cards
- Comments
- Lists
- Organizations
- PublicApi

### gsoteldo

Gabriel contributed in the frontend development of the following modules:

- ApiKeys
- Authentication
- Authorization
- Boards
- Cards
- Comments
- Lists
- Organizations
- Sessions
- TwoFactor
- Users

### jorexpos

Jorge implemented the container configuration architecture in Docker.

He configured HTTPS and TLS self-signed certificates.

He also contributed in the backend development of the following modules:

- WebSockets
- Authentication
- Authorization
- Boards
- Cards
- Comments
- Lists
- Organizations
- Sessions
- TwoFactor
- Users

## Public API

TaskFlow exposes an API-key-authenticated public API under "/api/v1/public/" so that external tools can read and manage boards without a browser session.

- Authentication: API keys, sent in the "X-API-Key" header. Keys are created from the authenticated UI or via "POST /api/v1/api-keys", returned once in plaintext, and stored only as a SHA-256 hash. Revoking a key takes effect immediately.
- Versioning: "/api/v1/...". Future breaking changes will ship as "/api/v2/...".
- Error shape: `{ "error": "<CODE>", "message": "<human readable>" }`, matching the rest of the backend.

Interactive Swagger UI:

- Local development server: "http://localhost:3000/api/docs"
- Docker container: "https://localhost/api/docs"

OpenAPI spec:

- Local development server: "http://localhost:3000/api/docs/json"
- Docker container: "https://localhost/api/docs/json"

Use the "Authorize" button to enter an API key created via "POST /api/v1/api-keys".

### Rate limiting

Requests to "/api/v1/public/..." are rate-limited per API key.

- Default limit: 60 requests per minute per key.
- The request window is fixed.
- When exceeded, the API responds with:
  - Status "429 Too Many Requests"
  - Header "Retry-After: <seconds>" — seconds until the window resets
  - Body: `{ "error": "RATE_LIMITED", "message": "..." }`
- Session-authenticated routes ("/boards", "/cards", ...) are not rate-limited by this mechanism.
- The limiter is in-memory, so limits apply per process. This is intentional for the single-instance deployment described in "docker-compose.yml".

### Configuration

Rate limiting is configured through environment variables:

| Variable | Default | Purpose |
|---|---|---|
| "PUBLIC_API_RATE_LIMIT_RPM" | "60" | Requests allowed per API key per window. |
| "PUBLIC_API_RATE_LIMIT_WINDOW_MS" | "60000" | Window length in milliseconds. |

## Testing

This application is covered by multiple layers of automated tests.

- Unit tests are focused on one function or class in isolation. There should be many unit tests because they provide quick feedback when something breaks.

- Integration tests focus on the full request path: Route -> Service -> Repository -> DB. They are more expensive than unit tests but still relatively fast.

- End-to-end tests simulate a real user going through the entire system. They are the slowest, most fragile, and most expensive to maintain. They should only be used for critical user flows and high-risk areas.

Unit tests may use mocks or in-memory repositories. The default HTTP integration suite uses in-memory repositories; the PostgreSQL suites exercise real persistence.

### Testing Pyramid

To decide how many tests should we make for each type, we follow the approach of the testing pyramid.

The testing pyramid is a model for thinking about how many tests of each kind a healthy project should have.

The key insight behind the testing pyramid is economic: Bugs caught by a fast unit test are usually fixed in minutes, while the same bug caught by an E2E test might take days to trace because the failure could be anywhere in the stack.

### Location of Test Files

We use two testing conventions to determine where the testing files are located: unit tests are colocated and integration tests are in a separate directory.

```text
src/modules/apiKeys/
├── apiKeys.service.ts
├── apiKeys.service.test.ts        ← unit tests for the service
├── apiKeys.repository.ts
├── apiKeys.prismaRepository.ts
├── apiKeys.routes.ts
└── apiKeys.types.ts
```

The benefits of colocated unit tests are that refactoring is easier (move a file, its test follows), and the tests are easily discoverable.

Is worth mentioning that unit tests leverage in-memory repositories that are implemented for each module, instead of using DB mocks.

Integration tests touch multiple modules and often share setup (a test DB, a built app instance).

This is why they are located in a top-level "test" directory.

```text
test/
├── integration/                  # HTTP tests and PostgreSQL suites
├── compose.rbac.yml              # isolated RBAC test stack
├── Dockerfile.rbac               # Node 22 test image
├── run-rbac.integration.mjs
└── run-2fa.integration.mjs
```

The app.ts from the main application exports the buildApp() function, allowing tests to build an application for each test suite without affecting the main application sources.

Integration tests have a different setup needs (DB lifecycle, teardown) and different runtime characteristics than the main application, so they work separately.

The benefit of placing integration tests in a separate directory is that allows to differentiate unit tests from integration tests easily.

### Running tests

Install backend dependencies with `npm ci`. Use a Node.js version supported by Vitest (Node 22.12 or newer in the Node 22 series). Docker must be running for the PostgreSQL suites; the RBAC suite also needs Docker Compose. Run these commands from the repository root:

| Command | What it runs |
| --- | --- |
| `npm test` | Unit tests in `src/**/*.test.ts`. |
| `npm run test:integration` | HTTP integration tests using in-memory repositories; PostgreSQL tests are excluded. |
| `npm run test:rbac` | The in-memory RBAC route suite. |
| `npm run test:2fa:integration` | 2FA lifecycle with a temporary PostgreSQL container on a randomly assigned localhost port. |
| `npm run test:cards:integration` | Concurrent card creation and moves, concurrent edits by two users (versions, conflicts, reorder rollback), and their WebSocket events, with a temporary PostgreSQL container on a randomly assigned localhost port. |
| `npm run test:rbac:integration` | RBAC with a temporary Compose stack and PostgreSQL; the test image uses Node 22 and does not download a browser. |
| `npm run test:coverage` | Unit coverage. |
| `npm run test:integration:coverage` | Coverage for the in-memory HTTP integration suite. |

The PostgreSQL runners apply migrations to disposable databases with test-only credentials and remove their containers afterward. They do not use the application database. There is no single command that runs all four suites: run `npm test`, `npm run test:integration`, and both PostgreSQL commands for the full set. One API-key integration case is currently marked `skip` in `test/integration/apiKeys.routes.test.ts` and will not run automatically.

### Smoke tests

The project includes comprehensive smoke tests for chosen functionalities. They are located in the "test/smoke/" directory.

The file "test-lib.sh" contains reusable functions shared by all smoke tests.

Currently, the following functionalities are covered under smoke tests:

- Public API (public-api.sh): Register/login user, create org, create api key, consume all endpoints, revoke api key, trigger status code 429, delete resources.

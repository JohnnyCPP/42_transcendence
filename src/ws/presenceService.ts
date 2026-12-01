import type { AuthenticatedSocket } from './types.js';
import type { FriendsRepository } from '../modules/friends/friends.repository.js';
import type { UsersRepository } from '../modules/users/users.repository.js';

/** Process-local presence; a user remains online until their last socket has gone. */
export class PresenceService {
  private readonly clients = new Map<string, Set<AuthenticatedSocket>>();
  private readonly pending = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly online = new Set<string>();
  private readonly subscribers = new Set<AuthenticatedSocket>();
  private stopped = false;

  constructor(private readonly friends: FriendsRepository, private readonly users: UsersRepository,
    private readonly logError: (error: unknown) => void, private readonly graceMs = 10_000) {}

  isOnline(id: string): boolean { return this.online.has(id); }
  subscribe(socket: AuthenticatedSocket): void { this.subscribers.add(socket); }

  notifyFriendRequest(recipientId: string, requestId: string, senderId: string): void {
    const message = JSON.stringify({ type: 'friends:request', requestId, senderId });
    for (const socket of this.clients.get(recipientId) ?? []) {
      if (socket.readyState !== socket.OPEN) continue;
      try {
        socket.send(message, (error) => { if (error) this.logError(error); });
      } catch (error) {
        // The request is already stored. Failed delivery must not change its HTTP result.
        this.logError(error);
      }
    }
  }

  connect(socket: AuthenticatedSocket): void {
    const id = socket.user.id;
    const timer = this.pending.get(id);
    if (timer) clearTimeout(timer);
    this.pending.delete(id);
    const sockets = this.clients.get(id) ?? new Set<AuthenticatedSocket>();
    sockets.add(socket);
    this.clients.set(id, sockets);
    const changed = !this.online.has(id);
    this.online.add(id);
    void this.users.setLastSeenAt(id, new Date()).catch(this.logError);
    if (changed) void this.broadcast(id).catch(this.logError);
  }

  disconnect(socket: AuthenticatedSocket): void {
    this.subscribers.delete(socket);
    if (this.stopped) return;
    const id = socket.user.id;
    const sockets = this.clients.get(id);
    if (!sockets?.delete(socket) || sockets.size) return;
    this.clients.delete(id);
    const timer = setTimeout(() => {
      this.pending.delete(id);
      if (this.clients.has(id)) return;
      this.online.delete(id);
      void this.users.setLastSeenAt(id, new Date()).catch(this.logError);
      void this.broadcast(id).catch(this.logError);
    }, this.graceMs);
    timer.unref();
    this.pending.set(id, timer);
  }

  closeSession(sessionId: string): void {
    for (const sockets of this.clients.values())
      for (const socket of sockets)
        if (socket.sessionId === sessionId) socket.close(4401, 'Session revoked');
  }

  shutdown(): void {
    this.stopped = true;
    for (const timer of this.pending.values()) clearTimeout(timer);
    this.pending.clear();
    this.clients.clear();
    this.online.clear();
    this.subscribers.clear();
  }

  private async broadcast(userId: string): Promise<void> {
    const friendships = await this.friends.listForUser(userId, 'accepted');
    for (const friendship of friendships) {
      const friendId = friendship.userAId === userId ? friendship.userBId : friendship.userAId;
      // Recheck after the async lookup so a removed friendship cannot keep receiving updates.
      if ((await this.friends.findByPair({ userAId: friendship.userAId, userBId: friendship.userBId }))?.status !== 'accepted') continue;
      const message = JSON.stringify({ type: 'friend:presence', userId, status: this.isOnline(userId) ? 'online' : 'offline' });
      for (const socket of this.clients.get(friendId) ?? [])
        if (this.subscribers.has(socket) && socket.readyState === socket.OPEN) socket.send(message);
    }
  }
}

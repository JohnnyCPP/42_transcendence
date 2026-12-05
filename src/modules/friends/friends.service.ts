import { createRandomToken } from '../../shared/crypto/createRandomToken.js';
import { badRequest, conflict, notFound } from '../../shared/errors/httpErrors.js';
import type { UsersService } from '../users/users.service.js';
import type { FriendPair, FriendsRepository, Friendship, RequestDirection } from './friends.repository.js';

export interface FriendsPresence {
  isOnline(userId: string): boolean;
  notifyFriendRequest(recipientId: string, requestId: string, senderId: string): void;
  notifyFriendshipChanged(userId: string): void;
}

export const noopFriendsPresence: FriendsPresence = {
  isOnline: () => false,
  notifyFriendRequest: () => {},
  notifyFriendshipChanged: () => {},
};

function orderedPair(firstId: string, secondId: string): FriendPair {
  return firstId < secondId ? { userAId: firstId, userBId: secondId } : { userAId: secondId, userBId: firstId };
}

export class FriendsService {
  constructor(private readonly repository: FriendsRepository, private readonly users: UsersService,
    private readonly presence: FriendsPresence = noopFriendsPresence) {}

  async areFriends(first: string, second: string): Promise<boolean> {
    return (await this.repository.findByPair(orderedPair(first, second)))?.status === 'accepted';
  }

  async sendRequest(senderId: string, recipientId: string) {
    if (senderId === recipientId) throw badRequest('You cannot send yourself a friend request', 'SELF_FRIEND_REQUEST');
    const recipient = await this.users.findById(recipientId);
    if (recipient?.status !== 'active') throw notFound('User not found', 'USER_NOT_FOUND');

    const pair = orderedPair(senderId, recipientId);
    const request = await this.repository.createRequest({
      ...pair,
      id: createRandomToken(16),
      requestedById: senderId
    });
    if (request) {
      this.presence.notifyFriendRequest(recipientId, request.id, senderId);
      return { ...request, status: 'pending' as const };
    }

    const existing = await this.repository.findByPair(pair);
    if (existing?.status === 'accepted') throw conflict('You are already friends', 'ALREADY_FRIENDS');
    if (existing?.status === 'pending') throw conflict('A friend request is already pending', 'FRIEND_REQUEST_PENDING');
    throw conflict('The friendship changed. Try again.', 'FRIENDSHIP_CHANGED');
  }

  async listRequests(userId: string) {
    const contacts = await this.listContacts(userId, 'pending');
    return contacts.map(({ friendship, user }) => ({
      id: friendship.id,
      createdAt: friendship.createdAt,
      requestedBy: user
    }));
  }

  async listOutgoingRequests(userId: string) {
    const contacts = await this.listContacts(userId, 'pending', 'outgoing');
    return contacts.map(({ friendship, user }) => ({
      id: friendship.id,
      createdAt: friendship.createdAt,
      recipient: user
    }));
  }

  async listFriends(userId: string) {
    const contacts = await this.listContacts(userId, 'accepted');
    return contacts.map(({ user }) => ({ ...user, onlineStatus: this.presence.isOnline(user.id) ? 'online' as const : 'offline' as const }));
  }

  async listProfileFriends(profileUserId: string, viewerId: string) {
    const profileUser = await this.users.findById(profileUserId);
    if (profileUser?.status !== 'active') throw notFound('User not found', 'USER_NOT_FOUND');

    const contacts = await this.listContacts(profileUserId, 'accepted');
    const visibleIds = profileUserId === viewerId
      ? new Set(contacts.map(({ user }) => user.id))
      : new Set((await this.listContacts(viewerId, 'accepted')).map(({ user }) => user.id));
    return contacts.map(({ user }) => ({
      ...user,
      onlineStatus: user.id === viewerId || visibleIds.has(user.id)
        ? (this.presence.isOnline(user.id) ? 'online' as const : 'offline' as const)
        : null
    }));
  }

  async resolveRequest(id: string, recipientId: string, action: 'accept' | 'decline'): Promise<void> {
    const senderId = (await this.listRequests(recipientId)).find((request) => request.id === id)?.requestedBy.id;
    if (!(await this.repository.resolveRequest(id, recipientId, action))) {
      throw notFound('Pending friend request not found', 'FRIEND_REQUEST_NOT_FOUND');
    }
    this.presence.notifyFriendshipChanged(recipientId);
    if (senderId) this.presence.notifyFriendshipChanged(senderId);
  }

  async removeFriend(userId: string, friendId: string): Promise<void> {
    if (!(await this.repository.removeFriend(orderedPair(userId, friendId)))) {
      throw notFound('Friendship not found', 'FRIENDSHIP_NOT_FOUND');
    }
    this.presence.notifyFriendshipChanged(userId);
    this.presence.notifyFriendshipChanged(friendId);
  }

  private async listContacts(userId: string, status: Friendship['status'], direction?: RequestDirection) {
    const friendships = await this.repository.listForUser(userId, status, direction);
    if (friendships.length === 0) return [];
    const otherUserId = (pair: FriendPair) => pair.userAId === userId ? pair.userBId : pair.userAId;
    const summaries = await this.users.findActiveSummaries(friendships.map(otherUserId));
    const usersById = new Map(summaries.map((user) => [user.id, user]));
    return friendships.flatMap((friendship) => {
      const user = usersById.get(otherUserId(friendship));
      return user ? [{ friendship, user }] : [];
    });
  }
}

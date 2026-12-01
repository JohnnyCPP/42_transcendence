export type FriendPair = { userAId: string; userBId: string };
export type Friendship = FriendPair & {
  id: string;
  requestedById: string;
  status: 'pending' | 'accepted';
  createdAt: Date;
  updatedAt: Date;
};
export type NewFriendship = Pick<Friendship, 'id' | 'userAId' | 'userBId' | 'requestedById'>;
export type RequestDirection = 'incoming' | 'outgoing';

export interface FriendsRepository {
  createRequest(request: NewFriendship): Promise<Friendship | null>;
  findByPair(pair: FriendPair): Promise<Friendship | null>;
  listForUser(userId: string, status: Friendship['status'], direction?: RequestDirection): Promise<Friendship[]>;
  resolveRequest(id: string, recipientId: string, action: 'accept' | 'decline'): Promise<boolean>;
  removeFriend(pair: FriendPair): Promise<boolean>;
}

export class InMemoryFriendsRepository implements FriendsRepository {
  private readonly friendships = new Map<string, Friendship>();

  async createRequest(request: NewFriendship): Promise<Friendship | null> {
    if (this.findPair(request)) return null;
    const now = new Date();
    const friendship: Friendship = { ...request, status: 'pending', createdAt: now, updatedAt: now };
    this.friendships.set(friendship.id, friendship);
    return friendship;
  }

  async findByPair(pair: FriendPair): Promise<Friendship | null> {
    return this.findPair(pair) ?? null;
  }

  async listForUser(userId: string, status: Friendship['status'], direction: RequestDirection = 'incoming'): Promise<Friendship[]> {
    return [...this.friendships.values()].filter((friendship) =>
      friendship.status === status && includesUser(friendship, userId) &&
      (status !== 'pending' || (friendship.requestedById === userId) === (direction === 'outgoing'))
    ).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id));
  }

  async resolveRequest(id: string, recipientId: string, action: 'accept' | 'decline'): Promise<boolean> {
    const request = this.friendships.get(id);
    if (!request || request.status !== 'pending' ||
      request.requestedById === recipientId || !includesUser(request, recipientId)) return false;
    if (action === 'decline') return this.friendships.delete(id);
    this.friendships.set(id, { ...request, status: 'accepted', updatedAt: new Date() });
    return true;
  }

  async removeFriend(pair: FriendPair): Promise<boolean> {
    const friendship = this.findPair(pair);
    return friendship?.status === 'accepted' && this.friendships.delete(friendship.id);
  }

  private findPair(pair: FriendPair): Friendship | undefined {
    return [...this.friendships.values()].find((row) => row.userAId === pair.userAId && row.userBId === pair.userBId);
  }
}

function includesUser(pair: FriendPair, userId: string): boolean {
  return pair.userAId === userId || pair.userBId === userId;
}

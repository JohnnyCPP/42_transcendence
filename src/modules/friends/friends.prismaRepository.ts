import type { PrismaClient } from '@prisma/client';
import type { FriendPair, FriendsRepository, Friendship, NewFriendship, RequestDirection } from './friends.repository.js';

export class PrismaFriendsRepository implements FriendsRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createRequest(request: NewFriendship): Promise<Friendship | null> {
    try {
      return await this.prisma.friendship.create({ data: request });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') return null;
      throw error;
    }
  }

  findByPair(pair: FriendPair): Promise<Friendship | null> {
    return this.prisma.friendship.findUnique({ where: { userAId_userBId: pair } });
  }

  listForUser(userId: string, status: Friendship['status'], direction: RequestDirection = 'incoming'): Promise<Friendship[]> {
    const requestedById = direction === 'outgoing' ? userId : { not: userId };
    return this.prisma.friendship.findMany({
      where: {
        status,
        OR: [{ userAId: userId }, { userBId: userId }],
        requestedById: status === 'pending' ? requestedById : undefined
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }]
    });
  }

  async resolveRequest(id: string, recipientId: string, action: 'accept' | 'decline'): Promise<boolean> {
    const where = {
      id,
      status: 'pending' as const,
      requestedById: { not: recipientId },
      OR: [{ userAId: recipientId }, { userBId: recipientId }]
    };
    const result = action === 'accept'
      ? await this.prisma.friendship.updateMany({ where, data: { status: 'accepted' } })
      : await this.prisma.friendship.deleteMany({ where });
    return result.count === 1;
  }

  async removeFriend(pair: FriendPair): Promise<boolean> {
    const result = await this.prisma.friendship.deleteMany({ where: { ...pair, status: 'accepted' } });
    return result.count === 1;
  }
}

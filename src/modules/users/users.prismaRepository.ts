import type { Prisma, PrismaClient } from '@prisma/client';
import { createRandomToken } from '../../shared/crypto/createRandomToken.js';
import { conflict } from '../../shared/errors/httpErrors.js';
import type { CreateUserInput, PublicUser, User, UserFilters, UserChanges, UserProfileChanges } from './users.types.js';
import type { UsersRepository } from './users.repository.js';
import type { Page, PaginationInput } from '../../shared/pagination.js';
import { GLOBAL_ROLE } from '../authorization/roles.js';

const publicUserSelect = { id: true, username: true, displayName: true, avatarUrl: true } as const;

export class PrismaUsersRepository implements UsersRepository 
{
  constructor(private readonly prisma: PrismaClient) {}

  async setLastSeenAt(id: string, at: Date): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id, OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: at } }] },
      data: { lastSeenAt: at }
    });
  }

  async getLastSeenAt(id: string): Promise<Date | null> {
    return (await this.prisma.user.findUnique({ where: { id }, select: { lastSeenAt: true } }))?.lastSeenAt ?? null;
  }

  async create(input: CreateUserInput): Promise<User> 
  {
    try {
      const row = await this.prisma.user.create({
        data: {
          id: createRandomToken(16),
          username: input.username.trim().toLowerCase(),
          email: input.email?.trim().toLowerCase() ?? null,
          displayName: input.displayName ?? null
        }
      });
      return mapUser(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('User already exists');
      throw error;
    }
  }

  async findById(id: string): Promise<User | null> 
  {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? mapUser(row) : null;
  }

  async findByUsername(username: string): Promise<User | null> 
  {
    const row = await this.prisma.user.findUnique({ where: { username: username.trim().toLowerCase() } });
    return row ? mapUser(row) : null;
  }

  async findByEmail(email: string): Promise<User | null> 
  {
    const row = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    return row ? mapUser(row) : null;
  }

  async list(pagination: PaginationInput, filters: UserFilters): Promise<Page<User>>
  {
    const where = { role: filters.role, status: filters.status ?? { not: 'deleted' as const } };
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: pagination.limit,
        skip: pagination.offset
      }),
      this.prisma.user.count({ where })
    ]);
    return { items: rows.map(mapUser), total, ...pagination };
  }

  async updateManaged(id: string, changes: UserChanges): Promise<User | null>
  {
    try {
      return await this.prisma.$transaction(async (tx) => {
        // The advisory lock serializes concurrent admin demotions/deletions; Prisma has no model query for this lock.
        await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(741182)) acquired`;
        const current = await tx.user.findUnique({ where: { id } });
        if (!current || current.status === 'deleted') return null;
        if (current.role === GLOBAL_ROLE.ADMIN && current.status === 'active' &&
          (changes.role && changes.role !== GLOBAL_ROLE.ADMIN || changes.status && changes.status !== 'active')) {
          const count = await tx.user.count({ where: { role: GLOBAL_ROLE.ADMIN, status: 'active' } });
          if (count <= 1) throw conflict('Cannot remove the last active admin', 'LAST_ADMIN');
        }
        const updated = await tx.user.update({ where: { id }, data: {
          ...changes,
          email: changes.email === undefined ? undefined : changes.email?.trim().toLowerCase() ?? null
        } });
        return mapUser(updated);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('Email already exists');
      throw error;
    }
  }

  async searchActive(query: string, excludeId: string, pagination: PaginationInput): Promise<Page<PublicUser>>
  {
    // Prisma's contains uses ILIKE on PostgreSQL. Treat wildcard characters literally.
    const contains = query.replace(/[\\%_]/g, '\\$&');
    const where: Prisma.UserWhereInput = {
      status: 'active',
      id: { not: excludeId },
      OR: [{ username: { contains, mode: 'insensitive' } }, { displayName: { contains, mode: 'insensitive' } }]
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where, select: publicUserSelect, orderBy: { username: 'asc' },
        skip: pagination.offset, take: pagination.limit
      }),
      this.prisma.user.count({ where })
    ]);
    return { items, total, ...pagination };
  }

  findActiveSummaries(ids: string[]): Promise<PublicUser[]>
  {
    return this.prisma.user.findMany({
      where: { id: { in: ids }, status: 'active' },
      select: publicUserSelect
    });
  }

  async updateProfile(id: string, changes: UserProfileChanges): Promise<User | null>
  {
    try {
      const updated = await this.prisma.user.update({
        where: { id, status: 'active' },
        data: {
          ...changes,
          email: changes.email === undefined ? undefined : changes.email?.trim().toLowerCase() ?? null
        }
      });
      return mapUser(updated);
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('Email already exists');
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') return null;
      throw error;
    }
  }

  async replaceAvatar(id: string, previousUrl: string | null, avatarUrl: string | null): Promise<boolean>
  {
    const result = await this.prisma.user.updateMany({
      where: { id, status: 'active', avatarUrl: previousUrl },
      data: { avatarUrl }
    });
    return result.count === 1;
  }
}

export function mapUser(row: Awaited<ReturnType<PrismaClient['user']['findUnique']>> & object): User
{
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.displayName,
    bio: row.bio,
    avatarUrl: row.avatarUrl,
    role: row.role as User['role'],
    status: row.status as User['status'],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function isUniqueViolation(error: unknown): boolean 
{
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

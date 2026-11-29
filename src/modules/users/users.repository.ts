import { conflict } from '../../shared/errors/httpErrors.js';
import { createRandomToken } from '../../shared/crypto/createRandomToken.js';
import type { CreateUserInput, PublicUser, User, UserFilters, UserChanges, UserProfileChanges } from './users.types.js';
import { paginateArray, type Page, type PaginationInput } from '../../shared/pagination.js';
import { GLOBAL_ROLE } from '../authorization/roles.js';

export interface UsersRepository 
{
  create(input: CreateUserInput): Promise<User>;
  findById(id: string): Promise<User | null>;
  findByUsername(username: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  list(pagination: PaginationInput, filters: UserFilters): Promise<Page<User>>;
  searchActive(query: string, excludeId: string, pagination: PaginationInput): Promise<Page<PublicUser>>;
  findActiveSummaries(ids: string[]): Promise<PublicUser[]>;
  updateManaged(id: string, changes: UserChanges): Promise<User | null>;
  updateProfile(id: string, changes: UserProfileChanges): Promise<User | null>;
  replaceAvatar(id: string, previousUrl: string | null, avatarUrl: string | null): Promise<boolean>;
  setLastSeenAt(id: string, at: Date): Promise<void>;
  getLastSeenAt(id: string): Promise<Date | null>;
}

export class InMemoryUsersRepository implements UsersRepository 
{
  private readonly users = new Map<string, User>();
  private readonly lastSeen = new Map<string, Date>();

  async setLastSeenAt(id: string, at: Date): Promise<void> {
    const previous = this.lastSeen.get(id);
    if (!previous || previous < at) this.lastSeen.set(id, at);
  }
  async getLastSeenAt(id: string): Promise<Date | null> { return this.lastSeen.get(id) ?? null; }

  async create(input: CreateUserInput): Promise<User>
 {
    const normalizedUsername = input.username.trim().toLowerCase();
    for (const user of this.users.values()) 
    {
      if (user.username === normalizedUsername) throw conflict('Username already exists');
      if (input.email && user.email === input.email.toLowerCase()) throw conflict('Email already exists');
    }

    const now = new Date();
    const user: User = {
      id: createRandomToken(16),
      username: normalizedUsername,
      email: input.email?.toLowerCase() ?? null,
      displayName: input.displayName ?? null,
      bio: null,
      avatarUrl: null,
      role: GLOBAL_ROLE.USER,
      status: 'active',
      createdAt: now,
      updatedAt: now
    };
    this.users.set(user.id, user);
    return user;
  }

  async findById(id: string): Promise<User | null> 
  {
    return this.users.get(id) ?? null;
  }

  async findByUsername(username: string): Promise<User | null> 
  {
    const normalizedUsername = username.trim().toLowerCase();
    return [...this.users.values()].find((user) => user.username === normalizedUsername) ?? null;
  }

  async findByEmail(email: string): Promise<User | null> 
  {
    const normalizedEmail = email.trim().toLowerCase();
    return [...this.users.values()].find((user) => user.email === normalizedEmail) ?? null;
  }

  async list(pagination: PaginationInput, filters: UserFilters): Promise<Page<User>>
  {
    const users = [...this.users.values()]
      .filter((user) => (filters.role === undefined || user.role === filters.role) &&
        (filters.status === undefined ? user.status !== 'deleted' : user.status === filters.status))
      .sort((left, right) =>
        right.createdAt.getTime() - left.createdAt.getTime() || right.id.localeCompare(left.id)
      );
    return paginateArray(users, pagination);
  }

  async updateManaged(id: string, changes: UserChanges): Promise<User | null>
  {
    const user = this.users.get(id);
    if (!user || user.status === 'deleted') return null;
    if (user.role === GLOBAL_ROLE.ADMIN && (changes.role && changes.role !== GLOBAL_ROLE.ADMIN || changes.status && changes.status !== 'active')) {
      const activeAdmins = [...this.users.values()].filter((entry) => entry.role === GLOBAL_ROLE.ADMIN && entry.status === 'active');
      if (user.status === 'active' && activeAdmins.length <= 1)
        throw conflict('Cannot remove the last active admin', 'LAST_ADMIN');
    }
    return this.applyChanges(user, changes);
  }

  async searchActive(query: string, excludeId: string, pagination: PaginationInput): Promise<Page<PublicUser>>
  {
    const term = query.toLowerCase();
    const matches = [...this.users.values()]
      .filter((user) => user.status === 'active' && user.id !== excludeId &&
        (user.username.includes(term) || user.displayName?.toLowerCase().includes(term)))
      .sort((left, right) => left.username === right.username ? 0 : left.username < right.username ? -1 : 1)
      .map(toPublicUser);
    return paginateArray(matches, pagination);
  }

  async findActiveSummaries(ids: string[]): Promise<PublicUser[]>
  {
    return ids.flatMap((id) => {
      const user = this.users.get(id);
      return user?.status === 'active' ? [toPublicUser(user)] : [];
    });
  }

  async updateProfile(id: string, changes: UserProfileChanges): Promise<User | null>
  {
    const user = this.users.get(id);
    return user?.status === 'active' ? this.applyChanges(user, changes) : null;
  }

  async replaceAvatar(id: string, previousUrl: string | null, avatarUrl: string | null): Promise<boolean>
  {
    const user = this.users.get(id);
    if (user?.status !== 'active' || user.avatarUrl !== previousUrl) return false;
    Object.assign(user, { avatarUrl, updatedAt: new Date() });
    return true;
  }

  private applyChanges(user: User, changes: UserChanges & UserProfileChanges): User
  {
    const email = changes.email === undefined ? user.email : changes.email?.trim().toLowerCase() ?? null;
    if (email !== null && [...this.users.values()].some((entry) => entry.id !== user.id && entry.email === email))
      throw conflict('Email already exists');
    Object.assign(user, changes, { email, updatedAt: new Date() });
    return user;
  }
}

function toPublicUser({ id, username, displayName, avatarUrl }: User): PublicUser {
  return { id, username, displayName, avatarUrl };
}

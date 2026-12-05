import type { CreateUserInput, PublicUser, User, UserChanges, UserFilters, UserProfileChanges } from './users.types.js';
import { badRequest, conflict, forbidden, notFound } from '../../shared/errors/httpErrors.js';
import { GLOBAL_ROLES } from '../authorization/roles.js';
import type { UsersRepository } from './users.repository.js';
import { defaultPagination, type Page, type PaginationInput } from '../../shared/pagination.js';

/** Avisa en tiempo real de que cambió el perfil público (nombre o foto). */
export interface ProfileEventPublisher {
  profileChanged(user: PublicUser): void;
}

export const noopProfileEvents: ProfileEventPublisher = { profileChanged: () => {} };

function toPublicUser({ id, username, displayName, avatarUrl }: User): PublicUser {
  return { id, username, displayName, avatarUrl };
}

export class UsersService 
{
  constructor(private readonly usersRepository: UsersRepository,
    private readonly profileEvents: ProfileEventPublisher = noopProfileEvents) {}

  createUser(input: CreateUserInput): Promise<User> 
  {
    return this.usersRepository.create(input);
  }

  findById(id: string): Promise<User | null> 
  {
    return this.usersRepository.findById(id);
  }

  findByUsername(username: string): Promise<User | null> 
  {
    return this.usersRepository.findByUsername(username);
  }

  findByEmail(email: string): Promise<User | null> 
  {
    return this.usersRepository.findByEmail(email);
  }

  listUsers(pagination: PaginationInput = defaultPagination, filters: UserFilters = {}): Promise<Page<User>>
  {
    return this.usersRepository.list(pagination, filters);
  }

  searchUsers(query: string, callerId: string, pagination: PaginationInput): Promise<Page<PublicUser>> {
    return this.usersRepository.searchActive(query, callerId, pagination);
  }

  findActiveSummaries(ids: string[]): Promise<PublicUser[]> {
    return this.usersRepository.findActiveSummaries(ids);
  }

  async getPublicProfile(id: string) {
    const user = await this.usersRepository.findById(id);
    if (user?.status !== 'active') throw notFound('User not found', 'USER_NOT_FOUND');
    const { username, displayName, avatarUrl, bio, createdAt, role } = user;
    return { id: user.id, username, displayName, avatarUrl, bio, createdAt, role };
  }

  async getManagedUser(id: string): Promise<User> {
    const user = await this.usersRepository.findById(id);
    if (!user || user.status === 'deleted') throw notFound('User not found', 'USER_NOT_FOUND');
    return user;
  }

  async updateProfile(id: string, changes: UserProfileChanges): Promise<User> {
    const updated = await this.usersRepository.updateProfile(id, changes);
    if (!updated) throw notFound('User not found', 'USER_NOT_FOUND');
    this.profileEvents.profileChanged(toPublicUser(updated));
    return updated;
  }

  async replaceAvatar(userId: string, previousUrl: string | null, avatarUrl: string | null): Promise<void> {
    if (!(await this.usersRepository.replaceAvatar(userId, previousUrl, avatarUrl))) {
      throw conflict('Avatar changed. Reload the profile and try again.', 'AVATAR_CHANGED');
    }
    const user = await this.usersRepository.findById(userId);
    if (user) this.profileEvents.profileChanged(toPublicUser(user));
  }

  async updateManagedUser(actorId: string, id: string, changes: UserChanges): Promise<User> {
    if (changes.role !== undefined && !GLOBAL_ROLES.includes(changes.role))
      throw badRequest('Invalid global role', 'INVALID_ROLE');
    if (actorId === id && changes.role !== undefined)
      throw forbidden('Cannot change your own role', 'SELF_ROLE_CHANGE');
    if (actorId === id && changes.status !== undefined && changes.status !== 'active')
      throw forbidden('Cannot disable your own account', 'SELF_STATUS_CHANGE');
    await this.getManagedUser(id);
    const updated = await this.usersRepository.updateManaged(id, changes);
    if (!updated) throw notFound('User not found', 'USER_NOT_FOUND');
    return updated;
  }

  async deleteManagedUser(actorId: string, id: string): Promise<User> {
    if (actorId === id) throw forbidden('Cannot delete your own account', 'SELF_DELETE');
    return this.updateManagedUser(actorId, id, { status: 'deleted' });
  }
}

import { describe, it, expect, vi } from 'vitest';
import { UsersService } from './users.service.js';
import { InMemoryUsersRepository } from './users.repository.js';

describe('UsersService profile events', () => {
  it('a name change and a new photo are published with the public profile only', async () => {
    const repository = new InMemoryUsersRepository();
    const profileChanged = vi.fn();
    const service = new UsersService(repository, { profileChanged });
    const user = await repository.create({ username: 'alice' });

    await service.updateProfile(user.id, { displayName: 'Alice' });
    await service.replaceAvatar(user.id, null, '/api/v1/avatars/a.png');

    expect(profileChanged).toHaveBeenNthCalledWith(1, { id: user.id, username: 'alice', displayName: 'Alice', avatarUrl: null });
    expect(profileChanged).toHaveBeenNthCalledWith(2, { id: user.id, username: 'alice', displayName: 'Alice', avatarUrl: '/api/v1/avatars/a.png' });
  });

  it('a refused avatar change publishes nothing', async () => {
    const repository = new InMemoryUsersRepository();
    const profileChanged = vi.fn();
    const service = new UsersService(repository, { profileChanged });
    const user = await repository.create({ username: 'alice' });

    await expect(service.replaceAvatar(user.id, '/api/v1/avatars/old.png', '/api/v1/avatars/a.png')).rejects.toMatchObject({ code: 'AVATAR_CHANGED' });
    expect(profileChanged).not.toHaveBeenCalled();
  });
});

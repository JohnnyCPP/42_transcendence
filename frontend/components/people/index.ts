/**
 * Dominio people / friends (épica 13 FE).
 *
 * Rutas: `/people`, `/people/[userId]`.
 * Datos: `peopleApi` → API real (friends + search).
 */

export { PeoplePage } from './PeoplePage';
export { PublicProfilePage } from './PublicProfilePage';
export { ProfileFriendsList } from './ProfileFriendsList';
export { usePeopleDirectory } from './usePeopleDirectory';
export { useProfileFriends } from './useProfileFriends';
export { usePublicProfile } from './usePublicProfile';
export type {
  FriendshipStatus,
  FriendRequest,
  PeopleTab,
  PublicUser,
} from './people.types';

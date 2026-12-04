'use client';

import {
  FriendRequestsButton,
  HeaderProps,
  MobileMenuButton,
  NotificationButton,
  ProfileMenu,
  SearchBar,
} from './header/';

/**
 * Header reutilizable en la aplicación.
 *
 * Reúne búsqueda, solicitudes de amistad, notificaciones y perfil.
 * El mismo componente se usa tanto en el dashboard como en el tablero.
 */
export default function Header({
  searchQuery,
  onSearchChange,
  onToggleMobileSidebar,
}: HeaderProps) {
  return (
    <header className="h-16 w-full sticky top-0 z-40 bg-surface-bright border-b border-outline-variant flex justify-between items-center px-6 shrink-0 shadow-xs">
      <MobileMenuButton onClick={onToggleMobileSidebar} />

      <SearchBar value={searchQuery} onChange={onSearchChange} />

      <div className="flex items-center gap-4 ml-auto">
        <FriendRequestsButton />
        <NotificationButton />
        <ProfileMenu />
      </div>
    </header>
  );
}

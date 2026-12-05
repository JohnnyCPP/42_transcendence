import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/auth';
import { UserSocketProvider } from '@/lib/UserSocketProvider';
import { FriendPresenceProvider } from '@/components/people/FriendPresenceProvider';
import { OrgProvider } from '@/components/org';
import { BoardsProvider } from '@/components/boards';

/**
 * Metadata global del frontend.
 * Define el título y la descripción que hereda toda la aplicación.
 */
export const metadata: Metadata = {
  title: 'TaskFlow - Website Redesign Board',
  description: 'Enterprise Kanban Space - 42 Transcendence',
};

/**
 * Layout raíz del frontend.
 *
 * Providers (orden importa):
 * Auth → Org (workspace) → Boards (tableros del workspace activo).
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full">
      <head>
        {/* Preconecta con Google Fonts para reducir latencia. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* Tipografía principal de la interfaz. */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        {/* Iconos Material Symbols usados en sidebar, header y tarjetas. */}
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      {/* El body ocupa toda la altura y usa flex para el layout general. */}
      <body className="h-full bg-[#F4F5F7] text-on-surface font-sans antialiased overflow-hidden flex">
        <AuthProvider>
          <UserSocketProvider>
            <FriendPresenceProvider>
              <OrgProvider>
                <BoardsProvider>
                  {children}
                </BoardsProvider>
              </OrgProvider>
            </FriendPresenceProvider>
          </UserSocketProvider>
        </AuthProvider>
      </body>
    </html>
  );
}

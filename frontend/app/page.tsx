import { redirect } from 'next/navigation';

/**
 * Entrada de la app (`/`).
 *
 * Va a login: así la primera visita no dispara `GET /me` → 401 en consola
 * (el probe de sesión solo corre en rutas protegidas).
 */
export default function Home() {
  redirect('/login');
}

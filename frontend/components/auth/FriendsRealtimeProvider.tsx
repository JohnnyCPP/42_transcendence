'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { listIncomingRequests } from '@/components/people/peopleApi';

type Presence = Record<string, 'online' | 'offline'>;
type FriendsRealtime = { presence: Presence; pendingCount: number; revision: number };
const Context = createContext<FriendsRealtime>({ presence: {}, pendingCount: 0, revision: 0 });
export const FRIENDS_CHANGED = 'taskflow:friends-changed';
export const useFriendsRealtime = () => useContext(Context);

export function FriendsRealtimeProvider({ userId, children }: { userId: string | undefined; children: ReactNode }) {
  const [presence, setPresence] = useState<Presence>({});
  const [pendingCount, setPendingCount] = useState(0);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!userId) return;
    let stopped = false;
    let socket: WebSocket | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let snapshotPending = false;
    let resubscribe = false;
    let buffered: Presence = {};
    let requestSequence = 0;
    const refresh = () => {
      const request = ++requestSequence;
      void listIncomingRequests(userId).then((requests) => {
        if (!stopped && request === requestSequence) setPendingCount(requests.length);
      }).catch(() => { /* Retry on reconnect or focus. */ });
    };
    const sync = () => {
      refresh();
      setRevision((value) => value + 1);
      if (socket?.readyState === WebSocket.OPEN) {
        if (snapshotPending) {
          resubscribe = true;
          return;
        }
        snapshotPending = true;
        buffered = {};
        socket.send(JSON.stringify({ type: 'subscribe:friends' }));
      }
    };
    const connect = () => {
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`);
      socket = ws;
      ws.onopen = () => { attempt = 0; };
      ws.onmessage = (event) => {
        let message: { type: string; userId?: string; status?: 'online' | 'offline'; users?: Array<{ id: string; status: 'online' | 'offline' }> };
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.type === 'ready') sync();
        else if (message.type === 'friends:presence:state' && Array.isArray(message.users)) {
          const next: Presence = {};
          for (const user of message.users) next[user.id] = user.status;
          setPresence({ ...next, ...buffered });
          snapshotPending = false;
          buffered = {};
          if (resubscribe && socket?.readyState === WebSocket.OPEN) {
            resubscribe = false;
            snapshotPending = true;
            socket.send(JSON.stringify({ type: 'subscribe:friends' }));
          }
        } else if (message.type === 'friend:presence' && message.userId && (message.status === 'online' || message.status === 'offline')) {
          if (snapshotPending) buffered[message.userId] = message.status;
          setPresence((current) => ({ ...current, [message.userId!]: message.status! }));
        } else if (message.type === 'friends:request') {
          refresh();
          setRevision((value) => value + 1);
        } else if (message.type === 'friends:changed') {
          sync();
        }
      };
      ws.onclose = (event) => {
        if (stopped) return;
        setPresence({});
        snapshotPending = false;
        resubscribe = false;
        buffered = {};
        if (event.code === 4401) return;
        const delay = Math.min(30_000, 1000 * 2 ** attempt++);
        timer = setTimeout(connect, delay);
      };
    };
    const onChanged = () => sync();
    window.addEventListener(FRIENDS_CHANGED, onChanged);
    window.addEventListener('focus', onChanged);
    const initialRequest = ++requestSequence;
    void listIncomingRequests(userId).then((requests) => {
      if (!stopped && initialRequest === requestSequence) setPendingCount(requests.length);
    }).catch(() => {});
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener(FRIENDS_CHANGED, onChanged);
      window.removeEventListener('focus', onChanged);
      socket?.close();
    };
  }, [userId]);

  return <Context.Provider value={{ presence, pendingCount, revision }}>{children}</Context.Provider>;
}

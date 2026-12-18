import { useEffect, useRef, useState } from 'react';
import type { ServerToClientEvents } from '@shared/types';
import { getSocket, type AppSocket } from '@/lib/socket';
import { useAuth } from '@/store/auth';

/** The tab's socket, reconnected automatically when the signed-in user changes. */
export function useSocket(): AppSocket {
  const token = useAuth((s) => s.token);
  return getSocket(token);
}

/** Subscribe to a server event for the lifetime of the component. */
export function useSocketEvent<E extends keyof ServerToClientEvents>(event: E, handler: ServerToClientEvents[E]) {
  const socket = useSocket();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const fn = ((...args: Parameters<ServerToClientEvents[E]>) =>
      (ref.current as (...a: Parameters<ServerToClientEvents[E]>) => void)(...args)) as ServerToClientEvents[E];
    // socket.io's typed `on` overloads don't accept a generic event name cleanly.
    (socket.on as (e: E, f: ServerToClientEvents[E]) => void)(event, fn);
    return () => {
      (socket.off as (e: E, f: ServerToClientEvents[E]) => void)(event, fn);
    };
  }, [socket, event]);
}

/** Connection state for the "Live" indicator. */
export function useSocketStatus(): boolean {
  const socket = useSocket();
  const [connected, setConnected] = useState(socket.connected);
  useEffect(() => {
    const on = () => setConnected(true);
    const off = () => setConnected(false);
    socket.on('connect', on);
    socket.on('disconnect', off);
    setConnected(socket.connected);
    return () => {
      socket.off('connect', on);
      socket.off('disconnect', off);
    };
  }, [socket]);
  return connected;
}

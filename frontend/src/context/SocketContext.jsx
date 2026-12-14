import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext.jsx';
import { resolveApiBaseUrl } from '../components/api.js';

const SocketContext = createContext(null);

function getSocketBaseUrl() {
  return resolveApiBaseUrl().replace(/\/api\/?$/, '');
}

const ALL_EVENTS = [
  'order:created',
  'order:updated',
  'inventory:updated',
  'inventory:shortage',
  'procurement:updated',
  'purchase:created',
  'approval:requested',
  'approval:approved',
  'approval:rejected',
  'shipment:updated',
  'finance:anomaly',
  'finance:updated',
  'operations:updated',
  'agent:started',
  'agent:completed',
  'agent:failed',
  'dashboard:updated',
  'notification:created',
];

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const socketRef = useRef(null);
  const listenersRef = useRef(new Map());
  const [connected, setConnected] = useState(false);
  const [liveToast, setLiveToast] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('agentops_token');
    if (!user || !token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConnected(false);
      return;
    }

    const socketUrl = getSocketBaseUrl();
    let isVercelServerless = false;
    try {
      isVercelServerless = /vercel\.app$/i.test(new URL(socketUrl).hostname);
    } catch {
      isVercelServerless = false;
    }
    if (isVercelServerless) {
      setConnected(false);
      return;
    }

    const socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    for (const eventName of ALL_EVENTS) {
      socket.on(eventName, (payload) => {
        if (eventName !== 'dashboard:updated' && eventName !== 'agent:started') {
          setLiveToast({ event: eventName, payload, at: Date.now() });
        }
        const handlers = listenersRef.current.get(eventName);
        if (handlers) {
          for (const fn of handlers) {
            try {
              fn(payload, eventName);
            } catch {
              // ignore handler error
            }
          }
        }
      });
    }

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [user]);

  useEffect(() => {
    if (!liveToast) return;
    const timer = setTimeout(() => setLiveToast(null), 4000);
    return () => clearTimeout(timer);
  }, [liveToast]);

  const subscribe = useCallback((events, handler) => {
    for (const ev of events) {
      if (!listenersRef.current.has(ev)) {
        listenersRef.current.set(ev, new Set());
      }
      listenersRef.current.get(ev).add(handler);
    }
    return () => {
      for (const ev of events) {
        listenersRef.current.get(ev)?.delete(handler);
      }
    };
  }, []);

  return (
    <SocketContext.Provider value={{ connected, liveToast, subscribe }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}

/**
 * Subscribes a page/component refresh callback to Socket.IO events with 150ms debouncing
 * to prevent duplicate API calls during multi-agent burst emissions.
 */
export function useSyncRefresh(events, refreshFn) {
  const ctx = useSocket();
  const refreshRef = useRef(refreshFn);
  refreshRef.current = refreshFn;

  useEffect(() => {
    if (!ctx?.subscribe || !events?.length) return;
    let timer = null;
    const unsubscribe = ctx.subscribe(events, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        refreshRef.current?.();
      }, 150);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [ctx, JSON.stringify(events)]);
}

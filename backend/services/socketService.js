import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env, isOriginAllowed } from '../config/env.js';
import { User } from '../models/index.js';

let ioInstance = null;

/**
 * Initializes Socket.IO on an HTTP server with JWT authentication & role rooms.
 */
export function initSocketIO(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, isOriginAllowed(origin)),
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');

      if (!token) {
        return next(new Error('Authentication error: token required'));
      }

      const decoded = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(decoded.id).select('_id name email role isActive');
      if (!user || !user.isActive) {
        return next(new Error('Authentication error: user inactive or not found'));
      }

      socket.user = {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
      };
      next();
    } catch {
      next(new Error('Authentication error: invalid token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const { role, id } = socket.user;
    socket.join('authenticated');
    socket.join(`role:${role}`);
    socket.join(`user:${id}`);

    socket.emit('socket:connected', {
      userId: id,
      role,
      connectedAt: new Date().toISOString(),
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

/**
 * Emits a real-time sync event only after DB writes succeed.
 * Supports optional role-based targeting (`roles: ['ADMIN', 'DIRECTOR']`).
 */
export function emitSyncEvent(eventName, payload = {}, { roles = null } = {}) {
  if (!ioInstance) return;
  const envelope = {
    event: eventName,
    timestamp: new Date().toISOString(),
    ...payload,
  };

  if (Array.isArray(roles) && roles.length > 0) {
    let target = ioInstance;
    for (const role of roles) {
      target = target.to(`role:${role}`);
    }
    target.emit(eventName, envelope);
    return;
  }

  ioInstance.to('authenticated').emit(eventName, envelope);
}

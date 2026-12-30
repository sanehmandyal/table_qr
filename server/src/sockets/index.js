import { Server } from "socket.io";
import { verifySessionToken, SESSION_COOKIE_NAME } from "../middleware/auth.js";
import { DiningTable, HotelStaff, TableSession } from "../models/index.js";

let ioInstance = null;

function parseCookies(cookieHeader = "") {
  const out = {};
  for (const part of cookieHeader.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k) out[k] = decodeURIComponent(rest.join("="));
  }
  return out;
}

export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => {
        const allowed = process.env.CLIENT_URL || "http://localhost:5173";
        if (!origin || origin === allowed) return cb(null, true);
        if (
          process.env.NODE_ENV !== "production" &&
          /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)
        ) {
          return cb(null, true);
        }
        cb(new Error("Not allowed by CORS"));
      },
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const jwtToken = cookies[SESSION_COOKIE_NAME];

      if (jwtToken) {
        const decoded = verifySessionToken(jwtToken);
        if (!decoded?.userId) return next(new Error("Invalid auth token"));
        const staff = await HotelStaff.findOne({ _id: decoded.userId, isActive: true }).lean();
        if (!staff || !staff.hotelId) return next(new Error("Unauthorized staff socket"));

        socket.data.kind = "staff";
        socket.data.hotelId = String(staff.hotelId);
        socket.data.role = staff.role;
        return next();
      }

      // Customer table session socket
      const { qrToken, sessionToken } = socket.handshake.auth || {};
      if (qrToken && sessionToken) {
        const table = await DiningTable.findOne({ qrToken, isActive: true }).lean();
        if (!table) return next(new Error("Invalid QR"));
        const session = await TableSession.findOne({
          tableId: table._id,
          hotelId: table.hotelId,
          sessionToken,
          status: { $in: ["open", "bill_requested"] },
        }).lean();
        if (!session) return next(new Error("Session closed"));

        socket.data.kind = "customer";
        socket.data.hotelId = String(table.hotelId);
        socket.data.sessionId = String(session._id);
        return next();
      }

      return next(new Error("Authentication required"));
    } catch {
      return next(new Error("Socket authentication failed"));
    }
  });

  io.on("connection", (socket) => {
    if (socket.data.kind === "staff") {
      socket.join(`hotel:${socket.data.hotelId}`);
    } else if (socket.data.kind === "customer") {
      socket.join(`session:${socket.data.sessionId}`);
    }
  });

  ioInstance = io;
  return io;
}

export function emitToHotel(hotelId, event, payload) {
  if (ioInstance) {
    ioInstance.to(`hotel:${String(hotelId)}`).emit(event, payload);
  }
}

export function emitToSession(sessionId, event, payload) {
  if (ioInstance) {
    ioInstance.to(`session:${String(sessionId)}`).emit(event, payload);
  }
}

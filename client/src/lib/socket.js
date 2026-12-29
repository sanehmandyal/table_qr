import { io } from "socket.io-client";

export function createStaffSocket() {
  return io("/", {
    withCredentials: true,
    transports: ["websocket", "polling"],
  });
}

export function createCustomerSocket(qrToken, sessionToken) {
  return io("/", {
    withCredentials: true,
    auth: { qrToken, sessionToken },
    transports: ["websocket", "polling"],
  });
}

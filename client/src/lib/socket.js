import { io } from "socket.io-client";

export function createStaffSocket() {
  return io("/", {
    withCredentials: true,
    transports: ["polling", "websocket"],
  });
}

export function createCustomerSocket(qrToken, sessionToken) {
  return io("/", {
    withCredentials: true,
    auth: { qrToken, sessionToken },
    transports: ["polling", "websocket"],
  });
}

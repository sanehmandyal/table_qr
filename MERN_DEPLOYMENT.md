# TableTap MERN Stack — Setup & MongoDB Atlas Deployment Guide

## 1. Architecture
- **`/server`:** Node.js + Express + Mongoose (MongoDB Atlas) + GridFS (`menu_images`) + Socket.IO (hotel-isolated rooms `hotel:<hotelId>` & `session:<sessionId>`).
- **`/client`:** React 19 (Vite) + React Router + Tailwind CSS + React Three Fiber + Socket.IO Client (pure JavaScript, no TypeScript).

---

## 2. MongoDB Atlas Setup
1. Create a free M0 cluster at **mongodb.com/atlas**.
2. Create a Database User with read/write access and add your server IP (or `0.0.0.0/0` for cloud hosts) to **Network Access**.
3. Copy your connection string (`mongodb+srv://<username>:<password>@...`).
4. Enable **Automated Backups** in your Atlas cluster settings for production.

---

## 3. Environment Variables (`server/.env`)
Copy `server/.env.example` to `server/.env` and fill in:
```env
PORT=5000
NODE_ENV=production
CLIENT_URL=https://your-frontend-domain.com
MONGODB_URI=mongodb+srv://<username>:<password>@your-cluster.mongodb.net/tabletap?retryWrites=true&w=majority
JWT_SECRET=<64-char-hex-string>
APP_ENCRYPTION_KEY=<64-char-hex-string>
RAZORPAY_PLATFORM_KEY_ID=rzp_live_...
RAZORPAY_PLATFORM_KEY_SECRET=...
RAZORPAY_PLATFORM_WEBHOOK_SECRET=...
```
Generate the 64-character hex keys with:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 4. Run Locally
```bash
# Terminal 1 (API + Socket.IO on :5000)
cd server
npm install
npm run dev

# Terminal 2 (React Vite on :5173, proxies /api & /socket.io to :5000)
cd client
npm install
npm run dev
```

---

## 5. Migrate Existing Data
Export your existing records to `server/migration-data.json` and run:
```bash
cd server
npm run migrate
```
Default subscription plans (`Starter`, `Growth`, `Enterprise`) are seeded automatically on first database connect.

---

## 6. Production Deployment
- **Server (`/server`):** Deploy to Render, Railway, or a Node VPS with `npm start`. Set `CLIENT_URL` to your frontend domain so CORS & CSRF allow only your domain.
- **Client (`/client`):** Build with `npm run build` and deploy `/client/dist` to Vercel or Netlify, routing `/api/*` and `/socket.io/*` to your server URL.

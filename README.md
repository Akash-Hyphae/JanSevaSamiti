# JANSEVASAMITI — Official Headquarters of Chaos

> 7 Idiots. Unlimited Memories.

A private, invite-only MERN social network and digital memory archive built strictly with **JavaScript/JSX**, **React + Vite**, **Tailwind CSS**, **Framer Motion**, **Node.js + Express**, **MongoDB Atlas + Mongoose**, **Socket.IO**, **JWT + Refresh Token Rotation**, **bcryptjs**, and **Cloudinary**.

No fake users, mock data, or public sign-ups exist anywhere in this repository.

---

## Architecture

- **`/src`** — React 19 + Vite frontend (JavaScript/JSX, Tailwind CSS v4, Framer Motion, Axios, Socket.IO Client, React Hot Toast)
- **`/server`** — Standalone Express + Socket.IO + Mongoose + Cloudinary backend (deployable independently to Render / Railway / Fly.io)
  - `config/` — `env.js`, `db.js`, `cloudinary.js`
  - `models/` — 18 Mongoose schemas (`User`, `HomeMemory`, `GalleryFolder`, `Trip`, `Media`, `PrivateFolder`, `Message`, `Post`, `Comment`, `Reaction`, `Poll`, `Vote`, `Event`, `RSVP`, `Notification`, `WebsiteSettings`, `ActivityLog`, `RefreshSession`)
  - `middleware/` — JWT auth, RBAC guards, Vault password re-entry lock, Multer magic-byte upload validator, rate limiters, NoSQL injection sanitizer, CSRF origin check, private no-store headers
  - `services/` — Cloudinary public + authenticated private signed URLs, visibility-scoped notifications, sanitized audit logging
  - `controllers/` & `routes/` — Complete REST API under `/api/*`
  - `sockets/` — Authenticated Socket.IO presence, typing, read receipts, live chat, polls, RSVPs, posts, notifications
  - `scripts/initSuperAdmin.js` — Secure Super Admin bootstrap script
  - `tests/` — Automated Node.js test suite (`npm test`)

---

## Environment Setup

### 1. MongoDB Atlas
1. Create a free MongoDB Atlas cluster.
2. Create a database user and allow your server IP (`0.0.0.0/0` for Render/Cloud Run or specific IPs).
3. Copy the connection string into `MONGODB_URI`.

### 2. Cloudinary
1. Create a Cloudinary account.
2. Copy `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
3. Private Vault media is uploaded with `type: "authenticated"` and only served via short-lived signed URLs to verified `ADMIN` / `SUPER_ADMIN` sessions.

### 3. Secrets & Super Admin
Copy `.env.example` to `.env` (or `server/.env` for standalone backend) and fill in:

```env
MONGODB_URI=mongodb+srv://...
JWT_SECRET=<generate-64-char-random-hex>
JWT_REFRESH_SECRET=<generate-different-64-char-random-hex>
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
CLIENT_URL=http://localhost:5173
SUPER_ADMIN_EMAIL=akash99akkiii@gmail.com
SUPER_ADMIN_PASSWORD=<strong-initial-password-min-10-chars>
```

Generate secrets safely with:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## Local Development

```bash
# Install dependencies
npm install

# Initialize the primary Super Admin account (one-time, idempotent)
npm run init-admin

# Start full-stack Express + Socket.IO + Vite dev server on port 3000
npm run dev

# Run automated security & logic tests
npm test
```

> On first login, the Super Admin is automatically forced to change `SUPER_ADMIN_PASSWORD` before accessing the rest of the app.

---

## Production Deployment

- **Backend (Render / Railway / Node host supporting WebSockets)**
  - Root/start command: `node server/server.js` (or deploy `/server` directly with `npm start`)
  - Configure all environment variables above and run `npm run init-admin` once.
- **Frontend (Netlify / Vercel)**
  - **Base directory:** leave empty (repository root — `client/` only holds `.env.example`)
  - **Build command:** `npm install --include=dev && npm run build`
  - **Publish directory:** `dist`
  - Set `VITE_API_URL=https://your-backend-domain/api` and `VITE_SOCKET_URL=https://your-backend-domain`
  - Set `CLIENT_URL=https://your-frontend-domain` (no trailing slash) and `NODE_ENV=production` on the backend.

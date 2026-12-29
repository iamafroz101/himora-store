# HIMORA Store

React + Vite storefront backed by a real SQLite database and Node.js REST API (using Node's built-in `node:sqlite`, no external database dependencies).

## Quick start

Requires **Node.js 22.5+** (tested on Node 26).

```bash
npm install
npm run dev
```

`npm run dev` starts both:
- the database/API server on `http://localhost:3001`
- Vite on `http://localhost:5173` (proxies `/api` to the server)

### Admin access setup

Admin sign-in is disabled until private credentials are configured. Copy `.env.example` to `.env`, then set `HIMORA_ADMIN_USERNAME` and `HIMORA_ADMIN_PASSWORD`. Passwords must be at least 8 characters; for better security use a unique password of 16 or more characters (for example, generate one with `openssl rand -hex 24`). Keep `.env` private and never commit or share it. Restart the server after changing credentials. In production, set these as server environment variables instead of uploading a `.env` file.

Admin sessions use an HTTP-only cookie and expire after 8 hours. Failed sign-in attempts are temporarily rate-limited.

The SQLite database file is created automatically at `data/himora.db` and seeded with the 11 HIMORA products on first run. `data/` is gitignored so customer data is never committed.

### Production / single-server mode

```bash
npm run build
npm start
```

Serves the built frontend and API together on `http://localhost:3001` (override with `PORT` / `HOST`). Set `HIMORA_DB_PATH` to store the database on a persistent volume.

## Database schema (`server/db.js`)

| Table | Purpose |
| --- | --- |
| `products` | Catalogue, prices, colours, stock, SVG garment type |
| `users` | Registered accounts with `scrypt` salted password hashes |
| `sessions` | Opaque session tokens (30-day expiry, httpOnly cookie) |
| `cart_items` | Saved shopping bag per user |
| `wishlist_items` | Saved wishlist per user |
| `orders` | Customer, delivery, payment, total, status, timestamp |
| `order_items` | Line items for each order |
| `newsletter_subscribers` | Newsletter signups |

Guest bags/wishlists live in `localStorage`; on login/register they are merged into the database. Placing an order validates prices and stock server-side, decrements stock, and stores the order in a transaction.

## API endpoints

- `GET /api/health` — server/database status and row counts
- `GET /api/products` — catalogue
- `GET /api/auth/me`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
- `PUT /api/cart`, `PUT /api/wishlist` (authenticated)
- `GET /api/orders`, `POST /api/orders`
- `POST /api/newsletter`

## Database utilities

```bash
npm run db:seed           # initialize + show row counts
node server/seed.js --reset  # WARNING: deletes all data and reseeds products
```

## Deployment note

SQLite requires a persistent filesystem and a long-running Node process. For serverless hosting (e.g. Vercel), point the data layer at a managed database such as Postgres, Turso, or Supabase instead.

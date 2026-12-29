import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { CATEGORIES, PRODUCTS, SIZES } from './seed-data.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DB_PATH = process.env.HIMORA_DB_PATH || path.join(root, 'data', 'himora.db');
export const SESSION_DAYS = 30;

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price INTEGER NOT NULL CHECK (price > 0),
      old_price INTEGER NOT NULL,
      colors TEXT NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
      tag TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL,
      description TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#242323',
      accent TEXT NOT NULL DEFAULT '#c5a36a',
      images TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      size TEXT NOT NULL,
      color TEXT NOT NULL,
      qty INTEGER NOT NULL CHECK (qty > 0),
      UNIQUE (user_id, product_id, size, color)
    );

    CREATE TABLE IF NOT EXISTS wishlist_items (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      delivery_method TEXT NOT NULL DEFAULT 'standard',
      delivery_fee INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'received',
      payment_status TEXT NOT NULL DEFAULT 'cod',
      payment_uuid TEXT,
      payment_ref TEXT,
      payment_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      price INTEGER NOT NULL,
      qty INTEGER NOT NULL,
      size TEXT NOT NULL,
      color TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      email TEXT PRIMARY KEY COLLATE NOCASE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Migrate databases created before the storefront colour/image columns existed.
  const columns = new Set(db.prepare('PRAGMA table_info(products)').all().map(c => c.name));
  for (const [column, definition] of Object.entries({
    color: "TEXT NOT NULL DEFAULT '#242323'",
    accent: "TEXT NOT NULL DEFAULT '#c5a36a'",
    images: "TEXT NOT NULL DEFAULT '[]'"
  })) {
    if (!columns.has(column)) {
      db.exec(`ALTER TABLE products ADD COLUMN ${column} ${definition}`);
    }
  }

  const orderColumns = new Set(db.prepare('PRAGMA table_info(orders)').all().map(c => c.name));
  for (const [column, definition] of Object.entries({
    delivery_method: "TEXT NOT NULL DEFAULT 'standard'",
    delivery_fee: 'INTEGER NOT NULL DEFAULT 0',
    payment_status: "TEXT NOT NULL DEFAULT 'cod'",
    payment_uuid: 'TEXT',
    payment_ref: 'TEXT',
    payment_note: 'TEXT'
  })) {
    if (!orderColumns.has(column)) {
      db.exec(`ALTER TABLE orders ADD COLUMN ${column} ${definition}`);
    }
  }

  const count = db.prepare('SELECT COUNT(*) AS count FROM products').get().count;
  if (count === 0) {
    const insert = db.prepare(`
      INSERT INTO products (id, name, category, price, old_price, colors, stock, tag, type, description, color, accent, images)
      VALUES (@id, @name, @category, @price, @oldPrice, @colors, @stock, @tag, @type, @description, @color, @accent, @images)
    `);
    db.exec('BEGIN');
    try {
      for (const product of PRODUCTS) {
        insert.run({
          ...product,
          colors: JSON.stringify(product.colors),
          images: JSON.stringify(product.images || [])
        });
      }
      db.exec('COMMIT');
      console.log(`Seeded ${PRODUCTS.length} HIMORA products.`);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

function parseJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function listProducts() {
  return db.prepare('SELECT * FROM products ORDER BY id').all().map(mapProduct);
}

export function getProduct(id) {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  return row ? mapProduct(row) : null;
}

function parseStock(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0 || num > 1000000) {
    throw apiError(400, 'Stock must be a non-negative whole number.');
  }
  return num;
}

export function createProduct(data) {
  const name = String(data.name || '').trim();
  const category = String(data.category || 'HOODIES').trim();
  const price = Number(data.price);
  if (!name) throw apiError(400, 'Product name is required.');
  if (!Number.isFinite(price) || price <= 0) throw apiError(400, 'Product price must be greater than zero.');
  const stock = parseStock(data.stock, 0);

  const rawColors = Array.isArray(data.colors) ? data.colors.map(c => String(c).trim()).filter(Boolean).slice(0, 12) : [];
  const colors = rawColors.length ? rawColors : ['Washed Black'];
  const color = /^#[0-9a-fA-F]{6}$/.test(data.color || '') ? data.color : '#242323';
  const accent = /^#[0-9a-fA-F]{6}$/.test(data.accent || '') ? data.accent : '#c5a36a';
  const images = Array.isArray(data.images) ? data.images.filter(i => typeof i === 'string') : [];

  const result = db.prepare(`
    INSERT INTO products (name, category, price, old_price, colors, stock, tag, type, description, color, accent, images)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    name,
    category,
    Math.round(price),
    Math.round(Number(data.oldPrice) || price),
    JSON.stringify(colors),
    stock,
    String(data.tag || 'NEW ARRIVAL'),
    String(data.type || 'custom'),
    String(data.description || ''),
    color,
    accent,
    JSON.stringify(images)
  );

  return getProduct(Number(result.lastInsertRowid));
}

export function updateProduct(id, data) {
  const existing = getProduct(id);
  if (!existing) throw apiError(404, 'Product not found.');
  const price = data.price !== undefined ? Number(data.price) : existing.price;
  if (!Number.isFinite(price) || price <= 0) throw apiError(400, 'Product price must be greater than zero.');
  const stock = data.stock !== undefined ? parseStock(data.stock, existing.stock) : existing.stock;
  const cleanColors = Array.isArray(data.colors)
    ? data.colors.map(c => String(c).trim()).filter(Boolean).slice(0, 12)
    : [];
  const colors = cleanColors.length ? cleanColors : existing.colors;

  db.prepare(`
    UPDATE products
    SET name = ?, category = ?, price = ?, old_price = ?, stock = ?, colors = ?, tag = ?, description = ?, color = ?, accent = ?, images = ?
    WHERE id = ?
  `).run(
    data.name !== undefined ? String(data.name).trim() || existing.name : existing.name,
    data.category !== undefined ? String(data.category).trim() || existing.category : existing.category,
    Math.round(price),
    Math.round(Number(data.oldPrice) || existing.oldPrice || price),
    stock,
    JSON.stringify(colors),
    data.tag !== undefined ? String(data.tag) : existing.tag,
    data.description !== undefined ? String(data.description) : existing.description,
    /^#[0-9a-fA-F]{6}$/.test(data.color || '') ? data.color : existing.color,
    /^#[0-9a-fA-F]{6}$/.test(data.accent || '') ? data.accent : existing.accent,
    Array.isArray(data.images) ? JSON.stringify(data.images.filter(i => typeof i === 'string')) : JSON.stringify(existing.images),
    id
  );

  return getProduct(id);
}

export function deleteProduct(id) {
  const result = db.prepare('DELETE FROM products WHERE id = ?').run(id);
  if (result.changes === 0) throw apiError(404, 'Product not found.');
  return { ok: true, id: Number(id) };
}

function mapProduct(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    price: row.price,
    oldPrice: row.old_price,
    colors: parseJson(row.colors, ['Washed Black']),
    stock: row.stock,
    tag: row.tag,
    type: row.type,
    description: row.description,
    color: row.color,
    accent: row.accent,
    images: parseJson(row.images, [])
  };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  const [scheme, salt, expected] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !salt || !expected) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expected, 'hex');
  return actual.length === expectedBuf.length && crypto.timingSafeEqual(actual, expectedBuf);
}

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
  return { token, expiresAt };
}

export function deleteSession(token) {
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getUserBySession(token) {
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.name, u.email, u.created_at, s.expires_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    deleteSession(token);
    return null;
  }
  return { id: row.id, name: row.name, email: row.email, createdAt: row.created_at };
}

function validateCartItem(item) {
  const product = db.prepare('SELECT id, name, category, price, old_price, stock, colors, tag, type, description FROM products WHERE id = ?').get(item?.productId);
  if (!product) throw apiError(400, `Product ${item?.productId} does not exist.`);
  if (!SIZES.includes(item.size)) throw apiError(400, `Invalid size "${item.size}".`);
  if (!product.colors || !JSON.parse(product.colors).includes(item.color)) {
    throw apiError(400, `Invalid colour "${item.color}" for ${product.name}.`);
  }
  const qty = Number(item.qty);
  if (!Number.isInteger(qty) || qty < 1 || qty > 20) throw apiError(400, 'Quantity must be between 1 and 20.');
  return { product, size: item.size, color: item.color, qty };
}

export function apiError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function getAccountState(userId) {
  const cartRows = db.prepare(`
    SELECT c.product_id, c.size, c.color, c.qty,
           p.name, p.price, p.type, p.colors, p.stock, p.tag, p.category, p.old_price, p.description
    FROM cart_items c JOIN products p ON p.id = c.product_id
    WHERE c.user_id = ? ORDER BY c.id
  `).all(userId);

  const cart = cartRows.map((row) => ({
    key: `${row.product_id}-${row.size}-${row.color}`,
    productId: row.product_id,
    name: row.name,
    price: row.price,
    oldPrice: row.old_price,
    category: row.category,
    colors: JSON.parse(row.colors),
    stock: row.stock,
    tag: row.tag,
    type: row.type,
    description: row.description,
    size: row.size,
    color: row.color,
    qty: row.qty
  }));

  const wishlist = db.prepare('SELECT product_id FROM wishlist_items WHERE user_id = ? ORDER BY created_at').all(userId)
    .map((row) => row.product_id);

  const orders = listOrders(userId);
  return { cart, wishlist, orders };
}

export function replaceCart(userId, items) {
  if (!Array.isArray(items)) throw apiError(400, 'cart must be an array.');
  const validated = items.map(validateCartItem);
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
    const insert = db.prepare(`
      INSERT INTO cart_items (user_id, product_id, size, color, qty) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (user_id, product_id, size, color) DO UPDATE SET qty = MIN(qty + excluded.qty, ?)
    `);
    for (const { product, size, color, qty } of validated) {
      if (product.stock > 0) {
        insert.run(userId, product.id, size, color, Math.min(qty, product.stock), product.stock);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return getAccountState(userId).cart;
}

export function replaceWishlist(userId, productIds) {
  if (!Array.isArray(productIds)) throw apiError(400, 'wishlist must be an array.');
  const ids = [...new Set(productIds.map((id) => Number(id)))];
  for (const id of ids) {
    if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(id)) {
      throw apiError(400, `Product ${id} does not exist.`);
    }
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM wishlist_items WHERE user_id = ?').run(userId);
    const insert = db.prepare('INSERT INTO wishlist_items (user_id, product_id) VALUES (?, ?)');
    for (const id of ids) insert.run(userId, id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return getAccountState(userId).wishlist;
}

export function mergeAccountState(userId, { cart = [], wishlist = [] } = {}) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const upsertCart = db.prepare(`
      INSERT INTO cart_items (user_id, product_id, size, color, qty) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (user_id, product_id, size, color) DO UPDATE SET qty = MIN(qty + excluded.qty, ?)
    `);
    for (const item of Array.isArray(cart) ? cart : []) {
      const { product, size, color, qty } = validateCartItem(item);
      if (product.stock > 0) {
        upsertCart.run(userId, product.id, size, color, Math.min(qty, product.stock), product.stock);
      }
    }
    const insertWish = db.prepare('INSERT OR IGNORE INTO wishlist_items (user_id, product_id) VALUES (?, ?)');
    for (const id of Array.isArray(wishlist) ? wishlist : []) {
      if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(Number(id))) {
        throw apiError(400, `Product ${id} does not exist.`);
      }
      insertWish.run(userId, Number(id));
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return getAccountState(userId);
}

export const ORDER_STATUSES = ['received', 'confirmed', 'shipped', 'delivered', 'cancelled'];

function mapOrderRows(rows) {
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id');
  return rows.map((row) => ({
    id: row.id,
    customer: {
      name: row.customer_name,
      phone: row.phone,
      email: row.email,
      city: row.city,
      address: row.address,
      payment: row.payment_method,
      deliveryMethod: row.delivery_method,
      deliveryFee: row.delivery_fee
    },
    items: items.all(row.id).map((item) => ({
      productId: item.product_id,
      name: item.name,
      price: item.price,
      qty: item.qty,
      size: item.size,
      color: item.color
    })),
    total: row.total,
    status: row.status,
    paymentStatus: row.payment_status || 'cod',
    paymentRef: row.payment_ref || null,
    paymentUuid: row.payment_uuid || null,
    paymentNote: row.payment_note || null,
    date: row.created_at
  }));
}

export function listOrders(userId) {
  return mapOrderRows(db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, rowid DESC').all(userId));
}

export function listAllOrders(limit = 300) {
  return mapOrderRows(db.prepare('SELECT * FROM orders ORDER BY created_at DESC, rowid DESC LIMIT ?').all(limit));
}

export function getOrderById(orderId) {
  return mapOrderRows(db.prepare('SELECT * FROM orders WHERE id = ?').all(orderId))[0] || null;
}

export function updateOrderStatus(orderId, status) {
  if (!ORDER_STATUSES.includes(status)) throw apiError(400, 'Invalid order status.');
  const row = db.prepare('SELECT id, status FROM orders WHERE id = ?').get(orderId);
  if (!row) throw apiError(404, 'Order not found.');

  db.exec('BEGIN IMMEDIATE');
  try {
    const wasCancelled = row.status === 'cancelled';
    const willBeCancelled = status === 'cancelled';

    if (wasCancelled !== willBeCancelled) {
      const needed = new Map();
      for (const line of db.prepare('SELECT product_id, qty FROM order_items WHERE order_id = ?').all(orderId)) {
        if (line.product_id == null) continue;
        needed.set(line.product_id, (needed.get(line.product_id) || 0) + line.qty);
      }

      if (willBeCancelled) {
        const restore = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
        for (const [productId, qty] of needed) restore.run(qty, productId);
      } else {
        const checkStock = db.prepare('SELECT stock, name FROM products WHERE id = ?');
        for (const [productId, qty] of needed) {
          const p = checkStock.get(productId);
          if (!p) throw apiError(409, 'A product from this order no longer exists in the catalogue.');
          if (p.stock < qty) {
            throw apiError(409, `Not enough stock to reactivate this order: only ${p.stock} left of "${p.name}".`);
          }
        }
        const take = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
        for (const [productId, qty] of needed) take.run(qty, productId);
      }
    }

    db.prepare(`
      UPDATE orders SET status = ?,
        payment_status = CASE WHEN ? = 'cancelled' AND payment_status = 'unpaid' THEN 'cancelled' ELSE payment_status END
      WHERE id = ?
    `).run(status, status, orderId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getOrderById(orderId);
}

export function createOrder({ user, customer, items }) {
  if (!Array.isArray(items) || items.length === 0) throw apiError(400, 'Your bag is empty.');
  const fields = ['name', 'phone', 'email', 'city', 'address', 'payment', 'deliveryMethod'];
  for (const field of fields) {
    if (typeof customer?.[field] !== 'string' || !customer[field].trim()) {
      throw apiError(400, `Missing required field: ${field}.`);
    }
  }
  if (!/^[0-9+ -]{7,15}$/.test(customer.phone.trim())) throw apiError(400, 'Invalid phone number.');
  if (customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email.trim())) {
    throw apiError(400, 'Invalid email address.');
  }
  if (!['Cash on Delivery', 'eSewa'].includes(customer.payment)) {
    throw apiError(400, 'Invalid payment method.');
  }
  if (!['standard', 'express'].includes(customer.deliveryMethod)) {
    throw apiError(400, 'Invalid delivery method.');
  }

  const isEsewa = customer.payment === 'eSewa';
  const order = {
    id: `HIM-${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`,
    customer: {
      name: customer.name.trim(),
      phone: customer.phone.trim(),
      email: customer.email ? customer.email.trim().toLowerCase() : null,
      city: customer.city.trim(),
      address: customer.address.trim(),
      payment: customer.payment,
      deliveryMethod: customer.deliveryMethod,
      deliveryFee: 0
    },
    items: [],
    total: 0,
    status: 'received',
    paymentStatus: isEsewa ? 'unpaid' : 'cod'
  };

  db.exec('BEGIN IMMEDIATE');
  try {
    // Merge duplicate product+size+color lines and validate against live stock inside the write transaction.
    const merged = new Map();
    for (const item of items) {
      const { product, size, color, qty } = validateCartItem(item);
      if (product.stock <= 0) {
        throw apiError(409, `"${product.name}" is sold out.`);
      }
      const key = `${product.id}-${size}-${color}`;
      const existing = merged.get(key);
      const nextQty = (existing?.qty || 0) + qty;
      if (nextQty > product.stock) {
        throw apiError(409, `Only ${product.stock} units of "${product.name}" left in stock.`);
      }
      merged.set(key, { product, size, color, qty: nextQty });
    }

    const lines = [...merged.values()];
    const subtotal = lines.reduce((sum, line) => sum + line.product.price * line.qty, 0);
    const deliveryFee = customer.deliveryMethod === 'express' ? 300 : (subtotal >= 5000 ? 0 : 150);
    const total = subtotal + deliveryFee;
    const stockByProduct = new Map();
    for (const line of lines) {
      stockByProduct.set(line.product.id, (stockByProduct.get(line.product.id) || 0) + line.qty);
    }

    order.customer.deliveryFee = deliveryFee;
    order.total = total;
    order.items = lines.map((line) => ({
      productId: line.product.id,
      name: line.product.name,
      price: line.product.price,
      qty: line.qty,
      size: line.size,
      color: line.color
    }));

    db.prepare(`
      INSERT INTO orders (id, user_id, customer_name, phone, email, city, address, payment_method, delivery_method, delivery_fee, total, payment_status)
      VALUES (@id, @userId, @name, @phone, @email, @city, @address, @payment, @deliveryMethod, @deliveryFee, @total, @paymentStatus)
    `).run({
      id: order.id,
      userId: user?.id || null,
      name: order.customer.name,
      phone: order.customer.phone,
      email: order.customer.email,
      city: order.customer.city,
      address: order.customer.address,
      payment: order.customer.payment,
      deliveryMethod: order.customer.deliveryMethod,
      deliveryFee: order.customer.deliveryFee,
      total,
      paymentStatus: order.paymentStatus
    });

    const insertItem = db.prepare(`
      INSERT INTO order_items (order_id, product_id, name, price, qty, size, color)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of order.items) {
      insertItem.run(order.id, item.productId, item.name, item.price, item.qty, item.size, item.color);
    }

    const decrement = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?');
    for (const [productId, qty] of stockByProduct) {
      const result = decrement.run(qty, productId, qty);
      if (result.changes === 0) {
        throw apiError(409, 'Stock changed before checkout completed. Please review your bag and try again.');
      }
    }

    if (user) db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getOrderById(order.id);
}

function stockLinesForOrder(orderId) {
  const needed = new Map();
  for (const line of db.prepare('SELECT product_id, qty FROM order_items WHERE order_id = ?').all(orderId)) {
    if (line.product_id == null) continue;
    needed.set(line.product_id, (needed.get(line.product_id) || 0) + line.qty);
  }
  return needed;
}

export function setOrderPaymentUuid(orderId, paymentUuid) {
  const result = db.prepare(`
    UPDATE orders SET payment_uuid = ?,
      payment_status = CASE WHEN payment_status = 'paid' THEN payment_status ELSE 'unpaid' END
    WHERE id = ?
  `).run(paymentUuid, orderId);
  if (result.changes === 0) throw apiError(404, 'Order not found.');
}

export function markOrderPaid(orderId, { refId = null, note = null } = {}) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT status, payment_status FROM orders WHERE id = ?').get(orderId);
    if (!row) throw apiError(404, 'Order not found.');

    if (row.payment_status !== 'paid') {
      let nextStatus = row.status;
      let nextNote = note;

      // If an order was cancelled while awaiting payment and money arrives later, try to re-deduct stock safely.
      if (row.status === 'cancelled') {
        const needed = stockLinesForOrder(orderId);
        let canDeduct = true;
        for (const [productId, qty] of needed) {
          const p = db.prepare('SELECT stock FROM products WHERE id = ?').get(productId);
          if (!p || p.stock < qty) { canDeduct = false; break; }
        }
        if (canDeduct) {
          for (const [productId, qty] of needed) {
            db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?').run(qty, productId, qty);
          }
          nextStatus = 'received';
          nextNote = `${note ? `${note} — ` : ''}Reactivated from cancelled and stock deducted`;
        } else {
          nextNote = 'PAID AFTER CANCELLATION — stock already sold elsewhere, contact customer for replacement/refund';
        }
      }

      db.prepare('UPDATE orders SET payment_status = ?, payment_ref = ?, payment_note = ?, status = ? WHERE id = ?')
        .run('paid', refId, nextNote, nextStatus, orderId);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return getOrderById(orderId);
}

export function markOrderPaymentFailed(orderId, note = 'eSewa payment not completed') {
  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT status, payment_status FROM orders WHERE id = ?').get(orderId);
    if (!row) throw apiError(404, 'Order not found.');

    // Never downgrade an order that is already paid.
    if (row.payment_status !== 'paid') {
      if (row.status !== 'cancelled') {
        const needed = stockLinesForOrder(orderId);
        const restore = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
        for (const [productId, qty] of needed) restore.run(qty, productId);
      }
      db.prepare(`
        UPDATE orders SET payment_status = 'failed', payment_note = ?, status = 'cancelled'
        WHERE id = ? AND payment_status != 'paid'
      `).run(note, orderId);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return getOrderById(orderId);
}

export function subscribe(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw apiError(400, 'Please enter a valid email address.');
  const result = db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)').run(clean);
  return result.changes > 0 ? 'subscribed' : 'already';
}

export { CATEGORIES, SIZES };

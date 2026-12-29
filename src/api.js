async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      credentials: 'same-origin',
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
  } catch {
    throw new Error('Cannot reach the HIMORA database server.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
  return data;
}

const body = (payload) => ({ method: 'POST', body: JSON.stringify(payload) });

export const api = {
  getProducts: () => request('/products'),
  getMe: () => request('/auth/me'),
  register: (payload) => request('/auth/register', body(payload)),
  login: (payload) => request('/auth/login', body(payload)),
  logout: () => request('/auth/logout', body({})),
  putCart: (items) => request('/cart', { method: 'PUT', body: JSON.stringify({ items }) }),
  putWishlist: (items) => request('/wishlist', { method: 'PUT', body: JSON.stringify({ items }) }),
  getOrders: () => request('/orders'),
  createOrder: (payload) => request('/orders', body(payload)),
  subscribe: (email) => request('/newsletter', body({ email })),
  adminLogin: (credentials) => request('/admin/login', body(credentials)),
  adminLogout: () => request('/admin/logout', body({})),
  getAdminSession: () => request('/admin/session'),
  createProduct: (product) => request('/products', body(product)),
  updateProduct: (id, updates) => request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(updates) }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),
  getAdminOrders: () => request('/admin/orders'),
  updateOrderStatus: (id, status) => request(`/admin/orders/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ status }) }),
};

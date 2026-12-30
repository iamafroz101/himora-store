import React, {
  useState,
  useEffect,
  Suspense
} from "react";

import { Canvas } from "@react-three/fiber";

import {
  OrbitControls,
  Environment,
  Float,
  ContactShadows,
  Text,
  Html
} from "@react-three/drei";

import "./App.css";

/* DATABASE API */

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : null;

  if (!data) {
    throw new Error(
      response.status >= 500 || response.status === 404
        ? "Admin server is waking up or unreachable. Please wait a few seconds and try again."
        : "Admin server returned an invalid response. Please try again shortly."
    );
  }

  if (!response.ok) throw new Error(data.error || "Database request failed.");
  return data;
}

/* INITIAL HIMORA COLLECTION */

const initialProducts = [
  {
    id: 1,
    name: "SHADOW PEAK HOODIE",
    category: "HOODIES",
    price: 3490,
    color: "#242323",
    accent: "#c5a36a",
    tag: "BESTSELLER",
    description: "Oversized heavyweight mountain streetwear."
  },
  {
    id: 2,
    name: "MONASTERY GRAPHIC TEE",
    category: "T-SHIRTS",
    price: 1890,
    color: "#ded7c9",
    accent: "#292521",
    tag: "NEW DROP",
    description: "Vintage-inspired oversized graphic tee."
  },
  {
    id: 3,
    name: "NIGHTFALL HOODIE",
    category: "HOODIES",
    price: 3990,
    color: "#343c38",
    accent: "#d0b17c",
    tag: "LIMITED",
    description: "Premium dark forest oversized hoodie."
  },
  {
    id: 4,
    name: "HIMALAYAN SOUL TEE",
    category: "T-SHIRTS",
    price: 2190,
    color: "#171717",
    accent: "#c7a16b",
    tag: "EXCLUSIVE",
    description: "A statement piece inspired by the mountains."
  }
];

/* 3D CLOTHING MODEL */

const SIZES = ["S", "M", "L", "XL", "XXL"];

const ORDER_STATUS_LABELS = {
  received: "New order",
  confirmed: "Confirmed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled"
};

function stockOf(product) {
  const n = Number(product?.stock);
  return Number.isFinite(n) ? Math.max(0, n) : 99;
}

function StockRow({ product, onSave, onQuickAdjust, onDelete, disabled }) {
  const [stock, setStock] = useState(String(stockOf(product)));
  const [price, setPrice] = useState(String(product.price));
  const [saving, setSaving] = useState(false);
  const currentStock = stockOf(product);
  const dirty = Number(stock) !== currentStock || Number(price) !== Number(product.price);

  async function handleSave(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    await onSave(product, stock, price);
    setSaving(false);
  }

  return (
    <div className={`stock-row ${currentStock === 0 ? "is-out" : currentStock <= 5 ? "is-low" : ""}`}>
      <div className="stock-product-info">
        {product.images?.[0] ? (
          <img src={product.images[0]} alt={product.name} />
        ) : (
          <div className="stock-swatch" style={{ background: product.color, borderColor: product.accent }} />
        )}
        <div>
          <strong>{product.name}</strong>
          <small>{product.category} · #{product.id}</small>
          <span className={`stock-pill ${currentStock === 0 ? "out" : currentStock <= 5 ? "low" : "ok"}`}>
            {currentStock === 0 ? "OUT OF STOCK" : currentStock <= 5 ? `LOW: ${currentStock} LEFT` : `${currentStock} IN STOCK`}
          </span>
        </div>
      </div>

      <form className="stock-controls" onSubmit={handleSave}>
        <label>
          Stock
          <div className="stock-qty-stepper">
            <button type="button" disabled={disabled || currentStock <= 0} onClick={() => onQuickAdjust(product, -1)} title="Remove 1 from stock">−</button>
            <input
              type="number"
              min="0"
              max="100000"
              step="1"
              value={stock}
              onChange={e => setStock(e.target.value)}
            />
            <button type="button" disabled={disabled} onClick={() => onQuickAdjust(product, 1)} title="Add 1 to stock">+</button>
          </div>
        </label>
        <label>
          Price NPR
          <input type="number" min="1" step="1" value={price} onChange={e => setPrice(e.target.value)} />
        </label>
        <div className="stock-actions">
          <button type="button" className="restock-btn" disabled={disabled} onClick={() => onQuickAdjust(product, 10)}>
            +10 RESTOCK
          </button>
          <button type="submit" className="save-stock-btn" disabled={disabled || saving || !dirty || stock === "" || Number(stock) < 0 || Number(price) <= 0}>
            {saving ? "SAVING…" : "SAVE"}
          </button>
          <button type="button" className="delete-stock-btn" disabled={disabled} onClick={() => onDelete(product.id)}>
            DELETE
          </button>
        </div>
      </form>
    </div>
  );
}

function HoodieModel({ color, accent }) {
  return (
    <Float
      speed={1.5}
      rotationIntensity={0.12}
      floatIntensity={0.22}
    >
      <group position={[0, -0.1, 0]}>

        {/* Hoodie body */}

        <mesh castShadow position={[0, 0, 0]}>
          <boxGeometry args={[1.4, 1.65, 0.55]} />
          <meshStandardMaterial
            color={color}
            roughness={0.85}
          />
        </mesh>

        {/* Left sleeve */}

        <mesh
          position={[-0.95, -0.1, 0]}
          rotation={[0, 0, -0.35]}
          castShadow
        >
          <capsuleGeometry args={[0.23, 1, 8, 16]} />
          <meshStandardMaterial color={color} />
        </mesh>

        {/* Right sleeve */}

        <mesh
          position={[0.95, -0.1, 0]}
          rotation={[0, 0, 0.35]}
          castShadow
        >
          <capsuleGeometry args={[0.23, 1, 8, 16]} />
          <meshStandardMaterial color={color} />
        </mesh>

        {/* Hood */}

        <mesh position={[0, 0.95, -0.05]}>
          <sphereGeometry
            args={[0.42, 32, 24]}
          />
          <meshStandardMaterial
            color={color}
            roughness={0.9}
          />
        </mesh>

        {/* Front pocket */}

        <mesh position={[0, -0.38, 0.29]}>
          <boxGeometry args={[0.78, 0.32, 0.025]} />
          <meshStandardMaterial color={accent} />
        </mesh>

        {/* Chest branding */}

        <Text
          position={[0, 0.22, 0.29]}
          fontSize={0.16}
          color={accent}
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.1}
        >
          HIMORA
        </Text>

        <Text
          position={[0, 0.05, 0.29]}
          fontSize={0.045}
          color={accent}
          anchorX="center"
        >
          THE AURA OF HIMALAYAS
        </Text>

        {/* Left drawstring */}

        <mesh
          position={[-0.12, 0.7, 0.29]}
          rotation={[0, 0, -0.1]}
        >
          <cylinderGeometry args={[0.012, 0.012, 0.4]} />
          <meshStandardMaterial color={accent} />
        </mesh>

        {/* Right drawstring */}

        <mesh
          position={[0.12, 0.7, 0.29]}
          rotation={[0, 0, 0.1]}
        >
          <cylinderGeometry args={[0.012, 0.012, 0.4]} />
          <meshStandardMaterial color={accent} />
        </mesh>

      </group>
    </Float>
  );
}

/* 3D VIEWER */

function ClothingViewer({ product, large = false }) {
  const [photoFrame, setPhotoFrame] = useState(0);
  const images = product.images || [];

  useEffect(() => {
    setPhotoFrame(0);

    if (images.length < 2) return undefined;

    const timer = window.setInterval(() => {
      setPhotoFrame((current) => (current + 1) % images.length);
    }, 180);

    return () => window.clearInterval(timer);
  }, [product.id, images.length]);

  if (images.length > 0) {
    return (
      <div className={large ? "viewer large-viewer photo-viewer" : "viewer photo-viewer"}>
        <img
          src={images[photoFrame]}
          alt={`${product.name} view ${photoFrame + 1}`}
        />
        {images.length > 1 && (
          <span className="rotate-hint">
            PHOTO ROTATION · {photoFrame + 1}/{images.length}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={large ? "viewer large-viewer" : "viewer"}>
      <Canvas shadows camera={{ position: [0, 0, 4.2], fov: 38 }} dpr={[1, 2]}>
        <ambientLight intensity={1.5} />
        <directionalLight position={[3, 5, 5]} intensity={2.5} castShadow />
        <spotLight position={[-4, 2, 4]} intensity={1.5} />

        <Suspense fallback={<Html center>Loading 3D clothing...</Html>}>
          <HoodieModel color={product.color} accent={product.accent} />
          <Environment preset="city" />
          <ContactShadows position={[0, -1.4, 0]} opacity={0.4} scale={4} blur={2.5} />
        </Suspense>

        <OrbitControls
          enablePan={false}
          enableZoom
          minDistance={3}
          maxDistance={6}
          autoRotate
          autoRotateSpeed={1.2}
        />
      </Canvas>

      <span className="rotate-hint">DRAG TO ROTATE · 360° VIEW</span>
    </div>
  );
}

/* MAIN WEBSITE */
function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => reject(new Error("Could not read image."));
    reader.onload = () => {
      const image = new Image();

      image.onerror = () => reject(new Error("Could not load image."));
      image.onload = () => {
        const maxSize = 1400;
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);

        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Could not process image."));
          return;
        }

        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };

      image.src = reader.result;
    };

    reader.readAsDataURL(file);
  });
}

export default function App() {

  const [products, setProducts] = useState(() => {
    try {
      const saved = localStorage.getItem("himora-products");
      return saved ? JSON.parse(saved) : initialProducts;
    } catch {
      return initialProducts;
    }
  });

  const [dbConnected, setDbConnected] = useState(false);

  const [selected, setSelected] = useState(initialProducts[0]);

  const [cart, setCart] = useState(() => {
    try {
      const saved = sessionStorage.getItem("himora-cart");
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [delivery, setDelivery] = useState(() => {
    const defaults = {
      name: "",
      phone: "",
      email: "",
      city: "",
      address: "",
      landmark: "",
      instructions: "",
      method: "standard",
      payment: "Cash on Delivery"
    };
    try {
      const saved = sessionStorage.getItem("himora-delivery");
      return saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
    } catch {
      return defaults;
    }
  });

  const [placingOrder, setPlacingOrder] = useState(false);

  const [page, setPage] = useState("home");

  const [admin, setAdmin] = useState(false);

  const [adminConfigured, setAdminConfigured] = useState(null);

  const [adminServerUnavailable, setAdminServerUnavailable] = useState(false);

  const [adminServerOutdated, setAdminServerOutdated] = useState(false);

  const [username, setUsername] = useState("");

  const [password, setPassword] = useState("");

  const [adminError, setAdminError] = useState("");

  const [message, setMessage] = useState("");

  const [form, setForm] = useState({
    name: "",
    category: "T-Shirts",
    price: "",
    stock: "20",
    tag: "NEW ARRIVAL",
    colorsText: "Washed Black",
    color: "#242323",
    accent: "#c5a36a",
    description: ""
  });

  const [selectedSizes, setSelectedSizes] = useState({});

  const [adminTab, setAdminTab] = useState("stock");

  const [adminOrders, setAdminOrders] = useState([]);

  const [adminOrdersLoading, setAdminOrdersLoading] = useState(false);

  const [adminOrdersError, setAdminOrdersError] = useState("");

  const [stockFilter, setStockFilter] = useState("all");

  const [stockSearch, setStockSearch] = useState("");

  const [stockActionLoading, setStockActionLoading] = useState(false);

  const [orderSuccess, setOrderSuccess] = useState(null);

  const [orderError, setOrderError] = useState("");

  const [esewaMode, setEsewaMode] = useState("sandbox");

  const [verifyingOrderId, setVerifyingOrderId] = useState(null);

  const [photoFiles, setPhotoFiles] = useState([]);
  const [weather, setWeather] = useState({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    async function loadWeather() {
      try {
        const res = await fetch("https://api.open-meteo.com/v1/forecast?latitude=27.9881&longitude=86.9250&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=Asia%2FKathmandu");
        const data = await res.json();
        if (cancelled) return;
        const code = data?.current?.weather_code;
        const labels = {
          0: "Clear sky", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast",
          45: "Foggy", 48: "Rime fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
          61: "Light rain", 63: "Rain", 65: "Heavy rain", 71: "Light snow", 73: "Snow", 75: "Heavy snow",
          80: "Rain showers", 81: "Showers", 82: "Heavy showers", 95: "Thunderstorm"
        };
        setWeather({
          status: "ready",
          temp: Math.round(data?.current?.temperature_2m),
          wind: Math.round(data?.current?.wind_speed_10m),
          condition: labels[code] || "Mountain conditions",
          high: Math.round(data?.daily?.temperature_2m_max?.[0]),
          low: Math.round(data?.daily?.temperature_2m_min?.[0])
        });
      } catch {
        if (!cancelled) setWeather({ status: "error" });
      }
    }
    loadWeather();
    const id = window.setInterval(loadWeather, 10 * 60 * 1000);
    return () => { cancelled = true; window.clearInterval(id); };
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem("himora-cart", JSON.stringify(cart)); } catch {}
  }, [cart]);

  useEffect(() => {
    try { sessionStorage.setItem("himora-delivery", JSON.stringify(delivery)); } catch {}
  }, [delivery]);

  useEffect(() => {
    api("/health")
      .then(data => {
        if (data?.esewaMode) setEsewaMode(data.esewaMode);
      })
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const esewaResult = params.get("esewa");
    if (!esewaResult) return;

    const orderId = params.get("order") || "";
    const totalParam = params.get("total");
    window.history.replaceState({}, "", window.location.pathname);
    setPage("cart");
    refreshProducts();

    if (esewaResult === "success") {
      setCart([]);
      setDelivery(d => ({ ...d, name: "", phone: "", email: "", city: "", address: "", landmark: "", instructions: "", method: "standard", payment: "Cash on Delivery" }));
      setOrderError("");
      setOrderSuccess({ id: orderId, total: totalParam != null ? Number(totalParam) : null, payment: "eSewa" });
    } else if (esewaResult === "failed") {
      setOrderSuccess(null);
      setOrderError(`eSewa payment${orderId ? ` for order ${orderId}` : ""} was not completed. You have not been charged and your bag is still saved below — you can try again right away.`);
    } else {
      setOrderSuccess(null);
      setOrderError(`We could not confirm eSewa payment${orderId ? ` for order ${orderId}` : ""} yet. If money was deducted from your eSewa wallet, please message us with your order ID — please do not pay twice.`);
    }
  }, []);

  useEffect(() => {
    let active = true;

    api("/products")
      .then((data) => {
        if (!active || !Array.isArray(data.products) || !data.products.length) return;
        setProducts(data.products);
        setDbConnected(true);
      })
      .catch(() => {});

    let adminSessionChecked = false;
    const checkAdminSession = () => {
      api("/admin/session")
        .then((data) => {
          if (!active) return;
          adminSessionChecked = typeof data.configured === "boolean";
          setAdminConfigured(adminSessionChecked ? data.configured : null);
          setAdminServerUnavailable(false);
          setAdminServerOutdated(!adminSessionChecked);
          if (data.authenticated) setAdmin(true);
        })
        .catch(() => {
          if (!active) return;
          adminSessionChecked = false;
          setAdminConfigured(null);
          setAdminServerUnavailable(true);
          setAdminServerOutdated(false);
        });
    };

    checkAdminSession();
    const adminSessionTimer = window.setInterval(() => {
      if (!adminSessionChecked) checkAdminSession();
    }, 3000);

    return () => {
      active = false;
      window.clearInterval(adminSessionTimer);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem("himora-products", JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    if (!admin || page !== "admin") return;
    refreshAdminOrders();
    const timer = window.setInterval(() => {
      refreshAdminOrders(true);
      refreshProducts();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [admin, page]);

  function notify(text) {
    setMessage(text);
    setTimeout(() => setMessage(""), 2500);
  }

  async function refreshProducts() {
    try {
      const data = await api("/products");
      if (Array.isArray(data.products) && data.products.length) {
        setProducts(data.products);
        setDbConnected(true);
        return data.products;
      }
    } catch {}
    return null;
  }

  async function refreshAdminOrders(silent = false) {
    if (!silent) setAdminOrdersLoading(true);
    setAdminOrdersError("");
    try {
      const data = await api("/admin/orders");
      setAdminOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch (err) {
      if (!silent) setAdminOrdersError(err.message || "Could not load orders.");
    } finally {
      if (!silent) setAdminOrdersLoading(false);
    }
  }

  function cartQuantityFor(productId, excludeIndex = -1) {
    return cart.reduce((sum, item, idx) => (idx === excludeIndex || item.productId !== productId ? sum : sum + item.qty), 0);
  }

  function addToCart(product, size) {
    const available = stockOf(product);
    if (available <= 0) {
      notify(`${product.name} is currently sold out.`);
      return;
    }

    const chosenSize = size || selectedSizes[product.id] || "M";
    const chosenColor = product.colors?.[0] || "Washed Black";

    if (cartQuantityFor(product.id) >= available) {
      notify(`Only ${available} units of ${product.name} are in stock.`);
      return;
    }

    const key = `${product.id}-${chosenSize}-${chosenColor}`;
    const existing = cart.find(item => item.key === key);

    if (existing) {
      setCart(cart.map(item => (item.key === key ? { ...item, qty: item.qty + 1 } : item)));
    } else {
      setCart([
        ...cart,
        {
          key,
          productId: product.id,
          name: product.name,
          price: Number(product.price),
          size: chosenSize,
          color: chosenColor,
          image: product.images?.[0] || "",
          qty: 1
        }
      ]);
    }

    notify(`${product.name} (${chosenSize}) added to your bag!`);
  }

  function changeCartQty(index, delta) {
    const line = cart[index];
    if (!line) return;
    const liveProduct = products.find(p => p.id === line.productId);
    const available = liveProduct ? stockOf(liveProduct) : 99;
    const nextQty = line.qty + delta;

    if (nextQty < 1) {
      setCart(cart.filter((_, i) => i !== index));
      return;
    }
    if (nextQty > available) {
      notify(`Only ${available} units of ${line.name} are in stock.`);
      return;
    }
    if (delta > 0 && cartQuantityFor(line.productId) >= available) {
      notify(`Only ${available} units of ${line.name} are in stock.`);
      return;
    }
    setCart(cart.map((item, i) => (i === index ? { ...item, qty: nextQty } : item)));
  }

  function changeCartSize(index, nextSize) {
    const line = cart[index];
    if (!line || line.size === nextSize) return;
    const newKey = `${line.productId}-${nextSize}-${line.color}`;
    const mergeTarget = cart.findIndex((item, i) => i !== index && item.key === newKey);

    if (mergeTarget !== -1) {
      const nextCart = cart
        .map((item, i) => (i === mergeTarget ? { ...item, qty: item.qty + line.qty } : item))
        .filter((_, i) => i !== index);
      setCart(nextCart);
    } else {
      setCart(cart.map((item, i) => (i === index ? { ...item, size: nextSize, key: newKey } : item)));
    }
  }

  async function login(e) {
    e.preventDefault();
    setAdminError("");

    try {
      await api("/admin/login", {
        method: "POST",
        body: JSON.stringify({ username, password })
      });
      setAdmin(true);
      setUsername("");
      setPassword("");
      setAdminTab("stock");
      refreshProducts();
      refreshAdminOrders();
    } catch (err) {
      setAdminError(err.message || "Could not sign in.");
      notify(err.message || "Could not sign in.");
    }
  }

  function logoutAdmin() {
    setAdmin(false);
    setAdminOrders([]);
    api("/admin/logout", { method: "POST" }).catch(() => {});
  }

  async function addProduct(e) {
    e.preventDefault();

    if (!form.name || !form.price) return;

    try {
      const images = await Promise.all(photoFiles.map(fileToDataUrl));
      const cleanColors = String(form.colorsText || "")
        .split(",")
        .map(c => c.trim())
        .filter(Boolean);

      const payload = {
        name: form.name,
        category: form.category,
        price: Number(form.price),
        stock: Number(form.stock || 0),
        tag: form.tag || "NEW ARRIVAL",
        colors: cleanColors.length ? cleanColors : ["Washed Black"],
        color: form.color,
        accent: form.accent,
        description: form.description,
        images
      };

      let newProduct;

      if (dbConnected) {
        const data = await api("/products", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        newProduct = data.product;
      } else {
        newProduct = { ...payload, id: Date.now() };
      }

      setProducts((current) => [...current, newProduct]);
      setSelected(newProduct);
      setForm({
        name: "",
        category: "T-Shirts",
        price: "",
        stock: "20",
        tag: "NEW ARRIVAL",
        colorsText: "Washed Black",
        color: "#242323",
        accent: "#c5a36a",
        description: ""
      });
      setPhotoFiles([]);
      notify("New HIMORA product added!");
      setAdminTab("stock");
    } catch (err) {
      notify(err.message || "Could not save the product. Try fewer or smaller images.");
    }
  }

  async function deleteProduct(id) {
    try {
      if (dbConnected) {
        await api(`/products/${id}`, { method: "DELETE" });
      }

      const remaining = products.filter(p => p.id !== id);
      setProducts(remaining);

      if (selected.id === id && remaining.length) {
        setSelected(remaining[0]);
      }

      notify("Product removed!");
    } catch (err) {
      notify(err.message || "Could not remove the product.");
    }
  }

  function applyUpdatedProduct(updated) {
    if (!updated) return;
    setProducts(current => current.map(p => (p.id === updated.id ? updated : p)));
  }

  async function saveProductStock(product, stockValue, priceValue) {
    const nextStock = Number(stockValue);
    const nextPrice = Number(priceValue);
    if (!Number.isInteger(nextStock) || nextStock < 0) {
      notify("Stock must be a non-negative whole number.");
      return;
    }
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      notify("Price must be greater than zero.");
      return;
    }

    setStockActionLoading(true);
    try {
      if (dbConnected) {
        const data = await api(`/products/${product.id}`, {
          method: "PUT",
          body: JSON.stringify({ stock: nextStock, price: Math.round(nextPrice) })
        });
        applyUpdatedProduct(data.product);
      } else {
        applyUpdatedProduct({ ...product, stock: nextStock, price: Math.round(nextPrice) });
      }
      notify(`Updated "${product.name}" — ${nextStock} in stock.`);
    } catch (err) {
      notify(err.message || "Could not update stock.");
    } finally {
      setStockActionLoading(false);
    }
  }

  async function quickAdjustStock(product, delta) {
    const nextStock = Math.max(0, stockOf(product) + delta);
    await saveProductStock(product, nextStock, product.price);
  }

  async function changeOrderStatus(orderId, status) {
    try {
      const data = await api(`/admin/orders/${encodeURIComponent(orderId)}`, {
        method: "PUT",
        body: JSON.stringify({ status })
      });
      setAdminOrders(current => current.map(o => (o.id === orderId ? data.order : o)));
      await refreshProducts();
      notify(
        status === "cancelled"
          ? `Order ${orderId} cancelled — stock returned to inventory.`
          : `Order ${orderId} marked as ${ORDER_STATUS_LABELS[status] || status}.`
      );
    } catch (err) {
      notify(err.message || "Could not update order status.");
    }
  }

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);

  const total = cart.reduce(
    (sum, item) => sum + Number(item.price) * item.qty,
    0
  );

  const deliveryFee = delivery.method === "express" ? 220 : (total >= 5000 ? 0 : 120);

  const lowStockProducts = products.filter(p => stockOf(p) > 0 && stockOf(p) <= 5);
  const outOfStockProducts = products.filter(p => stockOf(p) <= 0);
  const totalStockUnits = products.reduce((sum, p) => sum + stockOf(p), 0);
  const newOrders = adminOrders.filter(o => o.status === "received");
  const activeOrders = adminOrders.filter(o => o.status !== "cancelled" && o.paymentStatus !== "unpaid" && o.paymentStatus !== "failed");
  const activeRevenue = activeOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);

  const filteredInventory = products.filter(p => {
    if (stockFilter === "low" && !(stockOf(p) > 0 && stockOf(p) <= 5)) return false;
    if (stockFilter === "out" && stockOf(p) > 0) return false;
    if (stockSearch.trim()) {
      const q = stockSearch.trim().toLowerCase();
      return p.name.toLowerCase().includes(q) || String(p.category).toLowerCase().includes(q);
    }
    return true;
  });

  async function placeOrder(event) {
    event.preventDefault();
    if (placingOrder || cart.length === 0) return;

    setPlacingOrder(true);
    setOrderSuccess(null);
    setOrderError("");
    const fullAddress = [
      delivery.address.trim(),
      delivery.landmark.trim() && `Landmark: ${delivery.landmark.trim()}`,
      delivery.instructions.trim() && `Delivery instructions: ${delivery.instructions.trim()}`
    ].filter(Boolean).join("\n");

    try {
      const data = await api("/orders", {
        method: "POST",
        body: JSON.stringify({
          customer: {
            name: delivery.name,
            phone: delivery.phone,
            email: delivery.email,
            city: delivery.city,
            address: fullAddress,
            payment: delivery.payment,
            deliveryMethod: delivery.method
          },
          items: cart.map((item) => ({
            productId: item.productId,
            qty: item.qty,
            size: item.size,
            color: item.color
          }))
        })
      });

      if (data.esewa && data.esewa.actionUrl && data.esewa.fields) {
        // Keep cart saved in sessionStorage until payment succeeds, then POST signed form to eSewa.
        const formEl = document.createElement("form");
        formEl.method = "POST";
        formEl.action = data.esewa.actionUrl;
        formEl.style.display = "none";
        for (const [key, value] of Object.entries(data.esewa.fields)) {
          const input = document.createElement("input");
          input.type = "hidden";
          input.name = key;
          input.value = String(value);
          formEl.appendChild(input);
        }
        document.body.appendChild(formEl);
        formEl.submit();
        window.setTimeout(() => setPlacingOrder(false), 15000);
        return;
      }

      setCart([]);
      setDelivery(d => ({ ...d, name: "", phone: "", email: "", city: "", address: "", landmark: "", instructions: "", method: "standard", payment: "Cash on Delivery" }));
      await refreshProducts();
      setOrderSuccess({ id: data.order.id, total: data.order.total, payment: "Cash on Delivery" });
      notify(`Order ${data.order.id} placed successfully!`);
    } catch (err) {
      await refreshProducts();
      setOrderError(err.message || "Could not place your order. Please try again.");
      notify(err.message || "Could not place your order. Please try again.");
    } finally {
      setPlacingOrder(false);
    }
  }

  async function verifyEsewaOrder(orderId) {
    if (verifyingOrderId) return;
    setVerifyingOrderId(orderId);
    try {
      const result = await api(`/admin/orders/${encodeURIComponent(orderId)}/verify-esewa`, { method: "POST" });
      notify(result.message || (result.paid ? "Order marked as paid." : "Payment not confirmed yet."));
      await Promise.all([refreshAdminOrders(true), refreshProducts()]);
    } catch (err) {
      notify(err.message || "Could not check eSewa payment right now.");
    } finally {
      setVerifyingOrderId(null);
    }
  }

  return (
    <div className="website">

      {/* ANNOUNCEMENT */}

      <div className="announcement">
        COMPLIMENTARY SHIPPING ON ORDERS OVER NPR 5,000
      </div>

      {/* HEADER */}

      <header className="header">

        <div
          className="logo"
          onClick={() => setPage("home")}
        >
          HIMORA<span>®</span>
          <small>THE AURA OF HIMALAYAS</small>
        </div>

        <nav>
          <button onClick={() => setPage("home")}>
            HOME
          </button>

          <a href="#collection">
            COLLECTION
          </a>

          <a href="#story">
            OUR STORY
          </a>
        </nav>

        <div className="header-buttons">

          <button onClick={() => setPage("admin")}>
            ADMIN
          </button>

          <button onClick={() => { setOrderSuccess(null); setOrderError(""); setPage("cart"); }}>
            BAG ({cartCount})
          </button>

        </div>

      </header>

      {/* HOME PAGE */}

      {page === "home" && (

        <>

          <section className="hero hero-immersive">
            <div className="hero-bg" aria-hidden="true">
              <img
                src="/images/hero-summit.jpg"
                alt="HIMORA mountaineer at the summit of Mount Everest with Nepal flag"
                className="hero-bg-image"
              />
              <div className="hero-bg-overlay" />
              <div className="hero-bg-brand">HIMORA</div>
              <div className="hero-nepal-flag" aria-hidden="true">
                <span className="flag-crimson" />
                <span className="flag-blue" />
              </div>
            </div>

            <div className="hero-layout">
              <div className="hero-visual-bg">
                <div className="hero-visual-glow" />
                <div className="circle circle-one" />
                <div className="circle circle-two" />
                <div className="hero-visual-model">
                  <ClothingViewer product={selected} large />
                </div>
                <div className="hero-visual-label">
                  <span className="hero-visual-tag">FEATURED PIECE · 360° PREVIEW</span>
                  <strong>{selected?.name || "HIMORA OBJECT 001"}</strong>
                  <small>Drag to rotate the piece</small>
                </div>
              </div>

              <div className="hero-content hero-content-right">

              <p className="eyebrow hero-eyebrow">
                <span className="eyebrow-flag">NEPAL</span>
                MADE FOR THE SUMMIT · THE AURA OF HIMALAYAS
              </p>

              <h1 className="hero-title">
                <span className="hero-title-top">THE AURA</span>
                <span className="hero-title-main">OF <em>HIMALAYAS.</em></span>
              </h1>

              <p className="hero-description">
                Premium streetwear born at the top of the world. Inspired by Everest,
                built for bold everyday confidence — made for those who rise higher.
              </p>

              <div className="hero-actions">
                <a href="#collection" className="hero-button primary-cta">
                  SHOP COLLECTION ↗
                </a>
                <a href="#story" className="hero-button secondary-cta">
                  OUR STORY
                </a>
              </div>

              <div className="hero-trust">
                <div className="trust-item">
                  <strong>Cash on Delivery</strong>
                  <span>Pay when it arrives</span>
                </div>
                <div className="trust-item">
                  <strong>eSewa Available</strong>
                  <span>Secure online payment</span>
                </div>
                <div className="trust-item">
                  <strong>Nepal Delivery</strong>
                  <span>Fast & reliable shipping</span>
                </div>
              </div>

              <div className="everest-weather" aria-live="polite">
                <div className="everest-weather-top">
                  <span className="everest-weather-label">EVEREST BASE CAMP · LIVE WEATHER</span>
                  <span className="everest-weather-source">Open-Meteo</span>
                </div>
                {weather.status === "ready" ? (
                  <div className="everest-weather-main">
                    <div className="everest-temp">
                      <strong>{weather.temp}°C</strong>
                      <span>{weather.condition}</span>
                    </div>
                    <div className="everest-weather-meta">
                      <span>H {weather.high}°</span>
                      <span>L {weather.low}°</span>
                      <span>Wind {weather.wind} km/h</span>
                    </div>
                  </div>
                ) : (
                  <div className="everest-weather-main">
                    <div className="everest-temp">
                      <strong>--°C</strong>
                      <span>{weather.status === "error" ? "Weather unavailable right now" : "Loading mountain weather..."}</span>
                    </div>
                  </div>
                )}
              </div>

            </div>
            </div>
          </section>

          {/* TRENDING 360 PREVIEWS */}

          <section className="trending-360" id="trending">
            <div className="section-heading section-heading-dark">
              <p className="eyebrow">TRENDING NOW · 360° PREVIEW</p>
              <h2>
                WEAR THE <em>SUMMIT.</em>
              </h2>
              <p>
                Explore our most wanted HIMORA pieces in 360°.
                <br />
                Drag to rotate, pick your size, and own the look.
              </p>
            </div>

            <div className="trending-grid">
              {[...products]
                .sort((a, b) => {
                  const score = (p) => {
                    const t = String(p.tag || "").toUpperCase();
                    let s = 0;
                    if (["BESTSELLER", "TRENDING", "NEW DROP", "LIMITED", "EXCLUSIVE"].includes(t)) s += 10;
                    if (t === "BESTSELLER") s += 4;
                    if (t === "NEW DROP" || t === "TRENDING") s += 3;
                    if (t === "LIMITED" || t === "EXCLUSIVE") s += 2;
                    if (stockOf(p) > 0) s += 1;
                    return s;
                  };
                  return score(b) - score(a);
                })
                .slice(0, 4)
                .map((product, index) => {
                  const stockCount = stockOf(product);
                  const soldOut = stockCount <= 0;
                  return (
                    <article className="trending-card" key={`trend-${product.id}`}>
                      <div className="trending-card-top">
                        <span className="trending-rank">0{index + 1}</span>
                        <span className="trending-tag">{product.tag || "TRENDING"}</span>
                      </div>
                      <div className="trending-viewer">
                        <ClothingViewer product={product} />
                        <div className="trending-rotate-hint">360° · DRAG TO ROTATE</div>
                      </div>
                      <div className="trending-meta">
                        <p className="trending-category">{product.category}</p>
                        <h3>{product.name}</h3>
                        <div className="trending-price-row">
                          <strong>NPR {Number(product.price).toLocaleString()}</strong>
                          <span className={soldOut ? "trend-stock out" : stockCount <= 5 ? "trend-stock low" : "trend-stock in"}>
                            {soldOut ? "Sold out" : stockCount <= 5 ? `Only ${stockCount} left` : "In stock"}
                          </span>
                        </div>
                        <button
                          className="trending-shop-btn"
                          onClick={() => {
                            setSelected(product);
                            const el = document.getElementById(`product-${product.id}`);
                            if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                          }}
                        >
                          VIEW THIS PIECE ↗
                        </button>
                      </div>
                    </article>
                  );
                })}
            </div>
          </section>

          {/* COLLECTION */}

          <section
            className="collection"
            id="collection"
          >

            <div className="section-heading">

              <p className="eyebrow">
                FULL COLLECTION
              </p>

              <h2>
                THE COLLECTION
                <span> 01</span>
              </h2>

              <p>
                Every piece built with presence.
                <br />
                Choose your fit and make it yours.
              </p>

            </div>

            <div className="products-grid">

              {products.map(product => {
                const stockCount = stockOf(product);
                const soldOut = stockCount <= 0;
                const chosenSize = selectedSizes[product.id] || "M";
                const inBagQty = cartQuantityFor(product.id);

                return (

                <article
                  id={`product-${product.id}`}
                  className={`product-card ${soldOut ? "sold-out" : ""}`}
                  key={product.id}
                >

                  <div
                    className="product-image"
                    onClick={() => {
                      setSelected(product);
                      window.scrollTo({
                        top: 0,
                        behavior: "smooth"
                      });
                    }}
                  >

                    {product.images?.length ? (
                      <img className="product-photo" src={product.images[0]} alt={product.name} />
                    ) : (
                      <div
                        className="clothing-preview"
                        style={{ background: product.color, color: product.accent }}
                      >
                        <span>H</span>
                        <small>HIMORA</small>
                      </div>
                    )}

                    <span className="product-tag">
                      {soldOut ? "SOLD OUT" : product.tag}
                    </span>

                    {soldOut ? (
                      <span className="soldout-overlay">SOLD OUT</span>
                    ) : (
                      <span className="view-label">
                        VIEW IN 3D ↗
                      </span>
                    )}

                  </div>

                  <div className="product-details">

                    <div>
                      <p>{product.category}</p>
                      <h3>{product.name}</h3>
                    </div>

                    <strong>
                      NPR {Number(product.price).toLocaleString()}
                    </strong>

                  </div>

                  <div className={`stock-indicator ${soldOut ? "out" : stockCount <= 5 ? "low" : "in"}`}>
                    {soldOut ? "Out of stock" : stockCount <= 5 ? `Hurry — only ${stockCount} left` : `In stock (${stockCount} available)`}
                  </div>

                  <p className="product-description">
                    {product.description}
                  </p>

                  <div className="size-picker" aria-label={`Choose size for ${product.name}`}>
                    {SIZES.map(size => (
                      <button
                        type="button"
                        key={size}
                        className={chosenSize === size ? "active" : ""}
                        onClick={() => setSelectedSizes(s => ({ ...s, [product.id]: size }))}
                        disabled={soldOut}
                      >
                        {size}
                      </button>
                    ))}
                  </div>

                  <button
                    className="add-button"
                    onClick={() => addToCart(product)}
                    disabled={soldOut || inBagQty >= stockCount}
                  >
                    {soldOut
                      ? "OUT OF STOCK"
                      : inBagQty >= stockCount
                        ? `MAX IN BAG (${inBagQty})`
                        : <>ADD TO BAG <span>＋</span></>}
                  </button>

                </article>

                );
              })}

            </div>

          </section>

          {/* BRAND STORY */}

          <section className="story" id="story">

            <p className="eyebrow">
              NOT JUST ANOTHER LABEL
            </p>

            <h2>
              FROM THE
              <br />
              <em>ROOF OF THE WORLD.</em>
            </h2>

            <p>
              HIMORA takes inspiration from the
              Himalayas, combining mountain culture,
              gothic aesthetics and modern streetwear.
              Every piece tells a story of identity,
              confidence and individuality.
            </p>

            <div className="story-logo">
              HIMORA®
            </div>

          </section>

        </>

      )}

      {/* ADMIN PAGE */}

      {page === "admin" && (

        <section className="admin-page">

          <p className="eyebrow">
            HIMORA CONTROL ROOM
          </p>

          <h1>
            ADMIN <em>STUDIO.</em>
          </h1>

          {!admin ? (

            <form
              className="admin-login"
              onSubmit={login}
            >

              <h2>ADMIN LOGIN</h2>

              <input
                type="text"
                autoComplete="username"
                placeholder="Admin username"
                value={username}
                onChange={e => { setUsername(e.target.value); setAdminError(""); }}
                required
              />

              <input
                type="password"
                autoComplete="current-password"
                placeholder="Admin password"
                value={password}
                onChange={e => { setPassword(e.target.value); setAdminError(""); }}
                required
              />

              <button type="submit" disabled={adminConfigured !== true}>
                ENTER DASHBOARD ↗
              </button>

              {adminError && (
                <p className="admin-error" role="alert">
                  {adminError}
                </p>
              )}

              <small>
                {adminConfigured === false
                  ? "Admin access is not configured. Set server credentials in .env."
                  : adminConfigured === null
                    ? adminServerOutdated
                      ? "Admin server needs an update. Stop it, then restart with npm run dev."
                      : adminServerUnavailable
                        ? "Can't reach the admin server. Start or restart the app with npm run dev."
                        : "Checking server configuration…"
                    : "Sign in with your configured administrator credentials."}
              </small>

            </form>

          ) : (

            <div className="admin-dashboard admin-studio">

              <div className="admin-stats">
                <div className="stat-card">
                  <small>TOTAL STOCK UNITS</small>
                  <strong>{totalStockUnits}</strong>
                  <span>Across {products.length} products</span>
                </div>
                <div className="stat-card">
                  <small>LOW / OUT OF STOCK</small>
                  <strong>{lowStockProducts.length + outOfStockProducts.length}</strong>
                  <span>{outOfStockProducts.length} sold out · {lowStockProducts.length} low (≤5)</span>
                </div>
                <div className="stat-card">
                  <small>NEW ORDERS</small>
                  <strong>{newOrders.length}</strong>
                  <span>{adminOrders.length} total orders received</span>
                </div>
                <div className="stat-card">
                  <small>ORDER VALUE (ACTIVE)</small>
                  <strong>NPR {activeRevenue.toLocaleString()}</strong>
                  <span>Excludes cancelled orders</span>
                </div>
              </div>

              <div className="admin-tabs">
                <button
                  type="button"
                  className={adminTab === "stock" ? "active" : ""}
                  onClick={() => setAdminTab("stock")}
                >
                  STOCK & INVENTORY
                </button>
                <button
                  type="button"
                  className={adminTab === "orders" ? "active" : ""}
                  onClick={() => setAdminTab("orders")}
                >
                  ORDERS {newOrders.length > 0 && <span className="tab-badge">{newOrders.length}</span>}
                </button>
                <button
                  type="button"
                  className={adminTab === "add" ? "active" : ""}
                  onClick={() => setAdminTab("add")}
                >
                  + ADD PRODUCT
                </button>
                <button
                  type="button"
                  className="refresh-admin"
                  onClick={() => {
                    refreshProducts();
                    refreshAdminOrders();
                    notify("Inventory and orders refreshed.");
                  }}
                >
                  ↻ REFRESH
                </button>
              </div>

              {adminTab === "stock" && (
                <div className="stock-panel">
                  <div className="stock-toolbar">
                    <input
                      type="search"
                      placeholder="Search product name or category…"
                      value={stockSearch}
                      onChange={e => setStockSearch(e.target.value)}
                    />
                    <div className="stock-filter-buttons">
                      <button type="button" className={stockFilter === "all" ? "active" : ""} onClick={() => setStockFilter("all")}>
                        ALL ({products.length})
                      </button>
                      <button type="button" className={stockFilter === "low" ? "active" : ""} onClick={() => setStockFilter("low")}>
                        LOW ({lowStockProducts.length})
                      </button>
                      <button type="button" className={stockFilter === "out" ? "active" : ""} onClick={() => setStockFilter("out")}>
                        SOLD OUT ({outOfStockProducts.length})
                      </button>
                    </div>
                  </div>

                  <p className="stock-help">
                    Stock decreases automatically when an order is placed and returns to inventory if you cancel the order. Customers can never buy more than the stock shown here.
                  </p>

                  <div className="stock-list">
                    {filteredInventory.length === 0 && (
                      <p className="empty-admin-state">No products match this filter.</p>
                    )}
                    {filteredInventory.map(product => (
                      <StockRow
                        key={`${product.id}-${stockOf(product)}-${product.price}`}
                        product={product}
                        disabled={stockActionLoading}
                        onSave={saveProductStock}
                        onQuickAdjust={quickAdjustStock}
                        onDelete={deleteProduct}
                      />
                    ))}
                  </div>
                </div>
              )}

              {adminTab === "orders" && (
                <div className="orders-panel">
                  <div className="orders-header">
                    <div>
                      <h2>CUSTOMER ORDERS</h2>
                      <p>Updates automatically every 15 seconds. Cash on Delivery and eSewa orders.</p>
                    </div>
                    <button type="button" onClick={() => refreshAdminOrders()} disabled={adminOrdersLoading}>
                      {adminOrdersLoading ? "LOADING…" : "↻ REFRESH ORDERS"}
                    </button>
                  </div>

                  {adminOrdersError && <p className="admin-error" role="alert">{adminOrdersError}</p>}

                  {adminOrders.length === 0 && !adminOrdersLoading ? (
                    <div className="empty-admin-state">
                      <strong>No orders yet.</strong>
                      <p>When a customer places an order on the website, it will appear here with their delivery details.</p>
                    </div>
                  ) : (
                    <div className="orders-list">
                      {adminOrders.map(order => (
                        <div className={`order-card status-${order.status}`} key={order.id}>
                          <div className="order-card-top">
                            <div>
                              <strong>{order.id}</strong>
                              <small>
                                {order.date ? new Date(order.date.replace(" ", "T") + "Z").toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : ""}
                              </small>
                            </div>
                            <span className={`order-status-badge status-${order.status}`}>
                              {ORDER_STATUS_LABELS[order.status] || order.status}
                            </span>
                          </div>

                          <div className="order-card-body">
                            <div className="order-customer">
                              <p><b>Customer:</b> {order.customer.name}</p>
                              <p>
                                <b>Phone:</b> <a href={`tel:${order.customer.phone}`}>{order.customer.phone}</a>
                              </p>
                              {order.customer.email && <p><b>Email:</b> {order.customer.email}</p>}
                              <p><b>City:</b> {order.customer.city}</p>
                              <p className="order-address"><b>Address:</b> {order.customer.address}</p>
                              <p><b>Delivery:</b> {order.customer.deliveryMethod === "express" ? "Express" : "Standard"} · <b>Payment:</b> {order.customer.payment}</p>
                              <div className="payment-badges">
                                {order.customer.payment === "eSewa" ? (
                                  <>
                                    <span className={`pay-badge ${order.paymentStatus === "paid" ? "pay-paid" : order.paymentStatus === "unpaid" ? "pay-unpaid" : "pay-failed"}`}>
                                      {order.paymentStatus === "paid"
                                        ? "✓ PAID VIA ESEWA"
                                        : order.paymentStatus === "unpaid"
                                          ? "ESEWA PAYMENT PENDING"
                                          : `ESEWA ${String(order.paymentStatus || "failed").toUpperCase()}`}
                                    </span>
                                    {order.paymentRef && <small className="pay-ref">Ref: {order.paymentRef}</small>}
                                  </>
                                ) : (
                                  <span className="pay-badge pay-cod">Cash on Delivery</span>
                                )}
                              </div>
                            </div>

                            <div className="order-items">
                              {order.items.map((item, idx) => (
                                <div className="order-line" key={idx}>
                                  <span>
                                    {item.qty} × {item.name}
                                    <small>Size {item.size} · {item.color}</small>
                                  </span>
                                  <strong>NPR {(Number(item.price) * item.qty).toLocaleString()}</strong>
                                </div>
                              ))}
                              <div className="order-total-line">
                                <span>Total (incl. NPR {order.customer.deliveryFee} delivery)</span>
                                <strong>NPR {Number(order.total).toLocaleString()}</strong>
                              </div>
                            </div>
                          </div>

                          <div className="order-card-bottom">
                            <label>
                              ORDER STATUS
                              <select
                                value={order.status}
                                onChange={e => changeOrderStatus(order.id, e.target.value)}
                              >
                                <option value="received">New order — not packed yet</option>
                                <option value="confirmed">Confirmed — preparing package</option>
                                <option value="shipped">Shipped — handed to courier</option>
                                <option value="delivered">Delivered — payment collected</option>
                                <option value="cancelled">Cancelled — return stock to inventory</option>
                              </select>
                            </label>
                            {order.status === "cancelled" && (
                              <small className="restock-note">✓ Items from this order were returned to stock.</small>
                            )}
                            {order.customer.payment === "eSewa" && (
                              <div className="esewa-admin-actions">
                                <button
                                  type="button"
                                  className="verify-esewa-btn"
                                  onClick={() => verifyEsewaOrder(order.id)}
                                  disabled={verifyingOrderId === order.id}
                                >
                                  {verifyingOrderId === order.id ? "CHECKING ESEWA…" : "↻ CHECK ESEWA PAYMENT"}
                                </button>
                                {order.paymentStatus === "unpaid" && (
                                  <small className="unpaid-warning">⚠ Payment not confirmed yet — do not ship before payment is confirmed.</small>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {adminTab === "add" && (
                <div className="add-product-panel">
                  <form
                    className="admin-form"
                    onSubmit={addProduct}
                  >

                    <h2>ADD NEW PRODUCT</h2>

                    <label>PRODUCT NAME</label>

                    <input
                      required
                      placeholder="Enter product name"
                      value={form.name}
                      onChange={e =>
                        setForm({
                          ...form,
                          name: e.target.value
                        })
                      }
                    />

                    <div className="form-two-col">
                      <div>
                        <label>CATEGORY</label>
                        <select
                          value={form.category}
                          onChange={e =>
                            setForm({
                              ...form,
                              category: e.target.value
                            })
                          }
                        >
                          <option value="T-Shirts">T-Shirts</option>
                          <option value="Shirts">Shirts</option>
                          <option value="Hoodies">Hoodies</option>
                          <option value="Pants">Pants</option>
                          <option value="Jackets">Jackets</option>
                        </select>
                      </div>
                      <div>
                        <label>PRODUCT TAG</label>
                        <select
                          value={form.tag}
                          onChange={e => setForm({ ...form, tag: e.target.value })}
                        >
                          <option value="NEW ARRIVAL">NEW ARRIVAL</option>
                          <option value="BESTSELLER">BESTSELLER</option>
                          <option value="NEW DROP">NEW DROP</option>
                          <option value="LIMITED">LIMITED</option>
                          <option value="POPULAR">POPULAR</option>
                          <option value="EXCLUSIVE">EXCLUSIVE</option>
                        </select>
                      </div>
                    </div>

                    <div className="form-two-col">
                      <div>
                        <label>PRICE NPR</label>
                        <input
                          required
                          type="number"
                          min="1"
                          placeholder="Price"
                          value={form.price}
                          onChange={e =>
                            setForm({
                              ...form,
                              price: e.target.value
                            })
                          }
                        />
                      </div>
                      <div>
                        <label>STOCK QUANTITY</label>
                        <input
                          required
                          type="number"
                          min="0"
                          step="1"
                          placeholder="How many pieces?"
                          value={form.stock}
                          onChange={e => setForm({ ...form, stock: e.target.value })}
                        />
                      </div>
                    </div>

                    <label>AVAILABLE COLOURS (SEPARATE WITH COMMAS)</label>
                    <input
                      placeholder="Washed Black, Vintage Bone"
                      value={form.colorsText}
                      onChange={e => setForm({ ...form, colorsText: e.target.value })}
                    />

                    <div className="form-two-col">
                      <div>
                        <label>FABRIC COLOR</label>
                        <input
                          type="color"
                          value={form.color}
                          onChange={e =>
                            setForm({
                              ...form,
                              color: e.target.value
                            })
                          }
                        />
                      </div>
                      <div>
                        <label>PRINT COLOR</label>
                        <input
                          type="color"
                          value={form.accent}
                          onChange={e =>
                            setForm({
                              ...form,
                              accent: e.target.value
                            })
                          }
                        />
                      </div>
                    </div>

                    <label>DESCRIPTION</label>

                    <textarea
                      placeholder="Product description"
                      value={form.description}
                      onChange={e =>
                        setForm({
                          ...form,
                          description: e.target.value
                        })
                      }
                    />

                    <label>PRODUCT PHOTOS — SELECT IN ROTATION ORDER</label>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) =>
                        setPhotoFiles(Array.from(e.target.files || []).slice(0, 8))
                      }
                    />
                    <small>Select up to 8 photos. Multiple angles create a rotating photo view.</small>

                    <button type="submit">
                      ADD PRODUCT TO STORE +
                    </button>

                  </form>
                </div>
              )}

              <button
                className="logout"
                onClick={logoutAdmin}
              >
                LOG OUT OF ADMIN
              </button>

            </div>

          )}

        </section>

      )}

      {/* CART PAGE */}

      {page === "cart" && (

        <section className="cart-page">

          <p className="eyebrow">
            YOUR SELECTION
          </p>

          <h1>
            YOUR <em>BAG.</em>
          </h1>

          {orderError && (
            <div className="checkout-error" role="alert">
              <p><strong>Payment notice:</strong> {orderError}</p>
              <button type="button" onClick={() => setOrderError("")}>DISMISS</button>
            </div>
          )}

          {orderSuccess && cart.length === 0 && (
            <div className="order-confirmation" role="status">
              <p className="eyebrow">{orderSuccess.payment === "eSewa" ? "PAYMENT SUCCESSFUL · ESEWA" : "ORDER CONFIRMED"}</p>
              <h2>
                {orderSuccess.payment === "eSewa"
                  ? <>Thank you! Payment for <em>{orderSuccess.id}</em> is complete.</>
                  : <>Thank you! Your order <em>{orderSuccess.id}</em> is received.</>}
              </h2>
              {orderSuccess.payment === "eSewa" ? (
                <p>
                  {orderSuccess.total != null && <>We received <strong>NPR {Number(orderSuccess.total).toLocaleString()}</strong> via eSewa. </>}
                  Your order is paid and confirmed — our team will contact you shortly to arrange delivery.
                </p>
              ) : (
                <p>
                  Please keep <strong>NPR {Number(orderSuccess.total).toLocaleString()}</strong> ready for Cash on Delivery.
                  Our team will contact you on your phone number to confirm delivery.
                </p>
              )}
            </div>
          )}

          {cart.length === 0 ? (

            <p>
              Your shopping bag is empty.
              <button onClick={() => setPage("home")}>
                EXPLORE COLLECTION ↗
              </button>
            </p>

          ) : (

            <>

              <div className="cart-list">
                {cart.map((item, index) => {
                  const liveProduct = products.find(p => p.id === item.productId);
                  const available = liveProduct ? stockOf(liveProduct) : 99;

                  return (
                    <div
                      className="cart-item"
                      key={item.key || `${item.productId}-${index}`}
                    >
                      <div className="cart-item-info">
                        {item.image ? (
                          <img src={item.image} alt={item.name} />
                        ) : (
                          <div className="cart-swatch" style={{ background: liveProduct?.color || "#242323" }} />
                        )}
                        <div>
                          <strong>{item.name}</strong>
                          <small>NPR {Number(item.price).toLocaleString()} each · {item.color}</small>
                          <small className="cart-stock-note">{available} available in stock</small>
                        </div>
                      </div>

                      <div className="cart-item-controls">
                        <label>
                          Size
                          <select value={item.size} onChange={e => changeCartSize(index, e.target.value)}>
                            {SIZES.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </label>

                        <div className="cart-qty">
                          <button type="button" onClick={() => changeCartQty(index, -1)} aria-label="Decrease quantity">−</button>
                          <span>{item.qty}</span>
                          <button
                            type="button"
                            onClick={() => changeCartQty(index, 1)}
                            disabled={item.qty >= available}
                            aria-label="Increase quantity"
                          >
                            +
                          </button>
                        </div>

                        <strong className="cart-line-total">
                          NPR {(Number(item.price) * item.qty).toLocaleString()}
                        </strong>

                        <button
                          type="button"
                          className="cart-remove"
                          onClick={() => setCart(cart.filter((_, i) => i !== index))}
                        >
                          REMOVE
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form className="checkout-layout" onSubmit={placeOrder}>
                <div className="delivery-form">
                  <p className="eyebrow">DELIVERY DETAILS</p>
                  <h2>Where should we send it?</h2>
                  <div className="delivery-fields">
                    <label>
                      Full name *
                      <input autoComplete="name" required value={delivery.name} onChange={(event) => setDelivery({ ...delivery, name: event.target.value })} />
                    </label>
                    <label>
                      Phone number *
                      <input autoComplete="tel" type="tel" inputMode="tel" pattern="[0-9+\- ]{7,15}" required value={delivery.phone} onChange={(event) => setDelivery({ ...delivery, phone: event.target.value })} />
                    </label>
                    <label className="field-full">
                      Email address *
                      <input autoComplete="email" type="email" required value={delivery.email} onChange={(event) => setDelivery({ ...delivery, email: event.target.value })} />
                    </label>
                    <label className="field-full">
                      City / municipality *
                      <input autoComplete="address-level2" required value={delivery.city} onChange={(event) => setDelivery({ ...delivery, city: event.target.value })} />
                    </label>
                    <label className="field-full">
                      Street, house number, ward *
                      <textarea autoComplete="street-address" required rows="3" value={delivery.address} onChange={(event) => setDelivery({ ...delivery, address: event.target.value })} />
                    </label>
                    <label className="field-full">
                      Nearby landmark
                      <input placeholder="For example, near the main gate" value={delivery.landmark} onChange={(event) => setDelivery({ ...delivery, landmark: event.target.value })} />
                    </label>
                    <label className="field-full">
                      Delivery instructions (optional)
                      <textarea rows="2" placeholder="Anything the courier should know?" value={delivery.instructions} onChange={(event) => setDelivery({ ...delivery, instructions: event.target.value })} />
                    </label>
                  </div>

                  <fieldset className="delivery-options">
                    <legend>Choose delivery *</legend>
                    <label className={delivery.method === "standard" ? "delivery-option selected" : "delivery-option"}>
                      <input type="radio" name="deliveryMethod" value="standard" checked={delivery.method === "standard"} onChange={() => setDelivery({ ...delivery, method: "standard" })} />
                      <span><strong>Standard delivery</strong><small>Usually arrives in 3–5 business days</small></span>
                      <b>{total >= 5000 ? "FREE" : "NPR 120"}</b>
                    </label>
                    <label className={delivery.method === "express" ? "delivery-option selected" : "delivery-option"}>
                      <input type="radio" name="deliveryMethod" value="express" checked={delivery.method === "express"} onChange={() => setDelivery({ ...delivery, method: "express" })} />
                      <span><strong>Express delivery</strong><small>Usually arrives in 1–2 business days</small></span>
                      <b>NPR 220</b>
                    </label>
                  </fieldset>
                </div>

                <aside className="order-summary">
                  <p className="eyebrow">ORDER SUMMARY</p>
                  <h2>Payment</h2>
                  <div className="payment-options">
                    <label className={delivery.payment === "Cash on Delivery" ? "payment-choice selected" : "payment-choice"}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="Cash on Delivery"
                        checked={delivery.payment === "Cash on Delivery"}
                        onChange={() => { setDelivery({ ...delivery, payment: "Cash on Delivery" }); setOrderError(""); }}
                      />
                      <span><strong>Cash on Delivery</strong><small>Pay your courier when your order arrives.</small></span>
                    </label>
                    <label className={delivery.payment === "eSewa" ? "payment-choice selected esewa-selected" : "payment-choice"}>
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="eSewa"
                        checked={delivery.payment === "eSewa"}
                        onChange={() => { setDelivery({ ...delivery, payment: "eSewa" }); setOrderError(""); }}
                      />
                      <span><strong>eSewa</strong><small>Pay online with your eSewa wallet — instant confirmation.</small></span>
                      <b className="esewa-tag">eSewa{esewaMode === "sandbox" ? " TEST" : ""}</b>
                    </label>
                  </div>

                  {delivery.payment === "eSewa" && esewaMode === "sandbox" && (
                    <div className="esewa-test-box">
                      <strong>eSewa Sandbox — Test Payment Details</strong>
                      <p>Use these test login details on eSewa's payment page:</p>
                      <ul>
                        <li><b>eSewa ID:</b> 9806800001 <small>(or 9806800002 – 9806800005)</small></li>
                        <li><b>Password:</b> Nepal@123</li>
                        <li><b>Token / OTP:</b> 123456</li>
                      </ul>
                      <small>No real money is charged. After payment you will be redirected back here automatically.</small>
                    </div>
                  )}

                  <div className="summary-line"><span>Subtotal</span><strong>NPR {total.toLocaleString()}</strong></div>
                  <div className="summary-line"><span>Delivery</span><strong>{deliveryFee === 0 ? "FREE" : `NPR ${deliveryFee.toLocaleString()}`}</strong></div>
                  <div className="summary-total"><span>Total</span><strong>NPR {(total + deliveryFee).toLocaleString()}</strong></div>
                  <button className={`place-order ${delivery.payment === "eSewa" ? "esewa-pay-btn" : ""}`} type="submit" disabled={placingOrder}>
                    {placingOrder
                      ? (delivery.payment === "eSewa" ? "CONNECTING TO ESEWA…" : "PLACING ORDER…")
                      : (delivery.payment === "eSewa" ? `PAY WITH ESEWA · NPR ${(total + deliveryFee).toLocaleString()}` : "PLACE ORDER")}
                  </button>
                  <p className="checkout-note">Your contact and address details are required so our courier can deliver your order.</p>
                </aside>
              </form>

            </>

          )}

        </section>

      )}

      {/* FOOTER */}

      <footer>

        <h2>HIMORA®</h2>

        <p>THE AURA OF HIMALAYAS</p>

        <p>© 2026 HIMORA. ALL RIGHTS RESERVED.</p>

        <button onClick={() => setPage("admin")}>
          ADMIN ACCESS
        </button>

      </footer>

      {message && (
        <div className="notification">
          {message}
        </div>
      )}

    </div>
  );
}

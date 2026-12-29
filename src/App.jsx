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

  const [cart, setCart] = useState([]);

  const [delivery, setDelivery] = useState({
    name: "",
    phone: "",
    email: "",
    city: "",
    address: "",
    landmark: "",
    instructions: "",
    method: "standard"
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
    category: "HOODIES",
    price: "",
    color: "#242323",
    accent: "#c5a36a",
    description: ""
  });

  const [photoFiles, setPhotoFiles] = useState([]);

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

  function notify(text) {
    setMessage(text);
    setTimeout(() => setMessage(""), 2500);
  }

  function addToCart(product) {
    setCart([...cart, product]);
    notify("Product added to your bag!");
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
    } catch (err) {
      setAdminError(err.message || "Could not sign in.");
      notify(err.message || "Could not sign in.");
    }
  }

  function logoutAdmin() {
    setAdmin(false);
    api("/admin/logout", { method: "POST" }).catch(() => {});
  }

  async function addProduct(e) {
    e.preventDefault();

    if (!form.name || !form.price) return;

    try {
      const images = await Promise.all(photoFiles.map(fileToDataUrl));

      const payload = {
        ...form,
        price: Number(form.price),
        tag: "NEW ARRIVAL",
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
        category: "HOODIES",
        price: "",
        color: "#242323",
        accent: "#c5a36a",
        description: ""
      });
      setPhotoFiles([]);
      notify("New HIMORA product added!");
    } catch (err) {
      notify(err.message || "Could not save the photos. Try fewer or smaller images.");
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

  const total = cart.reduce(
    (sum, item) => sum + Number(item.price),
    0
  );

  const deliveryFee = delivery.method === "express" ? 300 : (total >= 5000 ? 0 : 150);

  async function placeOrder(event) {
    event.preventDefault();
    if (placingOrder || cart.length === 0) return;

    setPlacingOrder(true);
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
            payment: "Cash on Delivery",
            deliveryMethod: delivery.method
          },
          items: cart.map((item) => ({
            productId: item.id,
            qty: 1,
            size: item.size || "M",
            color: item.colors?.[0] || "Washed Black"
          }))
        })
      });

      setCart([]);
      setDelivery({ name: "", phone: "", email: "", city: "", address: "", landmark: "", instructions: "", method: "standard" });
      notify(`Order ${data.order.id} placed successfully!`);
    } catch (err) {
      notify(err.message || "Could not place your order. Please try again.");
    } finally {
      setPlacingOrder(false);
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

          <button onClick={() => setPage("cart")}>
            BAG ({cart.length})
          </button>

        </div>

      </header>

      {/* HOME PAGE */}

      {page === "home" && (

        <>

          <section className="hero">

            <div className="hero-content">

              <p className="eyebrow">
                MADE FOR THE UNMAPPED
              </p>

              <h1>
                THE AURA
                <br />
                <em>OF HIMALAYAS.</em>
              </h1>

              <p className="hero-description">
                Born in the mountains.
                Designed for the streets.
                HIMORA represents a new generation
                of luxury streetwear.
              </p>

              <a href="#collection" className="hero-button">
                EXPLORE COLLECTION ↗
              </a>

              <div className="hero-number">
                01 — THE SHADOW COLLECTION
              </div>

            </div>

            <div className="hero-model">

              <div className="circle circle-one" />
              <div className="circle circle-two" />

              <ClothingViewer
                product={selected}
                large
              />

              <div className="model-label">
                HIMORA OBJECT 001
              </div>

            </div>

          </section>

          {/* COLLECTION */}

          <section
            className="collection"
            id="collection"
          >

            <div className="section-heading">

              <p className="eyebrow">
                THE FIRST CHAPTER
              </p>

              <h2>
                THE COLLECTION
                <span> 01</span>
              </h2>

              <p>
                Pieces with presence.
                <br />
                Made to move differently.
              </p>

            </div>

            <div className="products-grid">

              {products.map(product => (

                <article
                  className="product-card"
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
                      {product.tag}
                    </span>

                    <span className="view-label">
                      VIEW IN 3D ↗
                    </span>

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

                  <p className="product-description">
                    {product.description}
                  </p>

                  <button
                    className="add-button"
                    onClick={() => addToCart(product)}
                  >
                    ADD TO BAG <span>＋</span>
                  </button>

                </article>

              ))}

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

            <div className="admin-dashboard">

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
                  <option>HOODIES</option>
                  <option>T-SHIRTS</option>
                  <option>JACKETS</option>
                  <option>ACCESSORIES</option>
                </select>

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
                  ADD PRODUCT +
                </button>

              </form>

              <div className="inventory">

                <h2>
                  PRODUCT INVENTORY
                </h2>

                {products.map(product => (

                  <div
                    className="inventory-item"
                    key={product.id}
                  >

                    <div>
                      <strong>{product.name}</strong>
                      <small>
                        NPR {Number(product.price).toLocaleString()}
                      </small>
                    </div>

                    <button
                      onClick={() => deleteProduct(product.id)}
                    >
                      DELETE
                    </button>

                  </div>

                ))}

              </div>

              <button
                className="logout"
                onClick={logoutAdmin}
              >
                LOG OUT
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

          {cart.length === 0 ? (

            <p>
              Your shopping bag is empty.
              <button onClick={() => setPage("home")}>
                EXPLORE COLLECTION ↗
              </button>
            </p>

          ) : (

            <>

              {cart.map((item, index) => (

                <div
                  className="cart-item"
                  key={`${item.id}-${index}`}
                >

                  <strong>{item.name}</strong>

                  <span>
                    NPR {Number(item.price).toLocaleString()}
                  </span>

                  <button
                    onClick={() =>
                      setCart(cart.filter((_, i) => i !== index))
                    }
                  >
                    REMOVE
                  </button>

                </div>

              ))}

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
                      <input autoComplete="tel" type="tel" inputMode="tel" pattern="[0-9+ -]{7,15}" required value={delivery.phone} onChange={(event) => setDelivery({ ...delivery, phone: event.target.value })} />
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
                      <b>{total >= 5000 ? "FREE" : "NPR 150"}</b>
                    </label>
                    <label className={delivery.method === "express" ? "delivery-option selected" : "delivery-option"}>
                      <input type="radio" name="deliveryMethod" value="express" checked={delivery.method === "express"} onChange={() => setDelivery({ ...delivery, method: "express" })} />
                      <span><strong>Express delivery</strong><small>Usually arrives in 1–2 business days</small></span>
                      <b>NPR 300</b>
                    </label>
                  </fieldset>
                </div>

                <aside className="order-summary">
                  <p className="eyebrow">ORDER SUMMARY</p>
                  <h2>Payment</h2>
                  <label className="payment-choice">
                    <input type="radio" checked readOnly />
                    <span><strong>Cash on Delivery</strong><small>Pay your courier when your order arrives.</small></span>
                  </label>
                  <div className="summary-line"><span>Subtotal</span><strong>NPR {total.toLocaleString()}</strong></div>
                  <div className="summary-line"><span>Delivery</span><strong>{deliveryFee === 0 ? "FREE" : `NPR ${deliveryFee.toLocaleString()}`}</strong></div>
                  <div className="summary-total"><span>Total</span><strong>NPR {(total + deliveryFee).toLocaleString()}</strong></div>
                  <button className="place-order" type="submit" disabled={placingOrder}>
                    {placingOrder ? "PLACING ORDER…" : "PLACE ORDER"}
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


import React, { useMemo, useState } from "react";
import "./App.css";

const PRODUCTS = [
  {id:1,name:"Gothic Arch Oversized Tee",category:"T-Shirts",price:1990,oldPrice:2490,colors:["Washed Black","Vintage Bone"],stock:18,tag:"BESTSELLER",type:"tee",image:"/images/tee-gothic.jpg",description:"Heavyweight oversized cotton tee with an ornate gothic cathedral, floral and mountain back illustration."},
  {id:2,name:"Celestial Statue Tee",category:"T-Shirts",price:2190,oldPrice:2690,colors:["Charcoal","Vintage Bone"],stock:12,tag:"NEW DROP",type:"celestial",image:"/images/tee-celestial.jpg",description:"Vintage-inspired celestial artwork with a statement oversized back graphic."},
  {id:3,name:"Himalayan Relic Tee",category:"T-Shirts",price:1990,oldPrice:2490,colors:["Vintage Bone","Washed Black"],stock:20,tag:"LIMITED",type:"mountain",image:"/images/tee-mountain.jpg",description:"Inspired by Himalayan landscapes, vintage illustrations and modern streetwear."},
  {id:4,name:"Essential Oversized Shirt",category:"Shirts",price:2590,oldPrice:3190,colors:["Vintage Bone","Washed Black"],stock:15,tag:"POPULAR",type:"shirt",image:"/images/shirt-essential.jpg",description:"Relaxed premium cotton shirt with subtle HIMORA embroidery."},
  {id:5,name:"Heritage Signature Shirt",category:"Shirts",price:2790,oldPrice:3390,colors:["Washed Black","Burgundy"],stock:9,tag:"EXCLUSIVE",type:"shirt2",image:"/images/shirt-heritage.jpg",description:"Contemporary streetwear shirt with gothic signature detailing."},
  {id:6,name:"Shadow Tailored Pants",category:"Pants",price:2990,oldPrice:3690,colors:["Washed Black","Charcoal"],stock:16,tag:"BESTSELLER",type:"pants",image:"/images/pants-shadow.jpg",description:"Relaxed straight-leg trousers with branded details."},
  {id:7,name:"Urban Utility Cargo",category:"Pants",price:3490,oldPrice:4190,colors:["Olive","Washed Black"],stock:10,tag:"NEW DROP",type:"cargo",image:"/images/pants-cargo.jpg",description:"Premium cotton twill cargo with oversized utility pockets."},
  {id:8,name:"Black Cathedral Hoodie",category:"Hoodies",price:3990,oldPrice:4690,colors:["Washed Black","Charcoal"],stock:14,tag:"BESTSELLER",type:"hoodie",image:"/images/hoodie-cathedral.jpg",description:"Heavyweight fleece hoodie with an elaborate gothic back print."},
  {id:9,name:"Heritage Crest Hoodie",category:"Hoodies",price:3790,oldPrice:4490,colors:["Sand","Washed Black"],stock:11,tag:"NEW DROP",type:"hoodie2",image:"/images/hoodie-heritage.jpg",description:"Premium oversized hoodie featuring the signature HIMORA shield crest."},
  {id:10,name:"HIMORA Varsity Jacket",category:"Jackets",price:5990,oldPrice:6990,colors:["Washed Black","Burgundy"],stock:8,tag:"EXCLUSIVE",type:"varsity",image:"/images/jacket-varsity.jpg",description:"Premium varsity jacket with gothic embroidery and signature H emblem."},
  {id:11,name:"Heritage Bomber Jacket",category:"Jackets",price:5490,oldPrice:6490,colors:["Washed Black","Olive"],stock:7,tag:"LIMITED",type:"bomber",image:"/images/jacket-bomber.jpg",description:"Modern relaxed bomber with a vintage HIMORA back graphic."}
];

const CATEGORIES = ["All","T-Shirts","Shirts","Pants","Hoodies","Jackets"];
const SIZES = ["S","M","L","XL","XXL"];
const money = n => "NPR " + n.toLocaleString("en-IN");

function App() {
  const [category,setCategory] = useState("All");
  const [search,setSearch] = useState("");
  const [sort,setSort] = useState("featured");
  const [selected,setSelected] = useState(null);
  const [size,setSize] = useState("L");
  const [color,setColor] = useState("");
  const [cart,setCart] = useState([]);
  const [wishlist,setWishlist] = useState([]);
  const [showCart,setShowCart] = useState(false);
  const [showCheckout,setShowCheckout] = useState(false);
  const [order,setOrder] = useState(null);
  const [mobileMenu,setMobileMenu] = useState(false);
  const [notice,setNotice] = useState("");
  const [customer,setCustomer] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("himora_user") || "null");
      return {
        name: saved?.name || "",phone:"",email: saved?.email || "",city:"Kathmandu",address:"",payment:"Cash on Delivery"
      };
    } catch {
      return { name:"",phone:"",email:"",city:"Kathmandu",address:"",payment:"Cash on Delivery" };
    }
  });
  const [authView, setAuthView] = useState("store");
  const [loginForm, setLoginForm] = useState({ email: "", password: "", name: "" });
  const [loginError, setLoginError] = useState("");
  const [authMode, setAuthMode] = useState("login");

  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("himora_user") || "null"); }
    catch { return null; }
  });

  const filtered = useMemo(() => {
    let list = PRODUCTS.filter(p =>
      (category==="All" || p.category===category) &&
      p.name.toLowerCase().includes(search.toLowerCase())
    );
    if(sort==="low") list.sort((a,b)=>a.price-b.price);
    if(sort==="high") list.sort((a,b)=>b.price-a.price);
    return list;
  },[category,search,sort]);

  const total = cart.reduce((s,p)=>s+p.price*p.qty,0);
  const cartCount = cart.reduce((s,p)=>s+p.qty,0);

  function notify(text) {
    setNotice(text);
    setTimeout(()=>setNotice(""),2500);
  }

  function openProduct(p) {
    setSelected(p);
    setColor(p.colors[0]);
    setSize("L");
  }

  function addToCart(product,chosenSize=size,chosenColor=color) {
    const key = `${product.id}-${chosenSize}-${chosenColor}`;
    setCart(old => {
      const found=old.find(p=>p.key===key);
      return found
        ? old.map(p=>p.key===key?{...p,qty:p.qty+1}:p)
        : [...old,{...product,key,size:chosenSize,color:chosenColor,qty:1}];
    });
    setSelected(null);
    notify("Added to your HIMORA shopping bag.");
  }

  function changeQty(key,amount) {
    setCart(old=>old.map(p=>p.key===key?{...p,qty:p.qty+amount}:p).filter(p=>p.qty>0));
  }

  function toggleWish(id) {
    setWishlist(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);
    notify(wishlist.includes(id)?"Removed from wishlist":"Added to wishlist");
  }

  function submitOrder(e) {
    e.preventDefault();
    const newOrder={
      id:"HIM-"+Date.now().toString().slice(-7),
      customer,
      items:cart.map(({name,price,qty,size,color})=>({name,price,qty,size,color})),
      total,
      date:new Date().toLocaleString()
    };
    setOrder(newOrder);
    setCart([]);
    setShowCheckout(false);
  }

  function handleAuthSubmit(e) {
    e.preventDefault();
    setLoginError("");
    const email = loginForm.email.trim().toLowerCase();
    const password = loginForm.password.trim();
    const name = loginForm.name.trim();
    if (!email || !password || (authMode === "register" && !name)) {
      setLoginError("Please fill in all required fields.");
      return;
    }
    if (password.length < 6) {
      setLoginError("Password must be at least 6 characters.");
      return;
    }
    const accounts = JSON.parse(localStorage.getItem("himora_accounts") || "[]");
    if (authMode === "register") {
      if (accounts.find((a) => a.email === email)) {
        setLoginError("An account with this email already exists.");
        return;
      }
      const account = { name, email, password };
      localStorage.setItem("himora_accounts", JSON.stringify([...accounts, account]));
      const session = { name, email };
      localStorage.setItem("himora_user", JSON.stringify(session));
      setUser(session);
      setCustomer((c) => ({ ...c, name, email }));
      setLoginForm({ email: "", password: "", name: "" });
      setAuthView("store");
      notify(`Welcome to HIMORA, ${name.split(" ")[0]}.`);
    } else {
      const account = accounts.find((a) => a.email === email && a.password === password);
      if (!account) {
        setLoginError("Invalid email or password.");
        return;
      }
      const session = { name: account.name, email: account.email };
      localStorage.setItem("himora_user", JSON.stringify(session));
      setUser(session);
      setCustomer((c) => ({ ...c, name: account.name, email: account.email }));
      setLoginForm({ email: "", password: "", name: "" });
      setAuthView("store");
      notify(`Welcome back, ${account.name.split(" ")[0]}.`);
    }
  }

  function logout() {
    localStorage.removeItem("himora_user");
    setUser(null);
    notify("You have been signed out.");
  }

  function openAuth(mode = "login") {
    setAuthMode(mode);
    setLoginError("");
    setLoginForm({ email: "", password: "", name: "" });
    setAuthView("login");
    setMobileMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="himora">
      <div className="announcement">WELCOME TO HIMORA — FREE SHIPPING OFFERS ON SELECTED ORDERS</div>

      <header className="navbar">
        <a href="#home" className="logo">𝕳𝕴𝕸𝕺𝕽𝕬<span>.</span></a>
        <nav className={mobileMenu?"navlinks open":"navlinks"}>
          <a href="#home" onClick={()=>{setMobileMenu(false); setAuthView("store");}}>HOME</a>
          <a href="#shop" onClick={()=>{setMobileMenu(false); setAuthView("store");}}>SHOP</a>
          <a href="#categories" onClick={()=>{setMobileMenu(false); setAuthView("store");}}>COLLECTIONS</a>
          <a href="#story" onClick={()=>{setMobileMenu(false); setAuthView("store");}}>OUR STORY</a>
          <a href="#contact" onClick={()=>{setMobileMenu(false); setAuthView("store");}}>CONTACT</a>
          {!user && <a href="#login" onClick={(e)=>{e.preventDefault(); openAuth("login");}}>LOGIN</a>}
        </nav>
        <div className="nav-actions">
          <button onClick={()=>{setAuthView("store"); setTimeout(()=>document.getElementById("search-box")?.focus(), 80);}}>⌕</button>
          <button onClick={()=>{setAuthView("store"); setCategory("All");}}>♡ {wishlist.length}</button>
          {user ? (
            <button className="account-button" onClick={logout} title={`Signed in as ${user.email}`}>{user.name.split(" ")[0].toUpperCase()} · LOGOUT</button>
          ) : (
            <button className="account-button" onClick={() => openAuth("login")}>LOGIN</button>
          )}
          <button className="bag-button" onClick={()=>setShowCart(true)}>BAG ({cartCount})</button>
          <button className="menu-button" onClick={()=>setMobileMenu(!mobileMenu)}>☰</button>
        </div>
      </header>

      {authView === "login" ? (
        <main className="login-page" id="login">
          <div className="login-shell">
            <div className="login-visual">
              <div className="eyebrow">HIMORA / MEMBER ACCESS</div>
              <h1>{authMode === "login" ? <>WELCOME<br/><span>BACK.</span></> : <>JOIN<br/><span>HIMORA.</span></>}</h1>
              <p>{authMode === "login"
                ? "Sign in to access your HIMORA account, track your orders, and shop the latest drops with ease."
                : "Create your HIMORA account to save your details, build your wishlist, and own your story."}</p>
              <div className="login-perks">
                <div><span>01</span><p>Save your delivery details for faster checkout</p></div>
                <div><span>02</span><p>Keep your wishlist and bag across visits</p></div>
                <div><span>03</span><p>Get early access to new HIMORA drops</p></div>
              </div>
            </div>

            <div className="login-card">
              <div className="login-card-top">
                <p className="login-kicker">{authMode === "login" ? "SIGN IN TO YOUR ACCOUNT" : "CREATE A NEW ACCOUNT"}</p>
                <h2>{authMode === "login" ? "Login" : "Create account"}</h2>
                <p className="login-sub">{authMode === "login" ? "Enter your details to continue." : "It only takes a moment."}</p>
              </div>

              <form className="login-form" onSubmit={handleAuthSubmit}>
                {authMode === "register" && (
                  <label>FULL NAME
                    <input
                      type="text"
                      value={loginForm.name}
                      onChange={(e) => setLoginForm({ ...loginForm, name: e.target.value })}
                      placeholder="Your full name"
                      autoComplete="name"
                      required
                    />
                  </label>
                )}
                <label>EMAIL ADDRESS
                  <input
                    type="email"
                    value={loginForm.email}
                    onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                    placeholder="you@example.com"
                    autoComplete="email"
                    required
                  />
                </label>
                <label>PASSWORD
                  <input
                    type="password"
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    placeholder="Enter your password"
                    autoComplete={authMode === "login" ? "current-password" : "new-password"}
                    required
                  />
                </label>

                {loginError && <p className="login-error" role="alert">{loginError}</p>}

                <button type="submit" className="login-submit">
                  {authMode === "login" ? "SIGN IN →" : "CREATE ACCOUNT →"}
                </button>
              </form>

              <div className="login-divider"><span>OR</span></div>

              <p className="login-switch">
                {authMode === "login" ? "Don't have an account?" : "Already have an account?"}
                <button type="button" onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setLoginError(""); }}>
                  {authMode === "login" ? "Create one" : "Sign in"}
                </button>
              </p>

              <button type="button" className="login-back" onClick={() => setAuthView("store")}>← BACK TO STORE</button>
              <p className="login-demo-note">Demo account system: details are stored locally on this device.</p>
            </div>
          </div>
        </main>
      ) : (
      <>
      <section className="hero" id="home">
        <div className="hero-copy">
          <div className="eyebrow">HIMORA / CAPSULE 01 / EST. 2026</div>
          <h1>OWN YOUR<br/><span>STORY.</span></h1>
          <p>Gothic art. Vintage inspiration. Modern silhouettes. Discover a new expression of luxury streetwear.</p>
          <a href="#shop" className="gold-button">SHOP THE COLLECTION →</a>
        </div>
        <div className="hero-product">
          <div className="hero-photo-frame">
            <img src="/images/hero-model.jpg" alt="HIMORA streetwear model in black hoodie" className="hero-photo" loading="eager" />
            <div className="hero-photo-overlay">
              <span className="hero-brand-mark">HIMORA</span>
              <span className="hero-brand-sub">OWN YOUR STORY</span>
            </div>
          </div>
          <span className="hero-capsule">CAPSULE 01 — THE HERITAGE EDIT</span>
        </div>
        <div className="hero-bottom"><span>DESIGNED IN NEPAL</span><span>CRAFTED FOR THE BOLD</span></div>
      </section>

      <section className="benefits">
        <div><strong>✧ PREMIUM QUALITY</strong><small>Selected fabrics and detailing</small></div>
        <div><strong>♧ NEPAL DELIVERY</strong><small>Shipping across Nepal</small></div>
        <div><strong>↺ EASY RETURNS</strong><small>Policy-based returns</small></div>
        <div><strong>◇ SECURE SHOPPING</strong><small>Customer-first service</small></div>
      </section>

      <section className="categories section" id="categories">
        <div className="section-heading">
          <div className="eyebrow">EXPLORE HIMORA</div>
          <h2>SHOP BY CATEGORY</h2>
          <p>Find the pieces that define your identity.</p>
        </div>
        <div className="category-grid">
          {CATEGORIES.slice(1).map((c,i)=>{
            const images=["/images/tee-gothic.jpg","/images/shirt-essential.jpg","/images/pants-shadow.jpg","/images/hoodie-cathedral.jpg","/images/jacket-varsity.jpg"];
            return <button className="category-card" key={c} onClick={()=>{setAuthView("store"); setCategory(c); setTimeout(()=>document.getElementById("shop").scrollIntoView({behavior:"smooth"}), 50);}}>
              <div className="category-photo-wrap">
                <img src={images[i]} alt={`HIMORA ${c}`} className="category-photo" loading="lazy" />
                <div className="category-photo-brand"><span>HIMORA</span></div>
              </div>
              <span className="category-label">{c.toUpperCase()} ↗</span>
            </button>;
          })}
        </div>
      </section>

      <section className="shop-section" id="shop">
        <div className="shop-header">
          <div>
            <div className="eyebrow">CAPSULE 01 / THE HERITAGE EDIT</div>
            <h2>SHOP ALL PRODUCTS</h2>
            <p>Original HIMORA designs. Premium streetwear.</p>
          </div>
          <div className="shop-tools">
            <input id="search-box" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products..."/>
            <select value={sort} onChange={e=>setSort(e.target.value)}>
              <option value="featured">Featured</option>
              <option value="low">Price: Low to High</option>
              <option value="high">Price: High to Low</option>
            </select>
          </div>
        </div>

        <div className="filters">
          {CATEGORIES.map(c=><button key={c} className={category===c?"active":""} onClick={()=>setCategory(c)}>{c}</button>)}
        </div>

        <div className="product-grid">
          {filtered.map(p=><article className="product-card" key={p.id}>
            <div className="product-picture" onClick={()=>openProduct(p)}>
              <span className="product-tag">{p.tag}</span>
              <button className="wish-button" aria-label="Toggle wishlist" onClick={e=>{e.stopPropagation();toggleWish(p.id)}}>{wishlist.includes(p.id)?"♥":"♡"}</button>
              <img src={p.image} alt={p.name} className="product-photo" loading="lazy" />
              <div className="product-photo-brand">HIMORA</div>
              <button className="quick-view">QUICK VIEW +</button>
            </div>
            <div className="product-info">
              <div><h3>{p.name}</h3><p>{p.category} · {p.colors.length} colours</p></div>
              <div className="product-price"><strong>{money(p.price)}</strong><del>{money(p.oldPrice)}</del></div>
              <button className="add-button" onClick={()=>openProduct(p)}>SELECT OPTIONS</button>
            </div>
          </article>)}
        </div>
        {filtered.length===0&&<p className="empty-state">No products found. Try another search.</p>}
      </section>

      <section className="campaign">
        <div>
          <div className="eyebrow">THE SIGNATURE COLLECTION</div>
          <h2>NOT MADE TO<br/>BLEND IN.</h2>
          <p>Distinctive graphics. Premium materials. An identity of your own.</p>
          <a href="#shop" className="gold-button">DISCOVER HIMORA →</a>
        </div>
        <div className="campaign-photo-frame">
          <img src="/images/jacket-varsity.jpg" alt="HIMORA varsity jacket campaign" className="campaign-photo" loading="lazy" />
          <div className="campaign-photo-brand">
            <span className="campaign-brand-main">HIMORA</span>
            <span className="campaign-brand-sub">SIGNATURE COLLECTION</span>
          </div>
        </div>
      </section>

      <section className="brand-story section" id="story">
        <div className="eyebrow">THE BRAND BEHIND THE LOOK</div>
        <h2>THIS IS HIMORA.</h2>
        <p>HIMORA is a contemporary streetwear label inspired by individuality, gothic art, vintage culture and modern fashion. We believe what you wear should express who you are. Designed in Nepal, created for those who own their story.</p>
        <div className="story-signature">HIMORA — OWN YOUR STORY</div>
      </section>

      <section className="newsletter">
        <div className="eyebrow">JOIN THE HIMORA COMMUNITY</div>
        <h2>BE FIRST. BE DIFFERENT.</h2>
        <p>Get updates about new collections and exclusive drops.</p>
        <form onSubmit={e=>{e.preventDefault();notify("Thank you for joining HIMORA!");e.target.reset()}}>
          <input type="email" placeholder="Your email address" required/>
          <button>SUBSCRIBE →</button>
        </form>
      </section>

      <footer id="contact">
        <div className="footer-grid">
          <div><a href="#home" className="logo">𝕳𝕴𝕸𝕺𝕽𝕬<span>.</span></a><p>Own your story.<br/>Luxury streetwear designed in Nepal.</p></div>
          <div><h4>SHOP</h4>{CATEGORIES.slice(1).map(c=><a href="#shop" key={c}>{c}</a>)}</div>
          <div><h4>HELP</h4><a href="#contact">Shipping policy</a><a href="#contact">Returns and exchanges</a><a href="#contact">Size guide</a><a href="mailto:hello@himora.com">Contact us</a></div>
          <div><h4>FOLLOW HIMORA</h4><a href="https://instagram.com/">Instagram ↗</a><a href="https://facebook.com/">Facebook ↗</a><a href="https://tiktok.com/">TikTok ↗</a></div>
        </div>
        <div className="copyright">© 2026 HIMORA. ALL RIGHTS RESERVED.<span>DESIGNED IN NEPAL.</span></div>
      </footer>
      </>)}

      {selected&&<div className="overlay" onClick={()=>setSelected(null)}>
        <div className="product-modal" onClick={e=>e.stopPropagation()}>
          <button className="modal-close" onClick={()=>setSelected(null)}>×</button>
          <div className="modal-image">
            <div className="modal-photo-wrap">
              <img src={selected.image} alt={`${selected.name} - HIMORA`} className="modal-photo" />
              <div className="modal-photo-brand">
                <span className="modal-brand-name">HIMORA</span>
                <span className="modal-brand-tag">OWN YOUR STORY</span>
              </div>
            </div>
            <div className="view-controls">
              <span className="view-note">HIMORA ORIGINAL</span>
            </div>
          </div>
          <div className="modal-info">
            <div className="eyebrow">{selected.category} / CAPSULE 01</div>
            <h2>{selected.name}</h2>
            <div className="modal-price">{money(selected.price)} <del>{money(selected.oldPrice)}</del></div>
            <p>{selected.description}</p>
            <small>AVAILABLE STOCK: {selected.stock} UNITS</small>
            <h4>SELECT COLOUR — {color}</h4>
            <div className="color-options">
              {selected.colors.map(c=><button key={c} className={color===c?"chosen":""} onClick={()=>setColor(c)}>{c}</button>)}
            </div>
            <h4>SELECT SIZE</h4>
            <div className="size-options">
              {SIZES.map(s=><button key={s} className={size===s?"chosen":""} onClick={()=>setSize(s)}>{s}</button>)}
            </div>
            <p className="size-guide">Relaxed oversized fit. Choose your usual size for a relaxed look.</p>
            <button className="modal-add" onClick={()=>addToCart(selected)}>ADD TO BAG — {money(selected.price)}</button>
            <button className="modal-wish" onClick={()=>toggleWish(selected.id)}>♡ ADD TO WISHLIST</button>
          </div>
        </div>
      </div>}

      {showCart&&<div className="overlay" onClick={()=>setShowCart(false)}>
        <div className="cart-drawer" onClick={e=>e.stopPropagation()}>
          <div className="drawer-heading"><h2>YOUR SHOPPING BAG ({cartCount})</h2><button onClick={()=>setShowCart(false)}>×</button></div>
          {cart.length===0?<div className="empty-state">Your bag is empty.<br/><button className="gold-button" onClick={()=>setShowCart(false)}>CONTINUE SHOPPING</button></div>:<>
            {cart.map(p=><div className="cart-item" key={p.key}>
              <div className="cart-thumb-wrap">
                <img src={p.image} alt={p.name} className="cart-thumb" />
                <span className="cart-thumb-brand">HIMORA</span>
              </div>
              <div className="cart-item-info">
                <h4>{p.name}</h4><p>{p.color} · Size {p.size}</p><strong>{money(p.price)}</strong>
                <div className="quantity"><button onClick={()=>changeQty(p.key,-1)}>−</button><span>{p.qty}</span><button onClick={()=>changeQty(p.key,1)}>+</button><button className="remove" onClick={()=>changeQty(p.key,-p.qty)}>REMOVE</button></div>
              </div>
            </div>)}
            <div className="subtotal"><span>SUBTOTAL</span><strong>{money(total)}</strong></div>
            <p className="shipping-note">Delivery charges, if applicable, are confirmed at checkout.</p>
            <button className="checkout-button" onClick={()=>{setShowCheckout(true);setShowCart(false)}}>PROCEED TO CHECKOUT →</button>
          </>}
        </div>
      </div>}

      {showCheckout&&<div className="overlay" onClick={()=>setShowCheckout(false)}>
        <div className="checkout-modal" onClick={e=>e.stopPropagation()}>
          <div className="drawer-heading"><h2>HIMORA CHECKOUT</h2><button onClick={()=>setShowCheckout(false)}>×</button></div>
          <form onSubmit={submitOrder}>
            <label>FULL NAME<input required value={customer.name} onChange={e=>setCustomer({...customer,name:e.target.value})} placeholder="Your full name"/></label>
            <label>PHONE NUMBER<input required type="tel" pattern="[0-9+ -]{7,15}" value={customer.phone} onChange={e=>setCustomer({...customer,phone:e.target.value})} placeholder="98XXXXXXXX"/></label>
            <label>EMAIL (OPTIONAL)<input type="email" value={customer.email} onChange={e=>setCustomer({...customer,email:e.target.value})} placeholder="you@example.com"/></label>
            <label>CITY / DISTRICT<select value={customer.city} onChange={e=>setCustomer({...customer,city:e.target.value})}>{["Kathmandu","Lalitpur","Bhaktapur","Pokhara","Chitwan","Biratnagar","Butwal","Dharan","Other"].map(c=><option key={c}>{c}</option>)}</select></label>
            <label>DELIVERY ADDRESS<textarea required rows="3" value={customer.address} onChange={e=>setCustomer({...customer,address:e.target.value})} placeholder="Street, area and landmark"/></label>
            <label>PAYMENT METHOD<select value={customer.payment} onChange={e=>setCustomer({...customer,payment:e.target.value})}><option>Cash on Delivery</option><option>eSewa (not yet connected)</option><option>Khalti (not yet connected)</option></select></label>
            <div className="subtotal"><span>ORDER TOTAL</span><strong>{money(total)}</strong></div>
            <button className="checkout-button" type="submit">PLACE DEMO ORDER →</button>
            <p className="shipping-note">Demo only: this creates a local order confirmation, not a real order or payment.</p>
          </form>
        </div>
      </div>}

      {order&&<div className="overlay">
        <div className="success-modal">
          <div className="success-icon">✓</div>
          <div className="eyebrow">THANK YOU FOR CHOOSING HIMORA</div>
          <h2>ORDER RECEIVED!</h2>
          <p>Your demo order has been created successfully.</p>
          <div className="order-number">ORDER ID: {order.id}</div>
          <div className="subtotal"><span>ORDER TOTAL</span><strong>{money(order.total)}</strong></div>
          <p className="shipping-note">Customer: {order.customer.name}<br/>City: {order.customer.city}<br/>Payment: {order.customer.payment}</p>
          <button className="checkout-button" onClick={()=>setOrder(null)}>CONTINUE SHOPPING</button>
        </div>
      </div>}

      {notice&&<div className="toast">{notice}</div>}
    </div>
  );
}

export default App;

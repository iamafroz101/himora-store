import { useEffect, useState } from 'react';

export default function AdminLogin({ onLogin, onUploadProduct }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [productName, setProductName] = useState('');
  const [files, setFiles] = useState([]);
  const [frame, setFrame] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const imageUrls = files.map((file) => URL.createObjectURL(file));

  useEffect(() => {
    return () => imageUrls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (imageUrls.length < 2) return undefined;

    const timer = window.setInterval(() => {
      setFrame((current) => (current + 1) % imageUrls.length);
    }, 140);

    return () => window.clearInterval(timer);
  }, [imageUrls.length]);

  async function handleLogin(event) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      await onLogin({ email, password });
      setAuthenticated(true);
    } catch {
      setError('Sign-in failed. Check your details and try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleUpload(event) {
    event.preventDefault();
    setError('');

    if (!onUploadProduct) {
      setError('Product upload is not connected to a backend yet.');
      return;
    }

    if (!productName.trim() || files.length < 2) {
      setError('Enter a product name and add at least two angle photos.');
      return;
    }

    setLoading(true);
    try {
      await onUploadProduct({ name: productName.trim(), images: files });
      setProductName('');
      setFiles([]);
      setFrame(0);
    } catch {
      setError('Upload failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  if (authenticated) {
    return (
      <main className="admin-page">
        <p className="eyebrow">HIMORA / PRODUCT MANAGEMENT</p>
        <h1>Add <em>clothing.</em></h1>

        <form className="admin-form" onSubmit={handleUpload}>
          <h2>New product</h2>

          <label>
            PRODUCT NAME
            <input
              value={productName}
              onChange={(event) => setProductName(event.target.value)}
              required
            />
          </label>

          <label>
            ANGLE PHOTOS — SELECT IN ROTATION ORDER
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(event) => {
                setFiles(Array.from(event.target.files || []));
                setFrame(0);
              }}
            />
          </label>

          {imageUrls.length > 0 && (
            <div className="spin-preview" aria-label="Product rotation preview">
              <img src={imageUrls[frame]} alt={`${productName || 'Product'} view ${frame + 1}`} />
              <span>{imageUrls.length > 1 ? '360° PREVIEW' : 'ADD MORE ANGLES FOR ROTATION'}</span>
            </div>
          )}

          {error && <p className="admin-login-error" role="alert">{error}</p>}

          <button type="submit" disabled={loading}>
            {loading ? 'SAVING…' : 'SAVE PRODUCT'}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="admin-page">
      <p className="eyebrow">HIMORA / PRIVATE ACCESS</p>
      <h1>Admin <em>login.</em></h1>

      <form className="admin-login" onSubmit={handleLogin}>
        <h2>Sign in to your account</h2>

        <label>
          EMAIL
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        <label>
          PASSWORD
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>

        {error && <p className="admin-login-error" role="alert">{error}</p>}

        <button type="submit" disabled={loading}>
          {loading ? 'SIGNING IN…' : 'SIGN IN'}
        </button>
      </form>
    </main>
  );
}

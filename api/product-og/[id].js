// Vercel serverless function (zero-config: any file under /api is auto-deployed).
// Purpose: LOOI Store's product pages are a client-side rendered React SPA, so
// crawlers that don't execute JavaScript (Meta/Facebook, Twitter/X, LinkedIn,
// WhatsApp link previews, etc.) see a blank shell with no real title, image,
// or description — which is why Meta rejected ad destination URLs as invalid.
//
// vercel.json rewrites ONLY bot user-agents hitting /product-tab-left/:id to
// this function. Regular visitors still get the normal React SPA untouched.

const API_BASE = process.env.API_BASE_URL || 'https://looi-store-server-izvs.onrender.com/api';
const SITE_URL = 'https://www.looi.in';
const FALLBACK_IMAGE = `${SITE_URL}/assets/img/logo/logo.png`;

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

const resolveImageUrl = (imageValue) => {
  if (!imageValue) return FALLBACK_IMAGE;
  if (imageValue.startsWith('http://') || imageValue.startsWith('https://')) return imageValue;
  // Legacy: plain filename served from the API's /uploads/ route
  return `${API_BASE.replace(/\/api$/, '')}/uploads/${imageValue}`;
};

const renderFallbackHtml = (id) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>LOOI Store</title>
  <meta property="og:title" content="LOOI Store" />
  <meta property="og:image" content="${FALLBACK_IMAGE}" />
  <meta property="og:url" content="${SITE_URL}/product-tab-left/${id}" />
</head>
<body>
  <a href="${SITE_URL}/product-tab-left/${id}">View this product on LOOI Store</a>
</body>
</html>`;

module.exports = async (req, res) => {
  const { id } = req.query;

  if (!id) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(400).send(renderFallbackHtml(''));
  }

  try {
    const apiResponse = await fetch(`${API_BASE}/get-product/${id}`);
    if (!apiResponse.ok) throw new Error(`Product fetch failed with status ${apiResponse.status}`);

    const data = await apiResponse.json();
    const product = data.product || data;

    const name = product.name || 'LOOI Store Product';
    const rawDescription = product.description || `Shop ${name} at LOOI Store.`;
    const description = rawDescription.length > 200 ? `${rawDescription.slice(0, 197)}...` : rawDescription;
    const coverImage = resolveImageUrl(product.coverImage);
    const pageUrl = `${SITE_URL}/product-tab-left/${id}`;
    const priceMeta = product.price
      ? `<meta property="product:price:amount" content="${product.price}" />\n  <meta property="product:price:currency" content="INR" />`
      : '';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(name)} | LOOI Store</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${pageUrl}" />

  <meta property="og:type" content="product" />
  <meta property="og:title" content="${escapeHtml(name)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${coverImage}" />
  <meta property="og:url" content="${pageUrl}" />
  <meta property="og:site_name" content="LOOI Store" />
  ${priceMeta}

  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(name)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${coverImage}" />
</head>
<body>
  <h1>${escapeHtml(name)}</h1>
  ${product.price ? `<p>₹${escapeHtml(String(product.price))}</p>` : ''}
  <p>${escapeHtml(description)}</p>
  <img src="${coverImage}" alt="${escapeHtml(name)}" />
  <p><a href="${pageUrl}">View this product on LOOI Store</a></p>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(html);
  } catch (err) {
    console.error('[product-og] Failed to render OG page for', id, ':', err.message);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(renderFallbackHtml(id));
  }
};

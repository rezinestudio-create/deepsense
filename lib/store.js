import { get, put } from '@vercel/blob';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const OWNER_EMAIL = 'rezinestudio@gmail.com';
export const BLOB_PATH = 'deepsense/store-state.json';

// Used only for the very first login. Set OWNER_PASSWORD in Vercel to override this.
const BOOTSTRAP_PASSWORD = process.env.OWNER_PASSWORD || 'DeepsenseOwner2025!';

// Card payments are no longer automatic: customers buy the exact amount in
// $1 Apple Gift Card keys on Eneba and open a Discord ticket to confirm.
// Only store credit (added by the owner) skips the Discord ticket.
const INSTANT_GATEWAY_IDS = new Set(['BALANCE', 'CUSTOMER_BALANCE', 'STORE_BALANCE']);
const INSTANT_GATEWAY_WORDS = ['balance', 'store credit'];

export const ENEBA_CARD_URL = 'https://www.eneba.com/apple-apple-gift-card-1-usd-key-united-states';

// Older stores were initialized before Customer Balance existed. Add it on read
// so the Discord exemption is available everywhere, but preserve an owner's
// later decision to disable it.
export const CUSTOMER_BALANCE_GATEWAY = {
  id: 'BALANCE',
  name: 'Customer Balance',
  sub: 'Store credit / wallet balance',
  enabled: true,
  address: 'Deepsense Customer Balance',
  fieldLabel: 'Balance Account'
};

export const CARD_GATEWAY = {
  id: 'STRIPE',
  name: 'Card via Eneba',
  sub: 'Buy $1 Apple Gift Card keys on Eneba',
  enabled: true,
  address: ENEBA_CARD_URL,
  fieldLabel: 'Payment Platform URL'
};

export const DEFAULT_PAYMENT_METHODS = [
  { id: 'CASHAPP', name: 'Cash App', sub: '$cashtag & QR Direct', enabled: true, address: '$DeepsenseUD', fieldLabel: '$Cashtag' },
  { id: 'CRYPTO_BTC', name: 'Bitcoin (BTC)', sub: 'Native SegWit Network', enabled: true, address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh', fieldLabel: 'BTC Wallet Address' },
  { id: 'CRYPTO_LTC', name: 'Litecoin (LTC)', sub: 'Instant & Low Fee (<$0.01)', enabled: true, address: 'ltc1q32v46p322s8k6m70z9h7y6z4g4s3f5k4v2w1e', fieldLabel: 'LTC Wallet Address' },
  { id: 'CRYPTO_USDT', name: 'Tether (USDT TRC20)', sub: 'TRON Network USDT', enabled: true, address: 'TYDzsYUEpvnYmQk4zGP9sWWcTEd36dAtWv', fieldLabel: 'USDT Address (TRC20)' },
  CARD_GATEWAY,
  CUSTOMER_BALANCE_GATEWAY,
  { id: 'PAYPAL', name: 'PayPal', sub: 'Friends & Family Direct', enabled: true, address: 'payments@deepsense.gg', fieldLabel: 'PayPal Email / Me' }
];

export function isCardGateway(gateway) {
  const id = String(gateway?.id || '').toUpperCase().trim();
  if (id === 'STRIPE' || id === 'CARD' || id === 'CREDIT_CARD' || id === 'DEBIT_CARD') return true;
  const name = String(gateway?.name || '').toLowerCase();
  return name.includes('card via eneba') || name.includes('credit / debit card');
}

export function gatewayNeedsDiscord(gateway) {
  const id = String(gateway?.id || '').toUpperCase().trim();
  if (INSTANT_GATEWAY_IDS.has(id)) return false;
  const name = String(gateway?.name || '').toLowerCase();
  return !INSTANT_GATEWAY_WORDS.some(word => name.includes(word));
}

// Customer credit is stored in whole cents so repeated top-ups and charges
// never drift because of floating point rounding.
export const MAX_BALANCE_CENTS = 1_000_000; // $10,000 per customer
export const MAX_BALANCES = 500;
export const MAX_BALANCE_LEDGER = 300;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value) {
  return String(value == null ? '' : value).trim().toLowerCase();
}

export function isValidEmail(value) {
  return EMAIL_PATTERN.test(normalizeEmail(value));
}

export function balanceGatewayId(id) {
  const value = String(id || '').toUpperCase().trim();
  return value === 'BALANCE' || value === 'CUSTOMER_BALANCE' || value === 'STORE_BALANCE';
}

export function isBalanceGateway(gateway) {
  if (balanceGatewayId(gateway?.id)) return true;
  return String(gateway?.name || '').toLowerCase().includes('balance');
}

// Accepts dollars from the owner and returns integer cents.
export function centsFromMoney(value, allowZero = false) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) throw new Error('Enter a valid amount.');
  const cents = Math.round(amount * 100);
  if (allowZero ? cents < 0 : cents <= 0) {
    throw new Error(allowZero ? 'Amount cannot be negative.' : 'Amount must be greater than zero.');
  }
  if (cents > MAX_BALANCE_CENTS) {
    throw new Error(`Amount cannot exceed $${(MAX_BALANCE_CENTS / 100).toFixed(2)}.`);
  }
  return cents;
}

export function moneyFromCents(cents) {
  return Math.round(Number(cents) || 0) / 100;
}

export function sanitizeBalances(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean = {};
  for (const [key, raw] of Object.entries(value)) {
    const email = normalizeEmail(key);
    const cents = Math.round(Number(raw));
    if (EMAIL_PATTERN.test(email) && Number.isFinite(cents) && cents >= 0 && cents <= MAX_BALANCE_CENTS) {
      clean[email] = cents;
    }
  }
  return clean;
}

export function sanitizeBalanceLedger(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(-MAX_BALANCE_LEDGER).map(entry => ({
    email: normalizeEmail(entry?.email),
    type: entry?.type === 'set' ? 'set' : (entry?.type === 'charge' ? 'charge' : 'credit'),
    amount: Math.max(0, Math.round(Number(entry?.amount) || 0)),
    balanceAfter: Math.max(0, Math.round(Number(entry?.balanceAfter) || 0)),
    note: String(entry?.note || '').slice(0, 200),
    orderId: String(entry?.orderId || '').slice(0, 40),
    createdAt: String(entry?.createdAt || '')
  })).filter(entry => EMAIL_PATTERN.test(entry.email));
}

export function getBalanceCents(state, email) {
  const balances = sanitizeBalances(state?.balances);
  return balances[normalizeEmail(email)] || 0;
}

// Customer accounts are keyed by email. Only salted password hashes are
// stored; the browser never receives or keeps a customer's password.
export const MAX_CUSTOMER_ACCOUNTS = 1000;
const CUSTOMER_TOKEN_TTL = 7 * 24 * 60 * 60 * 1000;

export function sanitizeCustomerAccounts(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean = {};
  for (const [key, raw] of Object.entries(value)) {
    const email = normalizeEmail(key);
    const record = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const saved = record.passwordHash && typeof record.passwordHash === 'object' ? record.passwordHash : {};
    const passwordHash = {
      salt: String(saved.salt || '').slice(0, 100),
      hash: String(saved.hash || '').slice(0, 200)
    };
    if (!EMAIL_PATTERN.test(email) || !passwordHash.salt || !passwordHash.hash) continue;
    clean[email] = {
      email,
      passwordHash,
      createdAt: String(record.createdAt || ''),
      updatedAt: String(record.updatedAt || '')
    };
  }
  return clean;
}

export function createCustomerAccount(email, password) {
  const normalized = normalizeEmail(email);
  const passwordHash = hashPassword(password);
  const now = new Date().toISOString();
  return { email: normalized, passwordHash, createdAt: now, updatedAt: now };
}

// Stateless session token signed with the account's stored hash. Changing a
// password automatically invalidates every old token. No session state is
// written to the shared Blob, so logins never conflict with owner edits.
export function issueCustomerToken(email, account) {
  const secret = `${account.passwordHash.salt}:${account.passwordHash.hash}`;
  const payload = Buffer.from(JSON.stringify({
    email: normalizeEmail(email),
    exp: Date.now() + CUSTOMER_TOKEN_TTL
  })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyCustomerToken(token, accounts) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;

  let decoded;
  try {
    decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  const email = normalizeEmail(decoded && decoded.email);
  const account = accounts[email];
  if (!account || !Number.isFinite(decoded.exp) || decoded.exp <= Date.now()) return null;

  const secret = `${account.passwordHash.salt}:${account.passwordHash.hash}`;
  const expected = createHmac('sha256', secret).update(payload).digest();
  const actual = Buffer.from(signature, 'base64url');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  return email;
}

const NO_STORE = 'no-store, max-age=0';

// Older blobs are served with a weak `W/"..."` validator. Vercel Blob's
// conditional writes expect the strong `"..."` form, so normalize on read.
function normalizeEtag(etag) {
  const value = String(etag || '').trim();
  return value.startsWith('W/') ? value.slice(2) : value;
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': NO_STORE
    }
  });
}

export function fail(message, status = 400) {
  return json({ error: message }, status);
}

export async function readJson(request) {
  try {
    const raw = await request.text();
    if (raw.length > 4_000_000) return null;
    return raw ? JSON.parse(raw) : {};
  } catch {
    return null;
  }
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return {
    salt,
    hash: scryptSync(password, salt, 64).toString('hex')
  };
}

export function verifyPassword(password, record) {
  if (!record || !record.salt || !record.hash) return false;
  const expected = Buffer.from(record.hash, 'hex');
  const actual = scryptSync(password, record.salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function bootstrapPasswordRecord() {
  return hashPassword(BOOTSTRAP_PASSWORD);
}

export async function readState() {
  const result = await get(BLOB_PATH, {
    access: 'private',
    useCache: false
  });

  if (!result || result.statusCode !== 200 || !result.stream) return null;

  const text = await new Response(result.stream).text();
  if (!text) return null;

  const parsed = JSON.parse(text);
  if (Array.isArray(parsed.payments)) {
    // Card payments now route through Eneba + a Discord ticket. Update stores
    // initialized with the old Stripe "instant" gateway on read.
    parsed.payments = parsed.payments.map(gateway => isCardGateway(gateway)
      ? { ...gateway, ...CARD_GATEWAY, enabled: gateway.enabled !== false }
      : gateway);
    if (!parsed.payments.some(gateway => gateway && String(gateway.id).toUpperCase() === 'BALANCE')) {
      parsed.payments.push({ ...CUSTOMER_BALANCE_GATEWAY });
    }
    if (!parsed.payments.some(gateway => gateway && isCardGateway(gateway))) {
      parsed.payments.push({ ...CARD_GATEWAY });
    }
  }

  return {
    ...parsed,
    balances: sanitizeBalances(parsed.balances),
    balanceLedger: sanitizeBalanceLedger(parsed.balanceLedger),
    accounts: sanitizeCustomerAccounts(parsed.accounts),
    etag: normalizeEtag(result.blob.etag),
    updatedAt: result.blob.uploadedAt
  };
}

export async function writeState(state) {
  const { etag, updatedAt, ...persisted } = state;

  const options = {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json; charset=utf-8',
    cacheControlMaxAge: 60
  };
  // Conditional writes prevent a checkout or approval from overwriting a
  // newer catalog/key inventory written by the owner in another request.
  if (etag) options.ifMatch = etag;

  const result = await put(BLOB_PATH, JSON.stringify(persisted), options);

  return {
    ...persisted,
    etag: result.etag,
    updatedAt: new Date().toISOString()
  };
}

function isConflict(error) {
  const status = error && (error.status || error.statusCode);
  return status === 409 || status === 412 ||
    /if-match|precondition|conflict|etag/i.test(String(error && error.message || ''));
}

// Reads, mutates and writes the shared state with optimistic concurrency.
// If another request wins the race, the whole mutation is retried against the
// newest state, so orders, keys and catalog changes are never silently lost.
export async function mutateState(mutator, retries = 5) {
  let lastError = null;

  for (let attempt = 0; attempt < retries; attempt++) {
    const current = await readState();
    const next = await mutator(current ? { ...current } : null, current === null);

    try {
      return await writeState(next);
    } catch (error) {
      if (isConflict(error) && attempt < retries - 1) {
        lastError = error;
        continue;
      }
      throw error;
    }
  }

  throw lastError || new Error('Could not update the shared store.');
}

// Public "Just Bought" feed. Built only from orders the owner has fulfilled,
// never from pending/rejected orders, and it never includes customer emails,
// order IDs in full, or license keys.
export function publicRecentPurchases(state, limit = 12) {
  const orders = Array.isArray(state?.orders) ? state.orders : [];
  const products = Array.isArray(state?.products) ? state.products : [];

  const fallbackImages = [
    [/fortnite/i, 'assets/fortnite.svg'],
    [/cs2|counter.?strike/i, 'assets/cs2.svg'],
    [/rust/i, 'assets/rust.svg'],
    [/valorant/i, 'assets/valorant.svg'],
    [/apex/i, 'assets/apex.svg'],
    [/warzone/i, 'assets/warzone.svg'],
    [/spoofer/i, 'assets/spoofer.svg'],
    [/dma/i, 'assets/dma.svg']
  ];

  return orders
    .filter(order => order && order.status === 'fulfilled')
    .sort((a, b) => String(b.verifiedAt || b.createdAt || '').localeCompare(String(a.verifiedAt || a.createdAt || '')))
    .slice(0, Math.max(1, Math.min(limit, 30)))
    .map(order => {
      const items = Array.isArray(order.items) ? order.items : [];
      const first = items[0] || {};
      const product = products.find(p => p && String(p.id) === String(first.productId));
      const label = `${product?.name || ''} ${product?.category || ''} ${first.productName || ''}`;
      const match = fallbackImages.find(([pattern]) => pattern.test(label));
      const id = String(order.id || '');
      const rawImage = String(product?.image || '');
      // Uploaded product images are data URLs. Sending them here would both
      // truncate them and duplicate the catalog, so the browser resolves the
      // real image by productId from /api/store. Only short paths are inlined.
      const image = rawImage.startsWith('data:') ? '' : rawImage.slice(0, 300);
      return {
        order: /^DS-\d{6}$/.test(id) ? `DS-••${id.slice(-4)}` : '',
        productId: String(first.productId || product?.id || ''),
        productName: String(first.productName || product?.name || 'License').slice(0, 120),
        variantName: String(first.variantName || 'License').slice(0, 120),
        image: image || (match ? match[1] : ''),
        purchasedAt: String(order.verifiedAt || order.createdAt || '')
      };
    });
}

export function publicPayload(state) {
  return {
    products: Array.isArray(state?.products) ? state.products : null,
    payments: Array.isArray(state?.payments) ? state.payments : null,
    recentPurchases: publicRecentPurchases(state),
    updatedAt: state?.updatedAt || null
  };
}

export function ownerPayload(state) {
  return {
    products: Array.isArray(state?.products) ? state.products : [],
    payments: Array.isArray(state?.payments) ? state.payments : [],
    keys: state?.keys && typeof state.keys === 'object' ? state.keys : {},
    balances: sanitizeBalances(state?.balances),
    balanceLedger: sanitizeBalanceLedger(state?.balanceLedger),
    updatedAt: state?.updatedAt || null,
    etag: state?.etag || null
  };
}

export function passwordFromRequest(request) {
  return (
    request.headers.get('x-owner-password') ||
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
    ''
  );
}

export function isEmailAllowed(email) {
  return String(email || '').trim().toLowerCase() === OWNER_EMAIL.toLowerCase();
}

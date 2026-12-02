import {
  adventStatusFor,
  claimAdventDay,
  createCustomerAccount,
  fail,
  hashPassword,
  issueCustomerToken,
  json,
  MAX_CUSTOMER_ACCOUNTS,
  mutateState,
  normalizeEmail,
  readJson,
  readState,
  sanitizeCustomerAccounts,
  verifyCustomerToken,
  verifyPassword
} from '../lib/store.js';

const MAX_ORDERS = 100;

function text(value, max = 200) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function httpError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function statusLabel(status) {
  if (status === 'fulfilled') return 'Verified & Dispatched';
  if (status === 'rejected') return 'Rejected';
  return 'Pending Verification';
}

// Only the customer's own orders are ever returned. Owner key stock is never
// part of this response; license keys appear only on fulfilled orders.
function customerOrder(order) {
  return {
    id: order.id,
    status: order.status,
    email: order.email || '',
    gatewayId: order.gatewayId || '',
    gatewayName: order.gatewayName || '',
    requiresDiscord: !!order.requiresDiscord,
    items: Array.isArray(order.items) ? order.items : [],
    subtotal: Number(order.subtotal) || 0,
    discountRate: Number(order.discountRate) || 0,
    total: Number(order.total) || 0,
    coupon: order.coupon || '',
    createdAt: order.createdAt || null,
    verifiedAt: order.verifiedAt || null,
    statusLabel: statusLabel(order.status),
    delivery: order.status === 'fulfilled' ? (order.delivery || null) : null,
    rejectionReason: order.status === 'rejected' ? (order.rejectionReason || '') : ''
  };
}

function ordersFor(state, email) {
  const orders = Array.isArray(state && state.orders) ? state.orders : [];
  return orders
    .filter(order => order && normalizeEmail(order.email) === email)
    .sort((a, b) => String(b && b.createdAt || '').localeCompare(String(a && a.createdAt || '')))
    .slice(0, MAX_ORDERS)
    .map(customerOrder);
}

function requirePassword(value) {
  const password = String(value || '');
  if (password.length < 8 || password.length > 128) {
    throw httpError('Password must be between 8 and 128 characters.', 400);
  }
  return password;
}

export async function POST(request) {
  const body = await readJson(request);
  if (!body) return fail('Invalid request body.', 400);

  const action = String(body.action || 'login');

  try {
    if (action === 'login') {
      const email = normalizeEmail(body.email);
      if (!email) return fail('Enter your email address.', 400);

      const state = await readState();
      const accounts = sanitizeCustomerAccounts(state && state.accounts);
      const account = accounts[email];
      if (!account || !verifyPassword(String(body.password || ''), account.passwordHash)) {
        return fail('Incorrect email or password.', 401);
      }

      return json({
        ok: true,
        email,
        token: issueCustomerToken(email, account),
        orders: ordersFor(state, email)
      });
    }

    // Free account creation. No purchase is required: a customer can sign up
    // with just an email and password to claim Advent rewards, use owner
    // grants, and keep their order history in one place.
    if (action === 'register') {
      const email = normalizeEmail(body.email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return fail('Enter a valid email address.', 400);
      }
      const password = requirePassword(body.password);

      let token = null;
      let orders = [];
      await mutateState((state) => {
        const accounts = sanitizeCustomerAccounts(state && state.accounts);
        if (accounts[email]) {
          throw httpError('An account already exists for this email. Log in instead.', 409);
        }
        if (Object.keys(accounts).length >= MAX_CUSTOMER_ACCOUNTS) {
          throw httpError('Customer accounts are currently full. Contact support.', 503);
        }

        accounts[email] = createCustomerAccount(email, password);
        token = issueCustomerToken(email, accounts[email]);
        orders = ordersFor(state, email);
        return { ...(state || {}), accounts };
      });

      return json({ ok: true, email, token, orders });
    }

    // Lets customers who bought before passwords existed claim their account
    // by proving they know an existing Order ID for that email.
    if (action === 'claim') {
      const email = normalizeEmail(body.email);
      const id = text(body.id, 40).toUpperCase();
      if (!email || !id) return fail('Enter your checkout email and a previous Order ID.', 400);
      const password = requirePassword(body.password);

      let token = null;
      let orders = [];
      await mutateState((state) => {
        const accounts = sanitizeCustomerAccounts(state && state.accounts);
        if (accounts[email]) {
          throw httpError('An account already exists for this email. Log in instead.', 409);
        }

        const match = (Array.isArray(state && state.orders) ? state.orders : [])
          .some(order => order && order.id === id && normalizeEmail(order.email) === email);
        if (!match) {
          throw httpError('No order was found with that ID and email address.', 404);
        }

        accounts[email] = createCustomerAccount(email, password);
        orders = ordersFor(state, email);
        token = issueCustomerToken(email, accounts[email]);
        return { ...(state || {}), accounts };
      });

      return json({ ok: true, email, token, orders });
    }

    if (action === 'session') {
      const state = await readState();
      const accounts = sanitizeCustomerAccounts(state && state.accounts);
      const email = verifyCustomerToken(body.token, accounts);
      if (!email) return fail('Session expired. Please log in again.', 401);
      return json({ ok: true, email, orders: ordersFor(state, email) });
    }

    // 24-day Advent Calendar. Every reward is tied to the signed-in account,
    // so a customer cannot claim a door for someone else or skip the login.
    if (action === 'adventStatus') {
      const state = await readState();
      const accounts = sanitizeCustomerAccounts(state && state.accounts);
      const email = verifyCustomerToken(body.token, accounts);
      if (!email) return fail('Session expired. Please log in again.', 401);
      return json({ ok: true, status: adventStatusFor(state, email) });
    }

    if (action === 'adventClaim') {
      let result = null;
      await mutateState((state) => {
        const accounts = sanitizeCustomerAccounts(state && state.accounts);
        const email = verifyCustomerToken(body.token, accounts);
        if (!email) throw httpError('Session expired. Please log in again.', 401);
        result = claimAdventDay(state, email);
        return result.state;
      });

      return json({
        ok: true,
        status: result.status,
        reward: result.reward,
        reset: result.reset
      });
    }

    if (action === 'changePassword') {
      const password = requirePassword(body.newPassword);
      const currentPassword = String(body.currentPassword || '');
      if (password === currentPassword) {
        return fail('Choose a password different from your current one.', 400);
      }

      let token = null;
      await mutateState((state) => {
        const accounts = sanitizeCustomerAccounts(state && state.accounts);
        const email = verifyCustomerToken(body.token, accounts);
        if (!email) throw httpError('Session expired. Please log in again.', 401);
        if (!verifyPassword(currentPassword, accounts[email].passwordHash)) {
          throw httpError('Your current password is incorrect.', 401);
        }

        accounts[email] = {
          ...accounts[email],
          passwordHash: hashPassword(password),
          updatedAt: new Date().toISOString()
        };
        token = issueCustomerToken(email, accounts[email]);
        return { ...(state || {}), accounts };
      });

      return json({ ok: true, token });
    }

    return fail('Unknown customer action.', 400);
  } catch (error) {
    console.error('Customer API error:', error);
    return fail(
      error && error.status ? error.message : 'Unable to reach your account right now. Try again in a moment.',
      error && error.status ? error.status : 500
    );
  }
}

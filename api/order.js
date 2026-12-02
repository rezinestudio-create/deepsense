import {
  couponDiscountFor,
  createCustomerAccount,
  DEFAULT_PAYMENT_METHODS,
  fail,
  gatewayNeedsDiscord,
  getBalanceCents,
  isBalanceGateway,
  json,
  MAX_BALANCE_LEDGER,
  MAX_CUSTOMER_ACCOUNTS,
  moneyFromCents,
  mutateState,
  normalizeEmail,
  passwordFromRequest,
  readJson,
  readState,
  sanitizeCustomerAccounts,
  sanitizeGrants,
  verifyPassword
} from '../lib/store.js';

const MAX_ORDERS = 500;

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

function publicOrder(order) {
  return {
    id: order.id,
    status: order.status,
    email: order.email || '',
    discord: order.discord || '',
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
    // Keys are only ever returned to the customer once the order has been fulfilled.
    delivery: order.status === 'fulfilled' ? (order.delivery || null) : null,
    rejectionReason: order.status === 'rejected' ? (order.rejectionReason || '') : ''
  };
}

function orderIdFor(orders) {
  let id;
  do {
    id = 'DS-' + Math.floor(100000 + Math.random() * 900000);
  } while (orders.some(order => order && order.id === id));
  return id;
}

function trimOrders(orders) {
  if (orders.length <= MAX_ORDERS) return orders;
  return [...orders]
    .sort((a, b) => {
      const aPending = a && a.status === 'pending' ? 0 : 1;
      const bPending = b && b.status === 'pending' ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return String(b && b.createdAt || '').localeCompare(String(a && a.createdAt || ''));
    })
    .slice(0, MAX_ORDERS);
}

function ensureOwner(state, request) {
  if (!state) {
    throw httpError('Store has not been initialized. Log in once from the Owner Console first.', 409);
  }
  if (!verifyPassword(passwordFromRequest(request), state.passwordHash)) {
    throw httpError('Owner session expired. Please log in again.', 401);
  }
}

function validateCreate(body, state) {
  const email = text(body.email, 160);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError('A valid delivery email address is required.', 400);
  }

  const gatewayId = text(body.gatewayId, 60);
  const gatewayName = text(body.gatewayName, 80) || gatewayId || 'Payment Gateway';
  if (!gatewayId) {
    throw httpError('Select a payment gateway to continue.', 400);
  }

  const discord = text(body.discord, 100);
  const joinedDiscord = body.joinedDiscord === true;

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0 || rawItems.length > 25) {
    throw httpError('Your order must contain between 1 and 25 items.', 400);
  }

  const items = [];
  for (const raw of rawItems) {
    const productId = raw && raw.productId;
    const variantId = raw && raw.variantId;
    const quantity = Math.floor(Number(raw && raw.quantity));
    const price = Number(raw && raw.price);

    if (productId == null || variantId == null || !Number.isFinite(quantity) ||
        quantity < 1 || quantity > 25 || !Number.isFinite(price) || price < 0) {
      throw httpError('One or more order items are invalid. Please rebuild your cart.', 400);
    }

    items.push({
      productId: String(productId).slice(0, 60),
      variantId: String(variantId).slice(0, 60),
      productName: text(raw.productName, 120) || 'Product',
      variantName: text(raw.variantName, 120) || 'License',
      quantity,
      price: Math.round(price * 100) / 100
    });
  }

  // Resolve the gateway from the shared store so the Discord requirement
  // cannot be bypassed by sending a spoofed flag from the browser.
  const availableGateways = Array.isArray(state && state.payments)
    ? state.payments
    : DEFAULT_PAYMENT_METHODS;
  const configured = availableGateways.find(gateway =>
    gateway && String(gateway.id).toUpperCase() === gatewayId.toUpperCase() && gateway.enabled !== false
  ) || null;
  if (!configured) {
    throw httpError('That payment gateway is not available. Refresh the store and try again.', 400);
  }
  const requiresDiscord = gatewayNeedsDiscord(configured);

  if (requiresDiscord && (!discord || !joinedDiscord)) {
    throw httpError(
      'This payment method requires Discord. Join discord.gg/deepsense, enter your Discord handle, and confirm you joined before checking out.',
      400
    );
  }

  // Discounts are resolved on the server so a browser cannot invent its own
  // percentage. Advent rewards are only valid on the account that claimed them.
  const coupon = text(body.coupon, 40).toUpperCase();
  const discount = couponDiscountFor(state, email, coupon);
  const discountRate = discount.rate;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const total = Math.max(0, subtotal - subtotal * discountRate);

  return {
    email,
    discord: requiresDiscord ? discord : (discord || ''),
    gatewayId,
    gatewayName: configured ? text(configured.name, 80) || gatewayName : gatewayName,
    requiresDiscord,
    joinedDiscord: requiresDiscord ? joinedDiscord : false,
    items,
    subtotal: Math.round(subtotal * 100) / 100,
    discountRate,
    total: Math.round(total * 100) / 100,
    coupon,
    grantCode: discount.grantCode || '',
    status: 'pending',
    createdAt: new Date().toISOString(),
    verifiedAt: null,
    rejectionReason: '',
    delivery: null
  };
}

export async function POST(request) {
  const body = await readJson(request);
  if (!body) return fail('Invalid request body.', 400);

  const action = String(body.action || 'create');

  try {
    if (action === 'create') {
      let created = null;

      await mutateState((state) => {
        const orders = Array.isArray(state && state.orders) ? [...state.orders] : [];
        created = { id: orderIdFor(orders), ...validateCreate(body, state) };
        orders.push(created);

        // First-time customers choose a password at checkout. It is hashed
        // before it reaches storage; an existing account is never overwritten
        // by a later checkout submitted with a different email/password.
        const accounts = sanitizeCustomerAccounts(state && state.accounts);
        const email = normalizeEmail(created.email);
        if (!accounts[email]) {
          const password = String(body.password || '');
          if (password.length < 8 || password.length > 128) {
            throw httpError('Choose a password with at least 8 characters for your customer account.', 400);
          }
          if (Object.keys(accounts).length >= MAX_CUSTOMER_ACCOUNTS) {
            throw httpError('Customer accounts are currently full. Contact support.', 503);
          }
          accounts[email] = createCustomerAccount(email, password);
        }

        // A single-use owner grant is reserved by this order. If the owner
        // rejects the order the grant is released again in the reject action.
        let grants = sanitizeGrants(state && state.grants);
        if (created.grantCode) {
          const usedAt = new Date().toISOString();
          grants = grants.map(grant => grant.code === created.grantCode
            ? { ...grant, usedAt, usedOrderId: created.id }
            : grant);
        }

        return {
          ...(state || { products: [], payments: [], keys: {} }),
          orders: trimOrders(orders),
          accounts,
          grants
        };
      });

      return json({ ok: true, order: publicOrder(created) });
    }

    // Lets the cart display the correct percentage for an owner-issued grant
    // without exposing the full grant list. Only a matching code + email pair
    // returns a rate; everything else is rejected by the same validator that
    // guards checkout.
    if (action === 'previewCoupon') {
      const email = text(body.email, 160);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return fail('Enter the delivery email that this code was granted to.', 400);
      }
      const state = await readState();
      const coupon = text(body.coupon, 40).toUpperCase();
      const discount = couponDiscountFor(state, email, coupon);
      return json({
        ok: true,
        coupon: discount.code,
        rate: discount.rate,
        percent: Math.round(discount.rate * 100)
      });
    }

    if (action === 'lookup') {
      const id = text(body.id, 40).toUpperCase();
      const email = text(body.email, 160).toLowerCase();
      if (!id || !email) return fail('Enter your order ID and checkout email.', 400);

      const state = await readState();
      const orders = Array.isArray(state && state.orders) ? state.orders : [];
      const order = orders.find(item =>
        item && item.id === id && text(item.email, 160).toLowerCase() === email
      );
      if (!order) return fail('No order found with that ID and email address.', 404);

      return json({ ok: true, order: publicOrder(order) });
    }

    if (action === 'list') {
      const state = await readState();
      ensureOwner(state, request);
      const orders = Array.isArray(state.orders) ? state.orders : [];
      const sorted = [...orders].sort((a, b) =>
        String(b && b.createdAt || '').localeCompare(String(a && a.createdAt || ''))
      );
      return json({ ok: true, orders: sorted });
    }

    if (action === 'fulfill') {
      const id = text(body.id, 40).toUpperCase();
      let result = null;

      await mutateState((state) => {
        ensureOwner(state, request);
        const orders = Array.isArray(state.orders) ? [...state.orders] : [];
        const index = orders.findIndex(order => order && order.id === id);
        if (index === -1) throw httpError('Order not found.', 404);

        const order = { ...orders[index] };
        if (order.status !== 'pending') {
          throw httpError(`Order is already ${order.status}.`, 409);
        }

        // Check the whole order first. If any variant is out of stock, no keys
        // are removed and the owner can deposit stock before approving again.
        const updatedSlots = {};
        const dispatched = [];
        const missing = [];
        for (const item of (Array.isArray(order.items) ? order.items : [])) {
          const slot = `${item.productId}_${item.variantId}`;
          const available = Array.isArray(state.keys && state.keys[slot])
            ? [...state.keys[slot]]
            : [];
          for (let quantity = 0; quantity < item.quantity; quantity++) {
            if (available.length > 0) {
              dispatched.push({
                productName: item.productName,
                variantName: item.variantName,
                key: available.shift()
              });
            } else {
              missing.push(`${item.productName} (${item.variantName})`);
            }
          }
          updatedSlots[slot] = available;
        }

        if (missing.length > 0) {
          throw httpError(
            `Not enough license keys in stock for: ${[...new Set(missing)].join(', ')}. Deposit keys, then approve again.`,
            409
          );
        }

        // Balance orders are paid with stored customer credit. Deduct atomically
        // with the key release so the owner can never dispatch keys without the
        // funds actually being available. Rejected orders charge nothing.
        let balances = state.balances;
        let balanceLedger = state.balanceLedger;
        if (isBalanceGateway({ id: order.gatewayId, name: order.gatewayName })) {
          const email = normalizeEmail(order.email);
          const totalCents = Math.round((Number(order.total) || 0) * 100);
          const available = getBalanceCents(state, email);
          if (available < totalCents) {
            throw httpError(
              `Customer balance is $${moneyFromCents(available).toFixed(2)}, but this order totals $${moneyFromCents(totalCents).toFixed(2)}. Add balance before approving.`,
              409
            );
          }
          const after = available - totalCents;
          balances = { ...(state.balances || {}), [email]: after };
          balanceLedger = [{
            email,
            type: 'charge',
            amount: totalCents,
            balanceAfter: after,
            note: `Order ${order.id}`,
            orderId: order.id,
            createdAt: new Date().toISOString()
          }, ...(state.balanceLedger || [])].slice(0, MAX_BALANCE_LEDGER);
        }

        const fulfilledAt = new Date().toISOString();
        order.status = 'fulfilled';
        order.verifiedAt = fulfilledAt;
        order.delivery = { keys: dispatched, fulfilledAt };
        orders[index] = order;

        result = publicOrder(order);
        return {
          ...state,
          keys: { ...(state.keys || {}), ...updatedSlots },
          balances,
          balanceLedger,
          orders
        };
      });

      return json({ ok: true, order: result });
    }

    if (action === 'reject') {
      const id = text(body.id, 40).toUpperCase();
      let result = null;

      await mutateState((state) => {
        ensureOwner(state, request);
        const orders = Array.isArray(state.orders) ? [...state.orders] : [];
        const index = orders.findIndex(order => order && order.id === id);
        if (index === -1) throw httpError('Order not found.', 404);

        const order = { ...orders[index] };
        if (order.status !== 'pending') {
          throw httpError(`Order is already ${order.status}.`, 409);
        }

        order.status = 'rejected';
        order.verifiedAt = new Date().toISOString();
        order.rejectionReason = text(body.reason, 200) || 'Payment could not be verified.';
        order.delivery = null;
        orders[index] = order;

        // Rejected orders never consumed the owner grant, so make it usable again.
        let grants = sanitizeGrants(state.grants);
        if (order.grantCode) {
          grants = grants.map(grant => grant.usedOrderId === order.id
            ? { ...grant, usedAt: null, usedOrderId: '' }
            : grant);
        }

        result = publicOrder(order);
        return { ...state, orders, grants };
      });

      return json({ ok: true, order: result });
    }

    return fail('Unknown order action.', 400);
  } catch (error) {
    console.error('Order API error:', error);
    return fail(
      error && error.status ? error.message : 'Unable to reach the order service. Try again in a moment.',
      error && error.status ? error.status : 500
    );
  }
}

import {
  centsFromMoney,
  fail,
  getBalanceCents,
  isValidEmail,
  json,
  MAX_BALANCE_CENTS,
  MAX_BALANCE_LEDGER,
  MAX_BALANCES,
  moneyFromCents,
  mutateState,
  normalizeEmail,
  passwordFromRequest,
  readJson,
  readState,
  verifyPassword
} from '../lib/store.js';

function httpError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function text(value, max = 200) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function requireOwner(state, request) {
  if (!state) {
    throw httpError('Store has not been initialized. Log in once from the Owner Console first.', 409);
  }
  if (!verifyPassword(passwordFromRequest(request), state.passwordHash)) {
    throw httpError('Owner session expired. Please log in again.', 401);
  }
}

// Public lookup shows a customer their own credit. Only owner-authenticated
// actions below can ever change a balance.
export async function POST(request) {
  const body = await readJson(request);
  if (!body) return fail('Invalid request body.', 400);

  const action = String(body.action || 'lookup');

  try {
    if (action === 'lookup') {
      const email = normalizeEmail(body.email);
      if (!isValidEmail(email)) {
        return fail('Enter a valid email address to check a balance.', 400);
      }
      const state = await readState();
      return json({ ok: true, email, balance: moneyFromCents(getBalanceCents(state, email)) });
    }

    if (action === 'list') {
      const state = await readState();
      requireOwner(state, request);

      const entries = Object.entries(state.balances || {})
        .map(([email, cents]) => ({ email, balance: moneyFromCents(cents) }))
        .sort((a, b) => a.email.localeCompare(b.email));
      const total = entries.reduce((sum, entry) => sum + entry.balance, 0);

      return json({
        ok: true,
        balances: entries,
        ledger: Array.isArray(state.balanceLedger) ? state.balanceLedger : [],
        total: Math.round(total * 100) / 100
      });
    }

    if (action === 'credit' || action === 'set') {
      const email = normalizeEmail(body.email);
      if (!isValidEmail(email)) {
        return fail('Enter a valid customer email address.', 400);
      }

      const cents = centsFromMoney(body.amount, action === 'set');
      const note = text(body.note, 200);
      let result = null;

      await mutateState((current) => {
        requireOwner(current, request);

        const balances = { ...(current.balances || {}) };
        if (action === 'credit' && !(email in balances) && Object.keys(balances).length >= MAX_BALANCES) {
          throw httpError('The balance ledger is full. Contact support before adding more customers.', 400);
        }

        const before = balances[email] || 0;
        const after = action === 'set' ? cents : before + cents;
        if (after > MAX_BALANCE_CENTS) {
          throw httpError(
            `This customer's balance cannot exceed $${(MAX_BALANCE_CENTS / 100).toFixed(2)}.`,
            400
          );
        }
        balances[email] = after;

        const entry = {
          email,
          type: action === 'set' ? 'set' : 'credit',
          amount: cents,
          balanceAfter: after,
          note,
          orderId: '',
          createdAt: new Date().toISOString()
        };
        const ledger = [entry, ...(current.balanceLedger || [])].slice(0, MAX_BALANCE_LEDGER);

        result = { before, after, entry };
        return { ...current, balances, balanceLedger: ledger };
      });

      return json({
        ok: true,
        email,
        before: moneyFromCents(result.before),
        after: moneyFromCents(result.after),
        balance: moneyFromCents(result.after)
      });
    }

    return fail('Unknown balance action.', 400);
  } catch (error) {
    console.error('Balance API error:', error);
    return fail(
      error && error.status ? error.message : 'Unable to reach the balance service. Try again in a moment.',
      error && error.status ? error.status : 500
    );
  }
}

import {
  bootstrapPasswordRecord,
  fail,
  hashPassword,
  isEmailAllowed,
  isValidEmail,
  json,
  makeGrantCode,
  MAX_GRANTS,
  mutateState,
  normalizeEmail,
  ownerPayload,
  passwordFromRequest,
  readJson,
  readState,
  sanitizeGrants,
  verifyPassword,
  writeState
} from '../lib/store.js';

export async function POST(request) {
  if (request.method !== 'POST') {
    return fail('Method not allowed', 405);
  }

  const body = await readJson(request);
  if (!body) return fail('Invalid request body.', 400);

  const action = String(body.action || '');

  try {
    if (action === 'login') {
      if (!isEmailAllowed(body.email)) {
        return fail('Access denied. That is not the registered owner account.', 403);
      }

      const password = String(body.password || '');
      let state = await readState();

      if (!state) {
        const seed = bootstrapPasswordRecord();
        if (!verifyPassword(password, seed)) {
          return fail('Incorrect password. Please verify master password and try again.', 401);
        }

        state = {
          products: Array.isArray(body.defaults?.products) ? body.defaults.products : [],
          payments: Array.isArray(body.defaults?.payments) ? body.defaults.payments : [],
          keys: body.defaults?.keys && typeof body.defaults.keys === 'object' ? body.defaults.keys : {},
          passwordHash: seed
        };
        state = await writeState(state);
      } else if (!verifyPassword(password, state.passwordHash)) {
        return fail('Incorrect password. Please verify master password and try again.', 401);
      }

      return json(ownerPayload(state));
    }

    const password = passwordFromRequest(request);
    let state = await readState();

    if (!state) {
      return fail('Store has not been initialized. Log in once from the Owner Console first.', 409);
    }
    if (!verifyPassword(password, state.passwordHash)) {
      return fail('Owner session expired. Please log in again.', 401);
    }

    if (action === 'get') {
      return json(ownerPayload(state));
    }

    if (action === 'save') {
      if (!Array.isArray(body.products) || !Array.isArray(body.payments)) {
        return fail('Invalid store payload.', 400);
      }
      if (!body.keys || typeof body.keys !== 'object' || Array.isArray(body.keys)) {
        return fail('Invalid key inventory.', 400);
      }

      state = await mutateState((current) => ({
        ...current,
        products: body.products,
        payments: body.payments,
        keys: body.keys
      }));

      return json(ownerPayload(state));
    }

    if (action === 'changePassword') {
      const newPassword = String(body.newPassword || '');
      if (newPassword.length < 6) {
        return fail('New password must be at least 6 characters long.', 400);
      }

      state = await mutateState((current) => ({
        ...current,
        passwordHash: hashPassword(newPassword)
      }));

      return json(ownerPayload(state));
    }

    if (action === 'grant') {
      const email = normalizeEmail(body.email);
      if (!isValidEmail(email)) {
        return fail('Enter a valid customer email address.', 400);
      }
      const percent = Math.round(Number(body.percent));
      if (!Number.isFinite(percent) || percent < 1 || percent > 100) {
        return fail('The discount must be between 1% and 100%.', 400);
      }
      const note = String(body.note || '').trim().slice(0, 200);
      const days = Number(body.expiresInDays);
      const expiresAt = Number.isFinite(days) && days > 0
        ? new Date(Date.now() + Math.min(days, 365) * 86400000).toISOString()
        : null;

      let grant = null;
      state = await mutateState((current) => {
        const grants = sanitizeGrants(current.grants);
        if (grants.length >= MAX_GRANTS) {
          const error = new Error('The grant list is full. Revoke or delete older grants before adding more.');
          error.status = 409;
          throw error;
        }
        grant = {
          code: makeGrantCode(grants),
          email,
          percent,
          note,
          createdAt: new Date().toISOString(),
          expiresAt,
          usedAt: null,
          usedOrderId: '',
          revokedAt: null
        };
        return { ...current, grants: [grant, ...grants].slice(0, MAX_GRANTS) };
      });

      return json({ ok: true, grant, ...ownerPayload(state) });
    }

    if (action === 'revokeGrant') {
      const code = String(body.code || '').trim().toUpperCase();
      if (!code) return fail('Choose a grant to revoke.', 400);

      let found = false;
      state = await mutateState((current) => {
        const grants = sanitizeGrants(current.grants).map(grant => {
          if (grant.code !== code) return grant;
          found = true;
          // A used grant stays used; revoking only blocks future redemption.
          if (grant.usedAt) return grant;
          return { ...grant, revokedAt: grant.revokedAt || new Date().toISOString() };
        });
        return { ...current, grants };
      });

      if (!found) return fail('That grant code was not found.', 404);
      return json({ ok: true, ...ownerPayload(state) });
    }

    return fail('Unknown action.', 400);
  } catch (error) {
    console.error('Owner API error:', error);
    return fail(
      error && error.status ? error.message : 'Unable to reach the shared store. Try again in a moment.',
      error && error.status ? error.status : 500
    );
  }
}

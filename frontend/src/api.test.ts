import { describe, expect, it, vi } from 'vitest';
import * as api from './api';
import { ApiError } from './api';
import { errorResponse, jsonResponse, mockFetch } from './test/utils';

describe('api client', () => {
  it('sends the stored token as a Bearer header', async () => {
    sessionStorage.setItem('clm-token', 'abc123');
    const fetch = mockFetch({ 'GET /api/contracts': () => jsonResponse([]) });

    await api.listContracts({ status: 'DRAFT', limit: 10 });

    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/contracts\?status=DRAFT&limit=10$/);
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer abc123');
    expect(init?.credentials).toBeUndefined();
  });

  it('sends no Authorization header when signed out', async () => {
    const fetch = mockFetch({ 'GET /api/suppliers': () => jsonResponse([]) });

    await api.listSuppliers();

    expect(new Headers(fetch.mock.calls[0][1]?.headers).has('Authorization')).toBe(false);
  });

  it('throws ApiError with status, code and message from the { error } body', async () => {
    sessionStorage.setItem('clm-token', 't');
    mockFetch({
      'POST /api/contracts/c1/submit': () =>
        errorResponse(409, 'NO_DOCUMENT', 'Upload a document before submitting'),
    });

    const err = await api.submitContract('c1').catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: 'NO_DOCUMENT', message: 'Upload a document before submitting' });
  });

  it('on 401 clears the token, flags the session as expired and calls the unauthorized handler', async () => {
    sessionStorage.setItem('clm-token', 'stale');
    const handler = vi.fn();
    const restore = api.setUnauthorizedHandler(handler);
    mockFetch({
      'GET /api/me': () => errorResponse(401, 'TOKEN_EXPIRED', 'Your session has expired; sign in again'),
    });

    const err = await api.getMe().catch((e: unknown) => e);
    restore();

    expect(err).toMatchObject({ status: 401, code: 'TOKEN_EXPIRED' });
    expect(sessionStorage.getItem('clm-token')).toBeNull();
    expect(sessionStorage.getItem(api.SESSION_EXPIRED_KEY)).toBe('1');
    expect(handler).toHaveBeenCalledOnce();
  });

  it('does not treat a failed login (401 without a token) as an expired session', async () => {
    const handler = vi.fn();
    const restore = api.setUnauthorizedHandler(handler);
    mockFetch({ 'POST /api/auth/login': () => errorResponse(401, 'INVALID_LOGIN', 'No user with that email') });

    const err = await api.login('nobody@x.test').catch((e: unknown) => e);
    restore();

    expect(err).toMatchObject({ status: 401, code: 'INVALID_LOGIN', message: 'No user with that email' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('throws ApiError status 0 when the server is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    const err = await api.listSuppliers().catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 0, message: "Can't reach the server" });
  });

  it('builds the login path with ?next= for the current page', () => {
    expect(api.loginPathFor('/contracts/42', '?tab=docs')).toBe('/login?next=%2Fcontracts%2F42%3Ftab%3Ddocs');
    expect(api.loginPathFor('/')).toBe('/login');
    expect(api.loginPathFor('/login', '?next=%2Faudit')).toBe('/login');
  });
});

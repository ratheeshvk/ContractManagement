import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import { AuthProvider } from '../auth/AuthProvider';
import { ToastProvider } from '../components/Toast';
import { AppRoutes } from '../router';
import type { Role, User } from '../type';

export const USERS: Record<Role, User> = {
  REQUESTER: { id: 'u1', name: 'Arun Kumar', email: 'requester1@northstar.test', role: 'REQUESTER' },
  PROCUREMENT: { id: 'u3', name: 'Dana Lee', email: 'procurement@northstar.test', role: 'PROCUREMENT' },
  LEGAL: { id: 'u4', name: 'Ravi Kumar', email: 'legal@northstar.test', role: 'LEGAL' },
  FINANCE: { id: 'u5', name: 'Maria Chen', email: 'finance@northstar.test', role: 'FINANCE' },
  AUDITOR: { id: 'u6', name: 'Sam Wilson', email: 'auditor@northstar.test', role: 'AUDITOR' },
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse({ error: { code, message, status } }, status);
}

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;

/** Stubs global fetch. `routes` maps "METHOD /path" to a handler; anything else is a 404. */
export function mockFetch(routes: Record<string, Handler>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const key = `${init.method ?? 'GET'} ${url.pathname}`;
    const handler = routes[key];
    return handler ? handler(url.toString(), init) : errorResponse(404, 'NOT_FOUND', `No mock for ${key}`);
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

/** Signs the given user in: stores a token and answers GET /api/me with them. */
export function signedInAs(role: Role, extra: Record<string, Handler> = {}) {
  sessionStorage.setItem('clm-token', `token-${role}`);
  return mockFetch({
    'GET /api/me': () => jsonResponse(USERS[role]),
    'GET /api/notifications': () => jsonResponse([]),
    ...extra,
  });
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

export function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <ToastProvider>
          <AppRoutes />
          <LocationProbe />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

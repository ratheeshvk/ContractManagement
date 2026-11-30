import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Role } from '../type';
import { errorResponse, jsonResponse, mockFetch, renderApp, USERS } from '../test/utils';

const location = () => screen.getByTestId('location').textContent;

function loginApi() {
  return mockFetch({
    'POST /api/auth/login': (_url, init) => {
      const { email } = JSON.parse(String(init.body)) as { email: string };
      const user = Object.values(USERS).find((u) => u.email === email);
      return user
        ? jsonResponse({ access_token: `token-${user.role}`, token_type: 'bearer', user })
        : errorResponse(401, 'INVALID_LOGIN', 'No user with that email');
    },
    'GET /api/me': () => jsonResponse(USERS.REQUESTER),
  });
}

describe('LoginPage', () => {
  it.each([
    ['Arun Kumar', 'REQUESTER', '/contracts'],
    ['Dana Lee', 'PROCUREMENT', '/approvals'],
    ['Ravi Kumar', 'LEGAL', '/approvals'],
    ['Maria Chen', 'FINANCE', '/approvals'],
    ['Sam Wilson', 'AUDITOR', '/audit'],
  ] as [string, Role, string][])('picking %s calls login, stores the token and lands on %s home', async (name, role, home) => {
    const fetch = loginApi();
    renderApp('/login');

    await userEvent.click(await screen.findByRole('button', { name: new RegExp(name) }));

    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(location()).toBe(home);
    expect(sessionStorage.getItem('clm-token')).toBe(`token-${role}`);
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/auth\/login$/);
    expect(init?.method).toBe('POST');
  });

  it('typing a seeded email signs in', async () => {
    loginApi();
    renderApp('/login');

    await userEvent.type(await screen.findByLabelText(/sign in with email/i), 'auditor@northstar.test');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await screen.findByRole('navigation', { name: 'Main' });
    expect(location()).toBe('/audit');
  });

  it('a ?next= URL wins over the role home', async () => {
    loginApi();
    renderApp('/login?next=%2Fcontracts%2Fabc-123');

    await userEvent.click(await screen.findByRole('button', { name: /Dana Lee/ }));

    await screen.findByRole('navigation', { name: 'Main' });
    expect(location()).toBe('/contracts/abc-123');
  });

  it('ignores an off-site ?next=', async () => {
    loginApi();
    renderApp('/login?next=%2F%2Fevil.example');

    await userEvent.click(await screen.findByRole('button', { name: /Arun Kumar/ }));

    await screen.findByRole('navigation', { name: 'Main' });
    expect(location()).toBe('/contracts');
  });

  it('an unknown email shows the API message under the field and stays on the page', async () => {
    loginApi();
    renderApp('/login');

    const input = await screen.findByLabelText(/sign in with email/i);
    await userEvent.type(input, 'nobody@northstar.test');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('No user with that email')).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(location()).toBe('/login');
    expect(sessionStorage.getItem('clm-token')).toBeNull();
  });

  it('Sign out clears the token and returns to /login', async () => {
    loginApi();
    renderApp('/login');
    await userEvent.click(await screen.findByRole('button', { name: /Arun Kumar/ }));

    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { name: 'Sign in as…' })).toBeInTheDocument();
    expect(location()).toBe('/login');
    expect(sessionStorage.getItem('clm-token')).toBeNull();
  });

  it('a reload with a valid token stays signed in', async () => {
    sessionStorage.setItem('clm-token', 'token-REQUESTER');
    const fetch = loginApi();
    renderApp('/contracts');

    expect(await screen.findByTestId('user-chip')).toHaveTextContent('Arun Kumar · Requester');
    expect(location()).toBe('/contracts');
    expect(fetch.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual(['/api/me']);
  });
});

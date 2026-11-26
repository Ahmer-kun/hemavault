import { expect, type APIResponse, type Page } from '@playwright/test';
import { e2ePassword } from './fixtures';

const API_BASE = 'http://localhost:3000';

export async function signIn(page: Page, email: string, from?: string): Promise<void> {
  await page.goto(from ? `/sign-in?from=${encodeURIComponent(from)}` : '/sign-in');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(e2ePassword());
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).not.toHaveURL(/\/sign-in/);
}

export async function signOut(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in/);
}

export async function expectNoBrowserStorage(page: Page): Promise<void> {
  const keys = await page.evaluate(() => ({
    local: Object.keys(window.localStorage),
    session: Object.keys(window.sessionStorage),
  }));
  expect(keys.local).toEqual([]);
  expect(keys.session).toEqual([]);
}

export async function expectSessionCookies(page: Page): Promise<void> {
  const cookies = await page.context().cookies();
  const session = cookies.find((cookie) => cookie.name === 'blood_ops_session');
  const csrf = cookies.find((cookie) => cookie.name === 'blood_ops_csrf');
  expect(session, 'HTTP-only session cookie').toBeDefined();
  expect(session?.httpOnly).toBe(true);
  expect(csrf, 'readable CSRF transport cookie').toBeDefined();
  expect(csrf?.httpOnly).toBe(false);
}

export async function csrfToken(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  const token = cookies.find((cookie) => cookie.name === 'blood_ops_csrf')?.value;
  if (!token) throw new Error('CSRF transport cookie is missing');
  return token;
}

export async function apiGet(page: Page, path: string): Promise<APIResponse> {
  return page.request.get(`${API_BASE}/api/v1${path}`);
}

export async function apiMutate(
  page: Page,
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  data?: unknown,
): Promise<APIResponse> {
  return page.request.fetch(`${API_BASE}/api/v1${path}`, {
    method,
    headers: { 'X-CSRF-Token': await csrfToken(page) },
    data,
  });
}

export async function apiJson<T>(response: APIResponse): Promise<T> {
  const payload = (await response.json()) as { data: T };
  return payload.data;
}

/** Public endpoints do not need the double-submit CSRF transport header. */
export async function apiPublicPost(page: Page, path: string, data: unknown): Promise<APIResponse> {
  return page.request.post(`${API_BASE}/api/v1${path}`, { data });
}

/** Deliberately omits CSRF so terminal security tests can prove the guard fails closed. */
export async function apiPostWithoutCsrf(
  page: Page,
  path: string,
  data?: unknown,
): Promise<APIResponse> {
  return page.request.post(`${API_BASE}/api/v1${path}`, { data });
}

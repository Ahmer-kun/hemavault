import { apiFetch, setCsrfToken } from './client';
import type { MeView, SessionUser } from './types';

export interface LoginResponse {
  user: SessionUser;
  csrfToken: string;
  expiresAt: string;
  rotated: boolean;
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  const result = await apiFetch<LoginResponse>('/auth/login', {
    method: 'POST',
    body: { email, password },
    suppressAuthEvent: true,
  });
  setCsrfToken(result.csrfToken);
  return result;
}

export async function register(email: string, password: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/register', {
    method: 'POST',
    body: { email, password },
    suppressAuthEvent: true,
  });
}

export async function verifyEmail(token: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/verify-email', {
    method: 'POST',
    body: { token },
    suppressAuthEvent: true,
  });
}

export async function forgotPassword(email: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: { email },
    suppressAuthEvent: true,
  });
}

export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: { token, newPassword },
    suppressAuthEvent: true,
  });
}

export async function fetchMe(): Promise<MeView> {
  return apiFetch<MeView>('/users/me', { suppressAuthEvent: true });
}

export async function fetchSessionUser(): Promise<{ user: SessionUser }> {
  return apiFetch<{ user: SessionUser }>('/auth/me', { suppressAuthEvent: true });
}

export async function logout(): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/logout', { method: 'POST', suppressAuthEvent: true });
}

export async function logoutAll(): Promise<{ message: string }> {
  return apiFetch<{ message: string }>('/auth/logout-all', {
    method: 'DELETE',
    suppressAuthEvent: true,
  });
}

export async function updateProfile(name: string): Promise<MeView> {
  return apiFetch<MeView>('/users/me', { method: 'PATCH', body: { name } });
}

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React, { useContext } from 'react';
import { AuthProvider, AuthContext } from '../context/AuthContext';
import { AuthConfig } from '../types';

const TestComponent = () => {
  const auth = useContext(AuthContext);
  return (
    <div>
      <div data-testid="loading">{auth?.IsLoading ? 'Loading' : 'Ready'}</div>
      <div data-testid="user">{auth?.User ? auth.User.UserName : 'Guest'}</div>
    </div>
  );
};

describe('AuthProvider', () => {
  const config: AuthConfig = {
    authUrl: '/auth',
    apiUrl: '/api',
  };

  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn();
  });

  it('should start in loading state and then be ready', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: false, // refresh fails
      status: 401,
      text: async () => '',
    });

    render(
      <AuthProvider {...config}>
        <TestComponent />
      </AuthProvider>
    );

    expect(screen.getByTestId('loading').textContent).toBe('Loading');

    await waitFor(() => {
      expect(screen.getByTestId('loading').textContent).toBe('Ready');
    });
  });

  it('should load user if refresh succeeds', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        Success: true,
        AccessToken: 'fake-token',
        User: { Id: '1', UserName: 'testuser' },
      }),
      text: async () => JSON.stringify({
        Success: true,
        AccessToken: 'fake-token',
        User: { Id: '1', UserName: 'testuser' },
      }),
    });

    render(
      <AuthProvider {...config}>
        <TestComponent />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('user').textContent).toBe('testuser');
    });
  });
});

describe('AuthProvider deviceLogin/forgetDevice', () => {
  const config: AuthConfig = {
    authUrl: '/auth',
    apiUrl: '/api',
  };

  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn();
  });

  it('deviceLogin posts to /device/login and applies the returned session', async () => {
    (global.fetch as any)
      .mockResolvedValueOnce({ ok: false, status: 401, text: async () => '' }) // initial checkAuth
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ Success: true, AccessToken: 'new-at', DeviceToken: 'new-dt', User: { Id: '1', UserName: 'remembered' } }),
        text: async () => JSON.stringify({ Success: true, AccessToken: 'new-at', DeviceToken: 'new-dt', User: { Id: '1', UserName: 'remembered' } }),
      });

    let ctx: any;
    const Capture = () => { ctx = useContext(AuthContext); return null; };

    render(
      <AuthProvider {...config}>
        <Capture />
      </AuthProvider>
    );

    await waitFor(() => expect(ctx?.IsLoading).toBe(false));

    const result = await ctx.deviceLogin('old-dt');

    expect(result.Success).toBe(true);
    expect(result.DeviceToken).toBe('new-dt');
    await waitFor(() => expect(ctx.User?.UserName).toBe('remembered'));
  });

  it('forgetDevice posts to /device/forget', async () => {
    (global.fetch as any)
      .mockResolvedValueOnce({ ok: false, status: 401, text: async () => '' })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}), text: async () => '{}' });

    let ctx: any;
    const Capture = () => { ctx = useContext(AuthContext); return null; };

    render(
      <AuthProvider {...config}>
        <Capture />
      </AuthProvider>
    );

    await waitFor(() => expect(ctx?.IsLoading).toBe(false));

    await ctx.forgetDevice('old-dt');

    const calls = (global.fetch as any).mock.calls;
    const lastCall = calls[calls.length - 1];
    expect(lastCall[0]).toBe('/auth/device/forget');
  });
});

describe('AuthProvider context value memoization', () => {
  const config: AuthConfig = {
    authUrl: '/auth',
    apiUrl: '/api',
  };

  beforeEach(() => {
    vi.resetAllMocks();
    global.fetch = vi.fn();
  });

  // Regression test for: AuthContext.Provider's value used to be a bare
  // inline object rebuilt (with fresh function closures) on every render,
  // forcing every consumer to work around unstable `fetch`/`login`/etc.
  // references themselves. See AuthContext.tsx useMemo/useCallback wrapping.
  it('keeps context value function references stable across an unrelated re-render', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => '',
    });

    let ctx: any;
    const Capture = () => { ctx = useContext(AuthContext); return null; };

    const { rerender } = render(
      <AuthProvider {...config}>
        <Capture />
      </AuthProvider>
    );

    await waitFor(() => expect(ctx?.IsLoading).toBe(false));

    const before = {
      fetch: ctx.fetch,
      login: ctx.login,
      logout: ctx.logout,
      checkAuth: ctx.checkAuth,
      setUser: ctx.setUser,
      setAccessToken: ctx.setAccessToken,
    };

    // Re-render the same AuthProvider instance with nothing about auth
    // state changed — simulates an unrelated parent/sibling re-render.
    rerender(
      <AuthProvider {...config}>
        <Capture />
      </AuthProvider>
    );

    expect(ctx.fetch).toBe(before.fetch);
    expect(ctx.login).toBe(before.login);
    expect(ctx.logout).toBe(before.logout);
    expect(ctx.checkAuth).toBe(before.checkAuth);
    expect(ctx.setUser).toBe(before.setUser);
    expect(ctx.setAccessToken).toBe(before.setAccessToken);
  });
});

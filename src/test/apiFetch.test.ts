import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiFetch, refreshSession } from '../lib/apiFetch';

describe('apiFetch', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('should call fetch with correct URL and headers', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ Success: true }),
      text: async () => JSON.stringify({ Success: true }),
    });

    const result = await apiFetch('/test', { apiUrl: 'https://api.example.com' });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.example.com/test',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
        }),
      })
    );
    expect(result).toEqual({ Success: true });
  });

  it('should throw error on non-ok response', async () => {
    (global.fetch as any).mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ ErrorMessage: 'Bad Request' }),
    });

    await expect(apiFetch('/test')).rejects.toThrow('Bad Request');
  });
});

describe('refreshSession cross-tab lock', () => {
  const authUrl = 'https://auth.example.com/auth';

  beforeEach(() => {
    vi.resetAllMocks();
    (global.fetch as any).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ AccessToken: 'new-token-123' }),
    });
  });

  it('releases localStorage lock after successful refresh', async () => {
    const result = await refreshSession(authUrl);
    const lockKey = `auth_refresh_lock_${authUrl.trim().toLowerCase()}`;
    expect(localStorage.getItem(lockKey)).toBeNull();
    expect(result?.AccessToken).toBe('new-token-123');
  });

  it('receives broadcast token instead of making own refresh when another tab holds lock', async () => {
    const lockKey = `auth_refresh_lock_${authUrl.trim().toLowerCase()}`;
    localStorage.setItem(lockKey, JSON.stringify({ lockedAt: Date.now() }));

    // Note: do not use vi.useFakeTimers() in this test — the 50ms setTimeout
    // must fire in real time for the BroadcastChannel mock to deliver the message.
    setTimeout(() => {
      const bc = new (global as any).BroadcastChannel('auth_refresh');
      bc.postMessage({ type: 'token-refreshed', authUrl, token: 'broadcast-token' });
      bc.close();
    }, 50);

    const result = await refreshSession(authUrl);

    expect(result?.AccessToken).toBe('broadcast-token');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('falls through to own refresh when stale lock is detected', async () => {
    const lockKey = `auth_refresh_lock_${authUrl.trim().toLowerCase()}`;
    // Set stale lock (6s ago — beyond 5s TTL)
    localStorage.setItem(lockKey, JSON.stringify({ lockedAt: Date.now() - 6000 }));

    const result = await refreshSession(authUrl);

    expect(global.fetch).toHaveBeenCalled();
    expect(result?.AccessToken).toBe('new-token-123');
  });

  it('broadcasts new token to other tabs after successful refresh', async () => {
    const received: string[] = [];
    const listener = new (global as any).BroadcastChannel('auth_refresh');
    listener.onmessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; token?: string };
      if (data?.type === 'token-refreshed') received.push(data.token!);
    };

    await refreshSession(authUrl);

    listener.close();
    expect(received).toContain('new-token-123');
  });
});

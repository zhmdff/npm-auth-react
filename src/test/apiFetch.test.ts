import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiFetch } from '../lib/apiFetch';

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

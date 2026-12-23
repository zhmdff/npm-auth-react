import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { useContext } from 'react';
import { AuthProvider, AuthContext } from '../context/AuthContext';
import { ConfirmSocialLink } from '../components/ConfirmSocialLink';
import { useAdmin } from '../hooks/useAdmin';
import { takeCallbackTokens } from '../lib/utils';

const answer = (body: unknown, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
  text: async () => JSON.stringify(body),
});

let ctx: any;
const Capture = () => { ctx = useContext(AuthContext); return null; };

/** Renders with the given session and answers every later request with `body`. */
async function renderWith(session: unknown, body: unknown, children?: React.ReactNode) {
  (global.fetch as any)
    .mockResolvedValueOnce(session ? answer(session) : answer({}, 401))
    .mockResolvedValue(answer(body));
  render(<AuthProvider authUrl="/auth" apiUrl="/api"><Capture />{children}</AuthProvider>);
  await waitFor(() => expect(ctx?.IsLoading).toBe(false));
}

const lastRequest = () => {
  const [url, init] = (global.fetch as any).mock.calls.at(-1);
  return { url, body: init.body && JSON.parse(init.body), auth: init.headers.Authorization };
};

beforeEach(() => {
  vi.resetAllMocks();
  global.fetch = vi.fn();
  window.history.replaceState(null, '', '/');
});

describe('takeCallbackTokens', () => {
  it('returns the link token and removes it from the address bar', () => {
    window.history.replaceState({ key: 1 }, '', '/login?error=link_required&provider=Google#link_token=abc&email=a%2Bb%40example.com');

    expect(takeCallbackTokens()).toEqual({ Provider: 'Google', LinkToken: 'abc', Email: 'a+b@example.com' });
    expect(window.location.href).not.toContain('abc');
    expect(window.location.pathname + window.location.search).toBe('/login?error=link_required&provider=Google');
    expect(window.history.state).toEqual({ key: 1 });
    expect(takeCallbackTokens()).toBeNull();
  });

  it('returns the MFA token', () => {
    window.history.replaceState(null, '', '/login?error=mfa_required#mfa_token=xyz');
    expect(takeCallbackTokens()).toEqual({ MfaToken: 'xyz' });
    expect(window.location.hash).toBe('');
  });

  it("leaves the app's own hash alone", () => {
    window.history.replaceState(null, '', '/docs#install');
    expect(takeCallbackTokens()).toBeNull();
    expect(window.location.hash).toBe('#install');
  });
});

describe('ConfirmSocialLink', () => {
  const submit = async (body: unknown) => {
    const onSuccess = vi.fn();
    const onRequiresTwoFactor = vi.fn();
    await renderWith(null, body, (
      <ConfirmSocialLink provider="Google" linkToken="link-1" email="a@example.com" onSuccess={onSuccess} onRequiresTwoFactor={onRequiresTwoFactor} />
    ));
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByText('Confirm & Link'));
    await waitFor(() => expect(screen.getByText('Confirm & Link')).not.toBeDisabled());
    return { onSuccess, onRequiresTwoFactor };
  };

  it('sends only the link token and the password, then logs in', async () => {
    const { onSuccess, onRequiresTwoFactor } = await submit({ Success: true, AccessToken: 'at', User: { Id: '1' } });

    expect(lastRequest()).toMatchObject({ url: '/auth/confirm-link', body: { LinkToken: 'link-1', Password: 'secret' } });
    expect(Object.keys(lastRequest().body)).toHaveLength(2);
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(onRequiresTwoFactor).not.toHaveBeenCalled();
  });

  it('asks for the 2FA code instead of reporting success', async () => {
    const { onSuccess, onRequiresTwoFactor } = await submit({ Success: true, RequiresTwoFactor: true, MfaToken: 'mfa-1' });

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onRequiresTwoFactor).toHaveBeenCalledWith('mfa-1');
    expect(ctx.User).toBeNull();
  });
});

describe('MFA', () => {
  const session = { Success: true, AccessToken: 'at', User: { Id: '1', TwoFactorEnabled: false } };

  it('verifyMfa sends the MfaToken and applies the session', async () => {
    await renderWith(null, session);
    await ctx.verifyMfa({ MfaToken: 'mfa-1', Code: '123456' });

    expect(lastRequest()).toMatchObject({ url: '/auth/mfa/verify', body: { MfaToken: 'mfa-1', Code: '123456' } });
    await waitFor(() => expect(ctx.User?.Id).toBe('1'));
  });

  it('setupMfa and enableMfa call the auth server as the logged-in user', async () => {
    await renderWith(session, { Success: true });

    await ctx.setupMfa();
    expect(lastRequest()).toMatchObject({ url: '/auth/mfa/setup', auth: 'Bearer at' });

    await ctx.enableMfa('123456');
    expect(lastRequest()).toMatchObject({ url: '/auth/mfa/enable', body: { Code: '123456' }, auth: 'Bearer at' });
    await waitFor(() => expect(ctx.User?.TwoFactorEnabled).toBe(true));
  });

  it('disableMfa sends the code and updates the user', async () => {
    await renderWith({ ...session, User: { Id: '1', TwoFactorEnabled: true } }, { Success: true });

    await ctx.disableMfa('123456');
    expect(lastRequest()).toMatchObject({ url: '/auth/mfa/disable', body: { Code: '123456' }, auth: 'Bearer at' });
    await waitFor(() => expect(ctx.User?.TwoFactorEnabled).toBe(false));
  });

  it('disableUserMfa calls the admin route', async () => {
    let admin: any;
    const Admin = () => { admin = useAdmin(); return null; };
    await renderWith(session, { Success: true }, <Admin />);

    await admin.disableUserMfa('u1');
    expect(lastRequest()).toMatchObject({ url: '/api/admin/users/u1/mfa', auth: 'Bearer at' });
    expect((global.fetch as any).mock.calls.at(-1)[1].method).toBe('DELETE');
  });

  it('enableMfa reports a wrong code and leaves 2FA off', async () => {
    await renderWith(session, { Success: false, ErrorMessage: 'Invalid code' });

    expect(await ctx.enableMfa('000000')).toMatchObject({ Success: false, ErrorMessage: 'Invalid code' });
    expect(ctx.User?.TwoFactorEnabled).toBe(false);
  });
});

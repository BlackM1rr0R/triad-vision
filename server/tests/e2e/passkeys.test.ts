import { beforeEach, describe, expect, it } from 'vitest';
import { anon, ORIGIN, sessionAgent } from '../helpers/api';
import { prisma } from '../helpers/db';
import { createUser, TEST_PASSWORD } from '../helpers/factories';
import { authenticator, b64u } from '../helpers/webauthn';
import { resetPasskeyState } from '../../src/lib/passkeys/index.js';
import { resetLoginGuard } from '../../src/lib/loginGuard.js';

/**
 * Passkeys (routes/passkeys.ts, lib/passkeys): who may call the option / verify endpoints, password asked again for
 * registration and removal, a full registration + sign-in with a software authenticator, and the staff 2FA gate:
 * a passkey session counts as MFA, a password-only session of the same staff member does not.
 */

beforeEach(() => {
  resetPasskeyState();
  resetLoginGuard();
});

const register = async (agent: ReturnType<typeof sessionAgent>, a: ReturnType<typeof authenticator>, name = 'Telefon') => {
  const opt = await agent.post('/api/auth/passkeys/register/options').send({ password: TEST_PASSWORD }).expect(200);
  return agent.post('/api/auth/passkeys/register/verify').send({ token: opt.body.token, response: a.register(opt.body.options.challenge), name });
};

const signIn = async (a: ReturnType<typeof authenticator>, userId: string) => {
  const opt = await anon().post('/api/auth/passkeys/login/options').set('Origin', ORIGIN).expect(200);
  return anon()
    .post('/api/auth/passkeys/login/verify')
    .set('Origin', ORIGIN)
    .send({ token: opt.body.token, response: a.sign(opt.body.options.challenge, { userHandle: b64u(Buffer.from(userId)) }) });
};

describe('passkey endpoints access', () => {
  it('registration needs a session and the password again; sign-in options are public', async () => {
    await anon().get('/api/auth/passkeys').expect(401);
    await anon().post('/api/auth/passkeys/register/options').set('Origin', ORIGIN).send({ password: TEST_PASSWORD }).expect(401);
    await anon().post('/api/auth/passkeys/register/verify').set('Origin', ORIGIN).send({}).expect(401);
    const opt = await anon().post('/api/auth/passkeys/login/options').set('Origin', ORIGIN).expect(200);
    expect(opt.body.options).toMatchObject({ rpId: 'localhost', userVerification: 'required' });
    expect(typeof opt.body.token).toBe('string');
    // garbage assertion / token
    await anon().post('/api/auth/passkeys/login/verify').set('Origin', ORIGIN).send({ token: 'x'.repeat(40), response: { id: 'a', rawId: 'a', type: 'public-key', response: {} } }).expect(401);

    const c = await createUser({ role: 'CLIENT' });
    const agent = sessionAgent(c.token);
    const wrong = await agent.post('/api/auth/passkeys/register/options').send({ password: 'wrong-password-1' }).expect(400);
    expect(wrong.body.error).toBe('WRONG_PASSWORD');
    expect(await prisma.auditLog.count({ where: { action: 'PASSKEY_REGISTER_FAILED' } })).toBe(1);
  });
});

describe('passkey registration and sign-in', () => {
  it('client: register, list (no key material), sign in without password, remove with password', async () => {
    const c = await createUser({ role: 'CLIENT', firstName: 'Aysel' });
    const agent = sessionAgent(c.token);
    const a = authenticator();
    const reg = await register(agent, a);
    expect(reg.status).toBe(201);
    expect(reg.body.passkey).toMatchObject({ name: 'Telefon', transports: ['internal', 'hybrid'] });
    const list = await agent.get('/api/auth/passkeys').expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(JSON.stringify(list.body)).not.toMatch(/publicKey|credentialId/);

    const login = await signIn(a, c.user.id);
    expect(login.status).toBe(200);
    expect(login.body.user).toMatchObject({ id: c.user.id, passkeySession: true });
    expect(login.headers['set-cookie']?.[0]).toMatch(/tv_session=/);
    const session = await prisma.session.findFirstOrThrow({ where: { userId: c.user.id, authMethod: 'passkey' } });
    expect(session.authMethod).toBe('passkey');
    expect(await prisma.auditLog.count({ where: { action: 'LOGIN_PASSKEY' } })).toBe(1);

    await agent.delete(`/api/auth/passkeys/${list.body.items[0].id}`).send({ password: 'nope-nope-1' }).expect(400);
    await agent.delete(`/api/auth/passkeys/${list.body.items[0].id}`).send({ password: TEST_PASSWORD }).expect(200);
    expect(await prisma.passkeyCredential.count()).toBe(0);
    expect((await signIn(a, c.user.id)).status).toBe(401);
  });

  it('another account cannot rename or remove my passkey', async () => {
    const me = await createUser({ role: 'CLIENT' });
    const other = await createUser({ role: 'CLIENT' });
    await register(sessionAgent(me.token), authenticator());
    const pk = await prisma.passkeyCredential.findFirstOrThrow();
    await sessionAgent(other.token).patch(`/api/auth/passkeys/${pk.id}`).send({ name: 'mine' }).expect(404);
    await sessionAgent(other.token).delete(`/api/auth/passkeys/${pk.id}`).send({ password: TEST_PASSWORD }).expect(404);
  });

  it('staff: a passkey session satisfies the 2FA gate, a password session without TOTP does not; inactive accounts are refused', async () => {
    const s = await createUser({ role: 'STAFF', twoFactor: false });
    const pwdAgent = sessionAgent(s.token);
    expect((await pwdAgent.get('/api/admin/dashboard').expect(403)).body.error).toBe('TWO_FACTOR_ENROLLMENT_REQUIRED');
    const a = authenticator();
    expect((await register(pwdAgent, a)).status).toBe(201); // /api/auth stays reachable before enrollment

    const login = await signIn(a, s.user.id);
    expect(login.status).toBe(200);
    expect(login.body.user).toMatchObject({ twoFactorEnabled: true, passkeySession: true });
    const cookie = String(login.headers['set-cookie']?.[0] ?? '').split(';')[0]!;
    const token = cookie.replace('tv_session=', '');
    await sessionAgent(token).get('/api/admin/dashboard').expect(200);
    expect((await sessionAgent(token).get('/api/auth/me').expect(200)).body.user).toMatchObject({ twoFactorEnabled: true, passkeySession: true });
    // the old password session is still gated
    await pwdAgent.get('/api/admin/dashboard').expect(403);

    await prisma.user.update({ where: { id: s.user.id }, data: { isActive: false } });
    expect((await signIn(a, s.user.id)).status).toBe(401);
  });
});

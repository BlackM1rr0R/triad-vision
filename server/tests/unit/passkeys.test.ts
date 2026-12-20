import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Passkeys (lib/passkeys): registration and sign-in verified end to end with a software authenticator (P-256 key made
 * here, "none" attestation, real signatures) — challenge single use, origin / RP checks, user verification required,
 * signature counter, user handle bound to the account.
 */

type Row = {
  id: string;
  userId: string;
  credentialId: string;
  publicKey: Uint8Array;
  counter: bigint;
  transports: unknown;
  deviceType: string;
  backedUp: boolean;
  aaguid: string | null;
  name: string;
  createdAt: Date;
  lastUsedAt: Date | null;
};
const m = vi.hoisted(() => ({ rows: [] as unknown[] }));
vi.mock('../../src/db.js', () => {
  const rows = m.rows as Row[];
  return {
    prisma: {
      passkeyCredential: {
        findMany: vi.fn(async ({ where }: { where: { userId: string } }) => rows.filter((r) => r.userId === where.userId)),
        count: vi.fn(async ({ where }: { where: { userId: string } }) => rows.filter((r) => r.userId === where.userId).length),
        findUnique: vi.fn(async ({ where }: { where: { credentialId?: string; id?: string } }) => rows.find((r) => (where.credentialId ? r.credentialId === where.credentialId : r.id === where.id)) ?? null),
        create: vi.fn(async ({ data }: { data: Omit<Row, 'id' | 'createdAt' | 'lastUsedAt'> }) => {
          const row: Row = { ...data, id: `pk${rows.length + 1}`, createdAt: new Date(), lastUsedAt: null };
          rows.push(row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => {
          const row = rows.find((r) => r.id === where.id)!;
          Object.assign(row, data);
          return row;
        }),
        deleteMany: vi.fn(async () => ({ count: 0 })),
      },
    },
  };
});

process.env.WEBAUTHN_RP_ID = 'localhost';
process.env.WEBAUTHN_ORIGINS = 'http://localhost:5173';

const pk = await import('../../src/lib/passkeys/index.js');
const { authenticator, b64u } = await import('../helpers/webauthn');

const user = { id: 'user_client_1', email: 'c@test.local', firstName: 'Elçin', lastName: 'Məmmədov' };
const handle = b64u(Buffer.from(user.id, 'utf8'));

const registerWith = async (a: ReturnType<typeof authenticator>) => {
  const opt = await pk.registrationOptions(user);
  if (!opt.ok) throw new Error(opt.code);
  return pk.finishRegistration(user.id, opt.token, a.register(opt.options.challenge) as never, 'Telefon');
};

beforeEach(() => {
  (m.rows as Row[]).length = 0;
  pk.resetPasskeyState();
});

describe('passkey registration', () => {
  it('asks for a discoverable credential with user verification on our RP ID', async () => {
    const opt = await pk.registrationOptions(user);
    expect(opt.ok).toBe(true);
    if (!opt.ok) return;
    expect(opt.options.rp.id).toBe('localhost');
    expect(opt.options.authenticatorSelection).toMatchObject({ residentKey: 'required', userVerification: 'required' });
    expect(opt.options.attestation).toBe('none');
    expect(Buffer.from(opt.options.user.id, 'base64url').toString('utf8')).toBe(user.id);
  });

  it('stores a verified credential (public key, counter, transports, name) and never twice', async () => {
    const a = authenticator();
    const r = await registerWith(a);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.passkey).toMatchObject({ userId: user.id, credentialId: a.credId, name: 'Telefon', counter: 0n });
    expect(r.passkey.transports).toEqual(['internal', 'hybrid']);
    expect(pk.passkeyView(r.passkey)).not.toHaveProperty('publicKey');
    expect(pk.passkeyView(r.passkey)).not.toHaveProperty('credentialId');
    const again = await registerWith(a);
    expect(again).toEqual({ ok: false, code: 'PASSKEY_ALREADY_REGISTERED' });
  });

  it('refuses a spent or foreign challenge, a wrong origin / RP ID and a missing user verification', async () => {
    const a = authenticator();
    const opt = await pk.registrationOptions(user);
    if (!opt.ok) throw new Error();
    // challenge of another account
    expect(await pk.finishRegistration('someone_else', opt.token, a.register(opt.options.challenge) as never, 'x')).toEqual({ ok: false, code: 'PASSKEY_CHALLENGE_INVALID' });
    // spent by the attempt above (single use)
    expect(await pk.finishRegistration(user.id, opt.token, a.register(opt.options.challenge) as never, 'x')).toEqual({ ok: false, code: 'PASSKEY_CHALLENGE_INVALID' });

    const o2 = await pk.registrationOptions(user);
    if (!o2.ok) throw new Error();
    expect(await pk.finishRegistration(user.id, o2.token, a.register(o2.options.challenge, { origin: 'https://evil.example' }) as never, 'x')).toEqual({ ok: false, code: 'PASSKEY_VERIFICATION_FAILED' });

    const o3 = await pk.registrationOptions(user);
    if (!o3.ok) throw new Error();
    expect(await pk.finishRegistration(user.id, o3.token, a.register(o3.options.challenge, { uv: false }) as never, 'x')).toEqual({ ok: false, code: 'PASSKEY_VERIFICATION_FAILED' });

    const other = authenticator({ rpId: 'evil.example' });
    const o4 = await pk.registrationOptions(user);
    if (!o4.ok) throw new Error();
    expect(await pk.finishRegistration(user.id, o4.token, other.register(o4.options.challenge) as never, 'x')).toEqual({ ok: false, code: 'PASSKEY_VERIFICATION_FAILED' });
    expect(m.rows).toHaveLength(0);
  });

  it('a forged token (other secret) is never accepted', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const forged = jwt.sign({ typ: 'reg', ch: 'abc', sub: user.id }, 'not-the-server-secret', { audience: 'tv-passkey', jwtid: 'x' });
    expect(pk.takeChallenge(forged, 'reg')).toBeNull();
    expect(pk.takeChallenge('garbage', 'auth')).toBeNull();
  });
});

describe('passkey sign-in', () => {
  it('signs in the owner with a valid assertion and moves the counter', async () => {
    const a = authenticator();
    await registerWith(a);
    const { options, token } = await pk.authenticationOptions();
    expect(options.userVerification).toBe('required');
    expect(options.allowCredentials ?? []).toEqual([]); // discoverable: no account hint needed
    const r = await pk.finishAuthentication(token, a.sign(options.challenge, { userHandle: handle }) as never);
    expect(r).toMatchObject({ ok: true, userId: user.id });
    const row = (m.rows as Row[])[0]!;
    expect(row.counter).toBe(1n);
    expect(row.lastUsedAt).toBeInstanceOf(Date);
  });

  it('refuses replays, unknown credentials, a wrong user handle, no user verification and a counter that goes back', async () => {
    const a = authenticator();
    await registerWith(a);
    const first = await pk.authenticationOptions();
    expect((await pk.finishAuthentication(first.token, a.sign(first.options.challenge) as never)).ok).toBe(true);
    // same token again: spent
    expect(await pk.finishAuthentication(first.token, a.sign(first.options.challenge) as never)).toEqual({ ok: false, code: 'PASSKEY_CHALLENGE_INVALID' });

    const unknown = authenticator();
    const o2 = await pk.authenticationOptions();
    expect(await pk.finishAuthentication(o2.token, unknown.sign(o2.options.challenge) as never)).toEqual({ ok: false, code: 'PASSKEY_UNKNOWN' });

    const o3 = await pk.authenticationOptions();
    expect(await pk.finishAuthentication(o3.token, a.sign(o3.options.challenge, { userHandle: b64u(Buffer.from('other_user')) }) as never)).toMatchObject({ ok: false, code: 'PASSKEY_VERIFICATION_FAILED' });

    const o4 = await pk.authenticationOptions();
    expect(await pk.finishAuthentication(o4.token, a.sign(o4.options.challenge, { uv: false }) as never)).toMatchObject({ ok: false, code: 'PASSKEY_VERIFICATION_FAILED' });

    const o5 = await pk.authenticationOptions();
    expect(await pk.finishAuthentication(o5.token, a.sign(o5.options.challenge, { origin: 'https://phish.example' }) as never)).toMatchObject({ ok: false, code: 'PASSKEY_VERIFICATION_FAILED' });

    // a cloned key: counter not above the stored one
    (m.rows as Row[])[0]!.counter = 1000n;
    const o6 = await pk.authenticationOptions();
    expect(await pk.finishAuthentication(o6.token, a.sign(o6.options.challenge) as never)).toMatchObject({ ok: false, code: 'PASSKEY_VERIFICATION_FAILED' });
  });

  it('a registration challenge cannot be used to sign in (and the other way round)', async () => {
    const opt = await pk.registrationOptions(user);
    if (!opt.ok) throw new Error();
    expect(pk.takeChallenge(opt.token, 'auth')).toBeNull();
    const { token } = await pk.authenticationOptions();
    expect(pk.takeChallenge(token, 'reg')).toBeNull();
  });

  it('cleans the names users give their passkeys', () => {
    expect(pk.cleanName('  <b>iPhone</b>\u0000 ')).toBe('biPhone/b');
    expect(pk.cleanName('')).toBe('Passkey');
    expect(pk.cleanName('x'.repeat(200))).toHaveLength(80);
  });
});

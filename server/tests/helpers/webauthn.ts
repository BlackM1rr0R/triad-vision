import crypto from 'node:crypto';
import { isoCBOR } from '@simplewebauthn/server/helpers';

/**
 * Software WebAuthn authenticator for tests (lib/passkeys): one P-256 key, "none" attestation, real ES256 signatures,
 * a signature counter and switchable user verification / origin / RP ID.
 */

export const ORIGIN = 'http://localhost:5173';

export const b64u = (b: Uint8Array | Buffer) => Buffer.from(b).toString('base64url');
const sha256 = (b: Uint8Array | Buffer | string) => crypto.createHash('sha256').update(b).digest();

/** Software authenticator: one P-256 key, a counter, optional user verification. */
export const authenticator = (opts: { rpId?: string } = {}) => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
  const credId = crypto.randomBytes(32);
  let counter = 0;
  const rpHash = sha256(opts.rpId ?? 'localhost');
  const cose = isoCBOR.encode(
    new Map<number, number | Uint8Array>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, new Uint8Array(Buffer.from(jwk.x, 'base64url'))],
      [-3, new Uint8Array(Buffer.from(jwk.y, 'base64url'))],
    ]),
  );
  const flags = (uv: boolean, at: boolean) => 0x01 | (uv ? 0x04 : 0) | (at ? 0x40 : 0);
  const u32 = (n: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(n);
    return b;
  };
  return {
    credId: b64u(credId),
    register: (challenge: string, o: { uv?: boolean; origin?: string } = {}) => {
      const len = Buffer.alloc(2);
      len.writeUInt16BE(credId.length);
      const authData = Buffer.concat([rpHash, Buffer.from([flags(o.uv ?? true, true)]), u32(counter), Buffer.alloc(16), len, credId, Buffer.from(cose)]);
      const clientData = Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge, origin: o.origin ?? ORIGIN, crossOrigin: false }));
      const attestationObject = isoCBOR.encode(new Map<string, unknown>([['fmt', 'none'], ['attStmt', new Map()], ['authData', new Uint8Array(authData)]]) as never);
      return {
        id: b64u(credId),
        rawId: b64u(credId),
        type: 'public-key' as const,
        response: { clientDataJSON: b64u(clientData), attestationObject: b64u(attestationObject), transports: ['internal', 'hybrid'] },
        clientExtensionResults: {},
      };
    },
    sign: (challenge: string, o: { uv?: boolean; userHandle?: string; counterStep?: number; origin?: string } = {}) => {
      counter += o.counterStep ?? 1;
      const authData = Buffer.concat([rpHash, Buffer.from([flags(o.uv ?? true, false)]), u32(counter)]);
      const clientData = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge, origin: o.origin ?? ORIGIN, crossOrigin: false }));
      const signature = crypto.sign('sha256', Buffer.concat([authData, sha256(clientData)]), privateKey);
      return {
        id: b64u(credId),
        rawId: b64u(credId),
        type: 'public-key' as const,
        response: { clientDataJSON: b64u(clientData), authenticatorData: b64u(authData), signature: b64u(signature), ...(o.userHandle ? { userHandle: o.userHandle } : {}) },
        clientExtensionResults: {},
      };
    },
  };
};


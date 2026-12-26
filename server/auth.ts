import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import type { User } from './db.ts';

/** Checks a sign-in token. Resolves to null when it isn't valid. */
export type Verify = (token: string) => Promise<User | null>;

export function supabaseVerifier(supabaseUrl: string): Verify {
  const issuer = `${supabaseUrl}/auth/v1`;
  const keys = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  return async (token) => {
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer,
        audience: 'authenticated',
        algorithms: ['ES256', 'RS256', 'EdDSA'],
        requiredClaims: ['sub', 'exp'],
      });
      if (payload.is_anonymous) return null;
      return { id: payload.sub!, email: typeof payload.email === 'string' ? payload.email : '' };
    } catch (error) {
      // An unreachable key server is our problem, not a bad token.
      if (error instanceof errors.JWKSTimeout || !(error instanceof errors.JOSEError)) throw error;
      return null;
    }
  };
}

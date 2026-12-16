import { createDecipheriv, createHash, timingSafeEqual } from 'node:crypto';

// These variables exist only on the production server. Never pass a credential
// to the client, a redirect, a log, or the game's build environment.
export function credential(env) {
  if (env.VERCEL_ENV !== 'production' || env.WILDWORLD_VERSION !== '1') throw Error('disabled');
  const packet = Buffer.from(env.WILDWORLD_BOX, 'base64url');
  const secret = Buffer.from(env.WILDWORLD_SEAL, 'base64url');
  const dec = createDecipheriv('aes-256-gcm', secret, packet.subarray(0, 12));
  dec.setAuthTag(packet.subarray(12, 28));
  dec.setAAD(Buffer.from('WildWorld Server/v1'));
  const raw = Buffer.concat([dec.update(packet.subarray(28)), dec.final()]);
  const value = raw.toString('utf8');
  raw.fill(0);
  secret.fill(0);
  if (!/^sk-[a-zA-Z0-9_-]{36,}$/.test(value)) throw Error('disabled');
  return value;
}
export function invited(auth, env) {
  const pass = typeof auth === 'string' && /^Bearer ([A-Za-z0-9_-]{24})$/.exec(auth);
  if (!pass || !/^[a-f0-9]{64}$/.test(env.WILDWORLD_INVITE_HASH || '')) return false;
  const actual = createHash('sha256').update(pass[1]).digest();
  return timingSafeEqual(actual, Buffer.from(env.WILDWORLD_INVITE_HASH, 'hex'));
}

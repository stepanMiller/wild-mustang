import { ends } from '../lib/counter.js';
import { credential } from '../lib/private.js';
export default function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end();
  res.setHeader('Cache-Control', 'private, no-store');
  let ready = false;
  try { ready = Boolean(credential(process.env)) && !!process.env.WILDWORLD_INVITE_HASH; } catch {}
  return res.status(ready ? 200 : 503).json({ service:'wildworld-ray', version:2, ready, testWindowOpen:ready && Date.now()<ends });
}

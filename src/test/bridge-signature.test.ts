import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { verifyBridgeSignature } from '@/lib/bridge.server';

const secret = 'test-secret';
const sign = (ts: string, body: string) => 'sha256=' + createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');

describe('bridge signature', () => {
  const now = 1_800_000_000_000; const ts = String(now / 1000); const body = '{"event":"heartbeat","line":"daniel"}';
  it('accepts a valid signature', async () => { expect(await verifyBridgeSignature(body, ts, sign(ts, body), secret, now)).toBe(true); });
  it('rejects a tampered body', async () => { expect(await verifyBridgeSignature(body + ' ', ts, sign(ts, body), secret, now)).toBe(false); });
  it('rejects events older than 5 minutes', async () => { const old = String(now / 1000 - 301); expect(await verifyBridgeSignature(body, old, sign(old, body), secret, now)).toBe(false); });
});

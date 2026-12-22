import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { query, transaction, lock } from './db';

export function sign(body) {
  if (!process.env.WEBHOOK_SECRET) throw new Error('WEBHOOK_SECRET is not set');
  return createHmac('sha256', process.env.WEBHOOK_SECRET).update(body).digest('hex');
}

export async function createPayment(providerId) {
  const id = `pay_${randomUUID()}`;
  await query('INSERT INTO payments(id,provider_id) VALUES($1,$2)', [id, providerId]);
  return { paymentId: id, providerId, status: 'pending' };
}

const record = (db, eventId, paymentId, outcome) => db.query(
  'INSERT INTO payment_history(event_id,payment_id,outcome) VALUES($1,$2,$3)', [eventId, paymentId, outcome]);

export async function handleWebhook(raw, signature) {
  const expected = Buffer.from(sign(raw));
  const given = Buffer.from(signature || '');
  const reply = (status, outcome) => ({ status, body: { outcome } });
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    await transaction((c) => record(c, null, null, 'invalid_signature'));
    return reply(401, 'invalid_signature');
  }
  let event;
  try { event = JSON.parse(raw); } catch { return reply(400, 'bad_payload'); }
  const { eventId, paymentId, status } = event ?? {};
  if (!eventId || !paymentId || !['success', 'failed'].includes(status)) return reply(400, 'bad_payload');

  return transaction(async (c) => {
    await lock(c);
    const { rows: [payment] } = await c.query('SELECT * FROM payments WHERE id=$1', [paymentId]);
    if (!payment) return reply(404, 'unknown_payment');
    // The primary key makes each event take effect only once.
    const first = await c.query('INSERT INTO webhook_events(event_id) VALUES($1) ON CONFLICT DO NOTHING', [eventId]);
    let outcome = 'duplicate_ignored';
    if (first.rowCount && payment.status === 'pending') {
      outcome = status;
      await c.query('UPDATE payments SET status=$2 WHERE id=$1', [paymentId, status]);
      if (status === 'success') {
        await c.query(`UPDATE providers SET sub_status='active', quota=10, reset_at=clock_timestamp() WHERE id=$1`,
          [payment.provider_id]);
      }
    }
    await record(c, eventId, paymentId, outcome);
    return reply(200, outcome);
  });
}

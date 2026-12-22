import { randomUUID } from 'node:crypto';
import { isAdmin, query } from '../../../lib/db';
import { retryPending, notify } from '../../../lib/leads';
import { createPayment, handleWebhook, sign } from '../../../lib/payments';

const denied = () => Response.json({ error: 'Wrong admin key' }, { status: 401 });

export async function GET(req) {
  if (!isAdmin(req)) return denied();
  const [pending, failed, history] = await Promise.all([
    query(`SELECT id, name, service_id, reason FROM leads WHERE status='pending' ORDER BY id`),
    query(`SELECT * FROM notifications WHERE status<>'sent' ORDER BY lead_id`),
    query('SELECT * FROM payment_history ORDER BY id DESC LIMIT 20'),
  ]);
  return Response.json({ pending, failed, history });
}

export async function POST(req) {
  if (!isAdmin(req)) return denied();
  const { action, providerId, mode } = await req.json();

  if (action === 'retryAllocations') return Response.json(await retryPending());
  if (action === 'retryNotifications') {
    const rows = await query(`SELECT DISTINCT lead_id FROM notifications WHERE status<>'sent'`);
    for (const r of rows) await notify(r.lead_id);
    return Response.json({ retriedLeads: rows.map((r) => r.lead_id) });
  }
  if (action === 'toggleActive') {
    return Response.json(await query('UPDATE providers SET active = NOT active WHERE id=$1 RETURNING id, active', [providerId]));
  }
  if (action === 'webhook') {
    const { paymentId } = await createPayment(Number(providerId));
    const body = JSON.stringify({ eventId: `evt_${randomUUID()}`, paymentId, status: mode === 'failed' ? 'failed' : 'success' });
    const send = async (signature) => (await handleWebhook(body, signature)).body;
    if (mode === 'invalid') return Response.json([await send('bad-signature')]);
    if (mode === 'duplicate') return Response.json(await Promise.all([1, 2, 3].map(() => send(sign(body)))));
    return Response.json([await send(sign(body))]);
  }
  return Response.json({ error: 'Unknown action' }, { status: 400 });
}

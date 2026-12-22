import { query, transaction, lock } from './db';

// Must run inside a transaction that holds the lock.
async function allocate(c, lead) {
  const { rows } = await c.query(
    `SELECT u.id, u.name, u.active, u.quota - u.used AS remaining, r.mandatory
     FROM allocation_rules r JOIN provider_usage u ON u.id = r.provider_id
     WHERE r.service_id = $1 ORDER BY u.id`, [lead.service_id]);
  const eligible = (p) => p.active && p.remaining > 0;
  const mandatory = rows.filter((p) => p.mandatory);
  const needed = 3 - mandatory.length;
  const { rows: [{ last_provider_id: last }] } = await c.query(
    'SELECT last_provider_id FROM rotation WHERE service_id=$1', [lead.service_id]);

  // Round robin: start after the provider picked last time, then wrap.
  const pool = rows.filter((p) => !p.mandatory);
  const picked = [...pool.filter((p) => p.id > last), ...pool.filter((p) => p.id <= last)]
    .filter(eligible).slice(0, needed);

  const blocked = mandatory.filter((p) => !eligible(p))
    .map((p) => `${p.name} ${p.active ? 'has no quota left' : 'is inactive'}`);
  if (picked.length < needed) blocked.push('Not enough eligible providers in the rotation pool');
  if (blocked.length) {
    const reason = blocked.join('; ');
    await c.query('UPDATE leads SET reason=$2 WHERE id=$1', [lead.id, reason]);
    return { leadId: lead.id, status: 'pending', reason, providers: [] };
  }

  const ids = [...mandatory, ...picked].map((p) => p.id);
  await c.query('INSERT INTO assignments(lead_id,provider_id) SELECT $1, unnest($2::int[])', [lead.id, ids]);
  await c.query('INSERT INTO notifications(lead_id,provider_id) SELECT $1, unnest($2::int[])', [lead.id, ids]);
  await c.query(`UPDATE leads SET status='allocated', reason=NULL WHERE id=$1`, [lead.id]);
  await c.query('UPDATE rotation SET last_provider_id=$2 WHERE service_id=$1', [lead.service_id, picked.at(-1).id]);
  return { leadId: lead.id, status: 'allocated', providers: ids };
}

// Email is simulated. Replace the body with a real mail provider if needed.
// A failure only changes notification rows, never the lead or its assignments.
export async function notify(leadId, fail = false) {
  await query(
    `UPDATE notifications SET attempts = attempts + 1, status = $2, error = $3
     WHERE lead_id = $1 AND status <> 'sent'`,
    [leadId, fail ? 'failed' : 'sent', fail ? 'Simulated email failure' : null]);
}

export async function createLead(input, failEmail) {
  const result = await transaction(async (c) => {
    await lock(c);
    const { rows: [lead] } = await c.query(
      `INSERT INTO leads(name,mobile,city,service_id,description)
       VALUES($1,$2,$3,$4,$5) RETURNING *`,
      [input.name, input.mobile, input.city, input.serviceId, input.description]);
    return allocate(c, lead);
  });
  await notify(result.leadId, failEmail).catch(console.error);
  return result;
}

export async function retryPending() {
  const pending = await query(`SELECT id FROM leads WHERE status='pending' ORDER BY id`);
  const results = [];
  for (const { id } of pending) {
    const result = await transaction(async (c) => {
      await lock(c);
      const { rows: [lead] } = await c.query(`SELECT * FROM leads WHERE id=$1 AND status='pending'`, [id]);
      return lead ? allocate(c, lead) : null;
    });
    if (result?.status === 'allocated') await notify(id).catch(console.error);
    if (result) results.push(result);
  }
  return results;
}

import { query } from '../../../lib/db';
export const dynamic = 'force-dynamic';

export async function GET() {
  const [providers, leads] = await Promise.all([
    query(`SELECT u.id, u.name, u.quota, u.used, u.active, u.sub_status,
      (SELECT array_agg(DISTINCT service_id ORDER BY service_id) FROM allocation_rules r WHERE r.provider_id=u.id) AS services
      FROM provider_usage u ORDER BY u.id`),
    query(`SELECT a.provider_id, l.id, l.name, l.mobile, l.city, l.service_id, l.description, a.created_at
      FROM assignments a JOIN leads l ON l.id=a.lead_id ORDER BY a.created_at DESC`),
  ]);
  return Response.json(providers.map((p) => ({ ...p, leads: leads.filter((l) => l.provider_id === p.id) })));
}

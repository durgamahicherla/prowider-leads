import { isAdmin } from '../../../lib/db';
import { createPayment } from '../../../lib/payments';

export async function POST(req) {
  if (!isAdmin(req)) return Response.json({ error: 'Not authorised' }, { status: 401 });
  const id = Number((await req.json().catch(() => null))?.providerId);
  if (!(id >= 1 && id <= 8 && Number.isInteger(id))) return Response.json({ error: 'providerId must be 1 to 8' }, { status: 400 });
  return Response.json(await createPayment(id), { status: 201 });
}

import { createLead } from '../../../lib/leads';
import { isAdmin } from '../../../lib/db';

export async function POST(req) {
  const body = await req.json().catch(() => null);
  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const input = {
    name: text(body?.name), mobile: text(body?.mobile), city: text(body?.city),
    description: text(body?.description), serviceId: Number(body?.serviceId),
  };
  const errors = [];
  if (input.name.length < 2 || input.name.length > 80) errors.push('Enter your name');
  if (!/^[6-9]\d{9}$/.test(input.mobile)) errors.push('Enter a 10 digit mobile number');
  if (input.city.length < 2 || input.city.length > 60) errors.push('Enter your city');
  if (![1, 2, 3].includes(input.serviceId)) errors.push('Choose a service');
  if (input.description.length < 5 || input.description.length > 1000) errors.push('Describe the requirement (5 to 1000 characters)');
  if (errors.length) return Response.json({ error: errors.join('. ') }, { status: 400 });

  try {
    const result = await createLead(input, isAdmin(req) && body.failEmail === true);
    return Response.json(result, { status: 201 });
  } catch (e) {
    if (e.code === '23505') return Response.json({ error: 'This mobile number already has an enquiry for this service' }, { status: 409 });
    console.error(e);
    return Response.json({ error: 'Could not save the enquiry. Try again.' }, { status: 500 });
  }
}

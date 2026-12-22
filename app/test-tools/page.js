'use client';
import { useState } from 'react';

export default function TestTools() {
  const [key, setKey] = useState('');
  const [providerId, setProviderId] = useState(1);
  const [failEmail, setFailEmail] = useState(false);
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);

  const call = async (url, body) => {
    const res = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'x-admin-key': key }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  };
  const run = async (label, task) => {
    setBusy(true); setResult(`${label}: working…`);
    try { setResult(`${label}\n${JSON.stringify(await task(), null, 2)}`); }
    catch (e) { setResult(`${label} failed: ${e.message}`); }
    setBusy(false);
  };
  // Separate HTTP requests fired together, to test concurrency.
  const generate = async (count) => {
    const check = await call('/api/admin');
    if (check.status !== 200) return check;
    const results = await Promise.all(Array.from({ length: count }, () => call('/api/leads', {
      name: 'Test Customer', city: 'Hyderabad', description: 'Generated test enquiry', failEmail,
      mobile: '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0'),
      serviceId: 1 + Math.floor(Math.random() * 3),
    })));
    return {
      allocated: results.filter((r) => r.data.status === 'allocated').length,
      pending: results.filter((r) => r.data.status === 'pending').length,
      errors: results.filter((r) => r.status !== 201).length,
      results,
    };
  };
  const admin = (action, extra) => () => call('/api/admin', { action, providerId, ...extra });
  const button = (label, task) => <button disabled={busy} onClick={() => run(label, task)}>{label}</button>;

  return (
    <>
      <h1>Test tools</h1>
      <input type="password" placeholder="Admin key" value={key} onChange={(e) => setKey(e.target.value)} />
      <div className="row">
        {button('Generate 1 lead', () => generate(1))}
        {button('Generate 10 leads', () => generate(10))}
        {button('Generate 20 leads', () => generate(20))}
        <label><input type="checkbox" checked={failEmail} onChange={(e) => setFailEmail(e.target.checked)} /> Fail email for new leads</label>
      </div>
      <div className="row">
        <select value={providerId} onChange={(e) => setProviderId(Number(e.target.value))}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>Provider {n}</option>)}
        </select>
        {button('Successful payment', admin('webhook', { mode: 'success' }))}
        {button('Failed payment', admin('webhook', { mode: 'failed' }))}
        {button('Duplicate webhook', admin('webhook', { mode: 'duplicate' }))}
        {button('Invalid signature', admin('webhook', { mode: 'invalid' }))}
        {button('Toggle active', admin('toggleActive'))}
      </div>
      <div className="row">
        {button('View quotas', async () => (await call('/api/dashboard')).data.map((p) =>
          `${p.name}: ${p.used}/${p.quota} used, ${p.active ? 'active' : 'inactive'}, subscription ${p.sub_status}`))}
        {button('Pending, failed and payment history', () => call('/api/admin'))}
        {button('Retry allocations', admin('retryAllocations'))}
        {button('Retry notifications', admin('retryNotifications'))}
      </div>
      <pre role="status">{result}</pre>
    </>
  );
}

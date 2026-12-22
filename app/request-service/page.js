'use client';
import { useState } from 'react';

export default function RequestService() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setMessage('');
    try {
      const res = await fetch('/api/leads', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      const data = await res.json();
      if (res.ok) form.reset();
      setMessage(res.ok ? 'Enquiry submitted. We will contact you soon.' : data.error);
    } catch {
      setMessage('Network problem. Please try again.');
    }
    setBusy(false);
  }

  return (
    <>
      <h1>Request a service</h1>
      <form className="form" onSubmit={submit}>
        <input name="name" placeholder="Your name" required />
        <input name="mobile" placeholder="Mobile number" inputMode="numeric" pattern="[6-9][0-9]{9}" required />
        <input name="city" placeholder="City" required />
        <select name="serviceId" required defaultValue="">
          <option value="" disabled>Service type</option>
          {[1, 2, 3].map((n) => <option key={n} value={n}>Service {n}</option>)}
        </select>
        <textarea name="description" placeholder="What do you need?" rows="4" minLength="5" required />
        <button disabled={busy}>{busy ? 'Submitting…' : 'Submit enquiry'}</button>
        <p role="status">{message}</p>
      </form>
    </>
  );
}

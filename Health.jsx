import React, { useEffect, useState } from 'react';
import { api, errMsg, formatDate } from '../api';
import { useAuth } from '../auth';
import { Badge, Button, Field, Icon, PageHeader, Spinner, useToast } from '../ui';

/* Type a value, press Enter or comma to add it as a tag */
function TagInput({ value, onChange, placeholder }) {
  const [text, setText] = useState('');
  const add = () => {
    const v = text.trim().replace(/,$/, '').trim();
    if (v && !value.includes(v) && value.length < 30) onChange([...value, v]);
    setText('');
  };
  return (
    <div className="mc-tags">
      {value.map((t) => <span className="mc-tag" key={t}>{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}>×</button></span>)}
      <input value={text} placeholder={value.length ? '' : placeholder} onChange={(e) => setText(e.target.value)} onBlur={add}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1)); }} />
    </div>
  );
}

const MODE_TONE = { sent: 'ok', simulated: 'warn', failed: 'bad' };

export function HealthProfile() {
  const { user } = useAuth();
  const toast = useToast();
  const [state, setState] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/api/patient/profile').then((res) => setState(res.data.data)).catch((e) => { toast.error(errMsg(e)); setState(false); });
    api.get('/api/messages/mine').then((res) => setMessages(res.data.data || [])).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (state === null) return <Spinner />;
  if (state === false) return <p>Your health profile could not be loaded.</p>;
  const { profile: p, reminders } = state;
  const setP = (patch) => setState({ ...state, profile: { ...p, ...patch } });
  const field = (k) => ({ value: p[k], onChange: (e) => setP({ [k]: e.target.value }) });

  const save = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.put('/api/patient/profile', { profile: p, reminders });
      setState({ ...state, ...res.data.data }); toast.success(res.data.message);
    } catch (err) { toast.error(errMsg(err)); } finally { setLoading(false); }
  };

  return (
    <>
      <PageHeader title="Health profile" subtitle="Your personal and medical details, used for your appointments." />
      <form onSubmit={save} className="mc-stack" style={{ maxWidth: 860 }}>
        <div className="mc-privacy"><Icon name="shield" /><div>Your medical details are <b>encrypted</b> before they are stored. Only you and doctors who have an approved or completed appointment with you can see them. Admins cannot.</div></div>

        <div className="mc-card mc-panel">
          <h2>Personal information</h2>
          <div className="mc-grid2">
            <Field label="Date of birth"><input className="mc-input" type="date" max={new Date().toISOString().slice(0, 10)} {...field('dateOfBirth')} /></Field>
            <Field label="Gender"><select className="mc-select" {...field('gender')}><option value="">Prefer not to say</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></Field>
            <Field label="Blood type"><select className="mc-select" {...field('bloodType')}><option value="">Unknown</option>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => <option key={b}>{b}</option>)}</select></Field>
          </div>
          <Field label="Home address"><input className="mc-input" maxLength={300} {...field('address')} /></Field>
          <div className="mc-grid2">
            <Field label="Emergency contact name"><input className="mc-input" maxLength={100} value={p.emergencyContact.name} onChange={(e) => setP({ emergencyContact: { ...p.emergencyContact, name: e.target.value } })} /></Field>
            <Field label="Emergency contact phone"><input className="mc-input" maxLength={30} value={p.emergencyContact.phone} onChange={(e) => setP({ emergencyContact: { ...p.emergencyContact, phone: e.target.value } })} /></Field>
          </div>
        </div>

        <div className="mc-card mc-panel">
          <h2>Medical information</h2>
          <Field label="Allergies" hint="Press Enter or comma after each item."><TagInput value={p.allergies} onChange={(v) => setP({ allergies: v })} placeholder="e.g. Penicillin" /></Field>
          <Field label="Medical conditions"><TagInput value={p.conditions} onChange={(v) => setP({ conditions: v })} placeholder="e.g. Asthma" /></Field>
          <Field label="Current medications"><TagInput value={p.medications} onChange={(v) => setP({ medications: v })} placeholder="e.g. Salbutamol inhaler" /></Field>
          <Field label="Other notes" hint={`${p.notes.length}/1000`}><textarea className="mc-textarea" rows={3} maxLength={1000} {...field('notes')} /></Field>
        </div>

        <div className="mc-card mc-panel">
          <h2>Reminders</h2>
          <p className="mc-hint" style={{ marginBottom: 10 }}>You always get confirmations and reminders inside the app. You can also receive them by:</p>
          <label className="mc-check"><input type="checkbox" checked={reminders.email} onChange={(e) => setState({ ...state, reminders: { ...reminders, email: e.target.checked } })} /> Email to {user.email}</label>
          <label className="mc-check"><input type="checkbox" checked={reminders.sms} onChange={(e) => setState({ ...state, reminders: { ...reminders, sms: e.target.checked } })} /> SMS to {user.phone}</label>
          <p className="mc-hint">Reminders are sent 24 hours and 2 hours before an approved appointment.</p>
        </div>

        <div><Button type="submit" size="lg" loading={loading}>Save health profile</Button></div>
      </form>

      <div className="mc-card mc-panel" style={{ maxWidth: 860, marginTop: 18 }}>
        <h2>Recent messages</h2>
        {messages.length === 0 ? <p style={{ color: 'var(--muted)' }}>No emails or SMS yet. They appear here when you book or when an appointment is confirmed.</p> : messages.map((m) => (
          <div className="mc-review" key={m._id}>
            <div className="mc-review-head"><span><Badge tone="neutral">{m.channel.toUpperCase()}</Badge> <b>{m.subject}</b></span><span><Badge tone={MODE_TONE[m.mode]}>{m.mode}</Badge> <small>{formatDate(m.createdAt)}</small></span></div>
            <p>{m.body}</p>
          </div>
        ))}
      </div>
    </>
  );
}

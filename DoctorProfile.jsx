import React, { useCallback, useEffect, useState } from 'react';
import { api, errMsg, formatDay } from '../api';
import { Button, Empty, Field, Icon, PageHeader, Spinner, useToast } from '../ui';
import { ReviewList } from './Shared';
import { SPECS } from './UserPages';

const pad = (n) => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

/* ---------- public profile form ---------- */
function ProfileForm({ profile, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({
    fullName: profile.fullName || '', email: profile.email || '', phone: profile.phone || '', address: profile.address || '',
    specialization: profile.specialization || '', experience: profile.experience ?? '', fees: profile.fees ?? '',
    start: String(profile.timings?.[0] || '09:00').slice(0, 5), end: String(profile.timings?.[1] || '17:00').slice(0, 5),
  });
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (f.end <= f.start) return toast.error('End time must be after the start time');
    setLoading(true);
    try {
      const { start, end, ...rest } = f;
      const res = await api.post('/api/doctor/updateprofile', { ...rest, fees: Number(rest.fees), timings: [start, end] });
      if (res.data.success) { toast.success('Profile updated'); onSaved(); } else toast.error(res.data.message);
    } catch (err) { toast.error(errMsg(err)); } finally { setLoading(false); }
  };

  return (
    <form className="mc-card mc-panel" onSubmit={submit}>
      <h2>Public profile</h2>
      <div className="mc-grid2">
        <Field label="Full name"><input className="mc-input" required value={f.fullName} onChange={set('fullName')} /></Field>
        <Field label="Phone"><input className="mc-input" required value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><input className="mc-input" type="email" required value={f.email} onChange={set('email')} /></Field>
        <Field label="Practice address"><input className="mc-input" required value={f.address} onChange={set('address')} /></Field>
        <Field label="Specialty"><input className="mc-input" required list="mc-specs2" value={f.specialization} onChange={set('specialization')} /></Field>
        <Field label="Experience (years)"><input className="mc-input" type="number" min="0" required value={f.experience} onChange={set('experience')} /></Field>
        <Field label="Consultation fee (IDR)"><input className="mc-input" type="number" min="0" required value={f.fees} onChange={set('fees')} /></Field>
        <div className="mc-grid2">
          <Field label="Start time"><input className="mc-input" type="time" required value={f.start} onChange={set('start')} /></Field>
          <Field label="End time"><input className="mc-input" type="time" required value={f.end} onChange={set('end')} /></Field>
        </div>
      </div>
      <datalist id="mc-specs2">{SPECS.map((s) => <option key={s} value={s} />)}</datalist>
      <p className="mc-hint" style={{ marginBottom: 14 }}>Appointments that are already booked keep the details they were booked with.</p>
      <Button type="submit" loading={loading}>Save changes</Button>
    </form>
  );
}

/* ---------- days off ---------- */
function DaysOff() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(() => {
    api.get('/api/daysoff/mine').then((res) => setItems(res.data.data || [])).catch((e) => { toast.error(errMsg(e)); setItems([]); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(load, [load]);

  const add = async (e) => {
    e.preventDefault();
    if (!date) return toast.error('Choose a date');
    setLoading(true);
    try {
      const res = await api.post('/api/daysoff', { date, reason });
      if (res.data.data.affected) toast.info(res.data.message); else toast.success(res.data.message);
      setDate(''); setReason(''); load();
    } catch (err) { toast.error(errMsg(err)); } finally { setLoading(false); }
  };
  const remove = async (d) => {
    try { await api.delete(`/api/daysoff/${d._id}`); toast.success('Day off removed'); load(); }
    catch (err) { toast.error(errMsg(err)); }
  };

  return (
    <div className="mc-card mc-panel">
      <h2>Days off</h2>
      <p className="mc-hint" style={{ marginBottom: 12 }}>Patients cannot book you on these dates. If someone has already booked that day, decline or reschedule it from your inbox.</p>
      <form onSubmit={add} className="mc-grid2" style={{ alignItems: 'end' }}>
        <Field label="Date"><input className="mc-input" type="date" min={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Reason (optional)"><input className="mc-input" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Conference, holiday..." /></Field>
        <Button type="submit" loading={loading} icon="plus" style={{ marginBottom: 16 }}>Add day off</Button>
      </form>
      {items === null ? <Spinner /> : items.length === 0 ? <p style={{ color: 'var(--muted)' }}>No upcoming days off.</p> : items.map((d) => (
        <div className="mc-dayoff" key={d._id}>
          <div><b>{formatDay(d.date)}</b>{d.reason && <small>{d.reason}</small>}</div>
          <button className="mc-iconbtn" aria-label="Remove day off" onClick={() => remove(d)}><Icon name="trash" /></button>
        </div>
      ))}
    </div>
  );
}

/* ============ Page ============ */
export function DoctorProfile() {
  const toast = useToast();
  const [profile, setProfile] = useState(null);

  const load = useCallback(() => {
    api.get('/api/extras/doctor').then((res) => setProfile(res.data.data.profile)).catch((e) => { toast.error(errMsg(e)); setProfile(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(load, [load]);

  if (profile === null) return <Spinner />;
  if (profile === false) return <Empty icon="user" title="Profile not available" text="Your doctor profile could not be loaded." />;
  return (
    <>
      <PageHeader title="My profile" subtitle="Manage your public profile, your availability, and your reviews." />
      <div className="mc-stack" style={{ maxWidth: 860 }}>
        <ProfileForm key={profile.updatedAt} profile={profile} onSaved={load} />
        <DaysOff />
        <div className="mc-card mc-panel"><h2>My reviews</h2><ReviewList doctorId={profile._id} /></div>
      </div>
    </>
  );
}

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg, formatDate } from '../api';
import { Avatar, Badge, Button, Empty, Icon, PageHeader, Spinner, StatCard, StatusBadge, useToast } from '../ui';

const ok = (res) => (res.data.success ? res.data.data : []);

/* ---------- Overview ---------- */
export function AdminDashboard() {
  const toast = useToast();
  const [d, setD] = useState(null);

  useEffect(() => {
    Promise.all([api.get('/api/admin/getallusers'), api.get('/api/admin/getalldoctors'), api.get('/api/admin/getallAppointmentsAdmin')])
      .then(([u, doc, ap]) => setD({ users: ok(u), doctors: ok(doc), appts: ok(ap) }))
      .catch((e) => { toast.error(errMsg(e)); setD({ users: [], doctors: [], appts: [] }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!d) return <Spinner />;
  const pending = d.doctors.filter((x) => x.status === 'pending');
  const recent = [...d.appts].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 6);
  return (
    <>
      <PageHeader title="Overview" subtitle="A snapshot of MediConnect activity." />
      <div className="mc-stats">
        <StatCard icon="users" label="Total users" value={d.users.length} />
        <StatCard icon="briefcase" label="Active doctors" value={d.doctors.filter((x) => x.status === 'approved').length} tone="ok" />
        <StatCard icon="shield" label="Awaiting verification" value={pending.length} tone="warn" />
        <StatCard icon="calendar" label="Total appointments" value={d.appts.length} tone="info" />
      </div>
      <div className="mc-twocol">
        <div className="mc-card mc-panel">
          <h2>Doctor applications waiting</h2>
          {pending.length === 0 ? <p style={{ color: 'var(--muted)' }}>No applications in the queue.</p> : pending.slice(0, 5).map((x) => (
            <div key={x._id} className="mc-cell" style={{ padding: '10px 0' }}>
              <Avatar name={x.fullName} size={38} /><div><b>{x.fullName}</b><small>{x.specialization}</small></div>
            </div>
          ))}
          <Link to="/app/admin/doctors"><Button variant="soft" size="sm" style={{ marginTop: 12 }}>Manage doctors</Button></Link>
        </div>
        <div className="mc-card mc-panel">
          <h2>Latest appointments</h2>
          {recent.length === 0 ? <p style={{ color: 'var(--muted)' }}>No appointments yet.</p> : recent.map((a) => (
            <div key={a._id} className="mc-cell" style={{ padding: '10px 0', justifyContent: 'space-between' }}>
              <div><b>{a.userInfo?.fullName}</b><small>with Dr. {a.doctorInfo?.fullName} · {formatDate(a.date)}</small></div>
              <StatusBadge status={a.status} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

/* ---------- Doctors ---------- */
const DOC_FILTERS = [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']];

export function AdminDoctors() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(() => {
    api.get('/api/admin/getalldoctors')
      .then((res) => setItems(ok(res)))
      .catch((e) => { toast.error(errMsg(e)); setItems([]); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(load, [load]);

  const decide = async (doc, status) => {
    setBusyId(doc._id);
    try {
      const url = status === 'approved' ? '/api/admin/getapprove' : '/api/admin/getreject';
      const res = await api.post(url, { doctorId: doc._id, status, userid: doc.userId });
      if (res.data.success) { toast.success(status === 'approved' ? 'Doctor approved' : 'Application rejected'); load(); }
      else toast.error(res.data.message);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusyId(''); }
  };

  const list = (items || []).filter((d) => filter === 'all' || d.status === filter);
  return (
    <>
      <PageHeader title="Doctor verification" subtitle="Approve or reject doctor applications." />
      <div className="mc-chips">
        {DOC_FILTERS.map(([k, l]) => <button key={k} className={`mc-chip ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {items === null ? <Spinner /> : list.length === 0 ? <Empty icon="briefcase" title="No data" /> : (
        <div className="mc-card mc-tablewrap">
          <table className="mc-table">
            <thead><tr><th>Doctor</th><th>Specialty</th><th>Contact</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.map((d) => (
                <tr key={d._id}>
                  <td><div className="mc-cell"><Avatar name={d.fullName} size={38} /><div><b>{d.fullName}</b><small>{d.experience} yrs experience</small></div></div></td>
                  <td>{d.specialization}</td>
                  <td>{d.email}<small style={{ display: 'block', color: 'var(--muted)' }}>{d.phone}</small></td>
                  <td><StatusBadge status={d.status} /></td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {d.status !== 'approved' && <Button size="sm" icon="check" loading={busyId === d._id} onClick={() => decide(d, 'approved')}>Approve</Button>}{' '}
                    {d.status === 'pending' && <Button size="sm" variant="danger" icon="x" disabled={busyId === d._id} onClick={() => decide(d, 'rejected')}>Reject</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ---------- Users ---------- */
export function AdminUsers() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    api.get('/api/admin/getallusers').then((res) => setItems(ok(res))).catch((e) => { toast.error(errMsg(e)); setItems([]); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (items || []).filter((u) => !s || [u.fullName, u.email, u.phone].join(' ').toLowerCase().includes(s));
  }, [items, q]);

  return (
    <>
      <PageHeader title="Users" subtitle={items ? `${items.length} registered accounts` : ''} />
      <div className="mc-toolbar"><div className="mc-searchbox"><Icon name="search" /><input className="mc-input" placeholder="Search by name, email, or phone..." value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      {items === null ? <Spinner /> : list.length === 0 ? <Empty icon="users" title="No users found" /> : (
        <div className="mc-card mc-tablewrap">
          <table className="mc-table">
            <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th></tr></thead>
            <tbody>
              {list.map((u) => (
                <tr key={u._id}>
                  <td><div className="mc-cell"><Avatar name={u.fullName} size={36} /><b>{u.fullName}</b></div></td>
                  <td>{u.email}</td><td>{u.phone}</td>
                  <td>{u.type === 'admin' ? <Badge tone="info">Admin</Badge> : u.isdoctor ? <Badge tone="ok">Doctor</Badge> : <Badge>Patient</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ---------- Appointments ---------- */
export function AdminAppointments() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');

  useEffect(() => {
    api.get('/api/admin/getallAppointmentsAdmin').then((res) => setItems(ok(res))).catch((e) => { toast.error(errMsg(e)); setItems([]); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (items || [])
      .filter((a) => filter === 'all' || a.status === filter)
      .filter((a) => !s || [a.userInfo?.fullName, a.doctorInfo?.fullName].join(' ').toLowerCase().includes(s))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [items, filter, q]);

  return (
    <>
      <PageHeader title="All appointments" subtitle={items ? `${items.length} appointments recorded` : ''} />
      <div className="mc-toolbar"><div className="mc-searchbox"><Icon name="search" /><input className="mc-input" placeholder="Search by patient or doctor name..." value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      <div className="mc-chips">
        {[['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['completed', 'Completed']].map(([k, l]) => <button key={k} className={`mc-chip ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {items === null ? <Spinner /> : list.length === 0 ? <Empty icon="calendar" title="No appointments" /> : (
        <div className="mc-card mc-tablewrap">
          <table className="mc-table">
            <thead><tr><th>Patient</th><th>Doctor</th><th>Schedule</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((a) => (
                <tr key={a._id}>
                  <td><div className="mc-cell"><Avatar name={a.userInfo?.fullName} size={36} /><b>{a.userInfo?.fullName}</b></div></td>
                  <td>Dr. {a.doctorInfo?.fullName}<small style={{ display: 'block', color: 'var(--muted)' }}>{a.doctorInfo?.specialization}</small></td>
                  <td>{formatDate(a.date)}</td>
                  <td><StatusBadge status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ---------- Message log (emails / SMS) ---------- */
export function AdminMessages() {
  const toast = useToast();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/api/admin/messages').then((res) => setData(res.data.data)).catch((e) => { toast.error(errMsg(e)); setData({ config: {}, messages: [] }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!data) return <Spinner />;
  const { config, messages } = data;
  const tone = { sent: 'ok', simulated: 'warn', failed: 'bad' };
  return (
    <>
      <PageHeader title="Message log" subtitle="Confirmations and reminders sent by email and SMS." />
      <div className="mc-chips">
        <Badge tone={config.email === 'smtp' ? 'ok' : 'warn'}>Email: {config.email === 'smtp' ? 'SMTP connected' : 'not configured (simulated)'}</Badge>
        <Badge tone={config.sms === 'twilio' ? 'ok' : 'warn'}>SMS: {config.sms === 'twilio' ? 'Twilio connected' : 'not configured (simulated)'}</Badge>
      </div>
      {(config.email !== 'smtp' || config.sms !== 'twilio') && <div className="mc-infobox">When a provider is not configured in the backend .env file, messages are only recorded here (mode "simulated"). Configure SMTP and/or Twilio to send them for real.</div>}
      {messages.length === 0 ? <Empty icon="bell" title="No messages yet" text="Messages appear here when patients book and when doctors confirm appointments." /> : (
        <div className="mc-card mc-tablewrap">
          <table className="mc-table">
            <thead><tr><th>Time</th><th>Channel</th><th>To</th><th>Subject</th><th>Mode</th></tr></thead>
            <tbody>
              {messages.map((m) => (
                <tr key={m._id}>
                  <td>{formatDate(m.createdAt)}</td>
                  <td>{m.channel.toUpperCase()}</td>
                  <td>{m.to}</td>
                  <td>{m.subject}{m.error && <small style={{ display: 'block', color: 'var(--bad)' }}>{m.error}</small>}</td>
                  <td><Badge tone={tone[m.mode]}>{m.mode}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

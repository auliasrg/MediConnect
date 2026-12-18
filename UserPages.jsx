import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, errMsg, formatDate, formatDay, money, sniffFile, timingLabel } from '../api';
import { useAuth } from '../auth';
import { Avatar, Badge, Button, Empty, Field, Icon, Logo, Modal, PageHeader, Spinner, StarInput, Stars, StatusBadge, useToast } from '../ui';
import { ReviewsModal } from './Shared';
import { PatientRecordModal, RecordBadge, VisitSummaryModal } from './Records';

const pad = (n) => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isFuture = (dateStr) => new Date(String(dateStr).replace(' ', 'T') + ':00') > new Date();
export const SPECS = ['General Practice', 'Internal Medicine', 'Pediatrics', 'Obstetrics & Gynecology', 'Dentistry', 'Ophthalmology', 'ENT', 'Dermatology', 'Neurology', 'Cardiology', 'Surgery', 'Psychiatry'];

/* ---------- view / download the document uploaded by the patient ---------- */
async function fetchDocument(appt) {
  const res = await api.get('/api/doctor/getdocumentdownload', { params: { appointId: appt._id }, responseType: 'blob' });
  const { ext, mime } = await sniffFile(res.data);
  return { url: URL.createObjectURL(new Blob([res.data], { type: mime })), ext, mime };
}

async function blobErrorMessage(e) {
  try { return JSON.parse(await e.response.data.text()).message; } catch { return null; }
}

function DocButtons({ appt }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!appt.document?.path) return <span style={{ color: 'var(--muted)', fontSize: 13 }}>No document</span>;

  const run = async (preview) => {
    setBusy(true);
    try {
      const { url, ext, mime } = await fetchDocument(appt);
      if (preview && mime !== 'application/octet-stream') {
        window.open(url, '_blank');
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = `document-${(appt.userInfo?.fullName || 'patient').replace(/\s+/g, '-')}${ext ? '.' + ext : ''}`;
        document.body.appendChild(a); a.click(); a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    } catch (e) {
      toast.error((await blobErrorMessage(e)) || 'Document not found on the server');
    } finally { setBusy(false); }
  };
  return (
    <>
      <Button variant="ghost" size="sm" icon="eye" loading={busy} onClick={() => run(true)}>View</Button>
      <Button variant="ghost" size="sm" icon="download" disabled={busy} onClick={() => run(false)}>Download</Button>
    </>
  );
}

/* ============ Find doctors + booking ============ */
function BookModal({ doctor, onClose, onBooked }) {
  const toast = useToast();
  const [date, setDate] = useState(todayStr());
  const [time, setTime] = useState('');
  const [file, setFile] = useState(null);
  const [avail, setAvail] = useState(null);
  const [loading, setLoading] = useState(false);

  // ask the server which slots are free on this date (taken slots, past times, and doctor's days off)
  useEffect(() => {
    setAvail(null); setTime('');
    api.get('/api/appointments/availability', { params: { doctorId: doctor._id, date } })
      .then((res) => setAvail(res.data.data))
      .catch((e) => { toast.error(errMsg(e)); setAvail({ dayOff: null, upcomingDaysOff: [], slots: [] }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const submit = async () => {
    if (!date || !time) return toast.error('Choose a date and time first');
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('doctorId', doctor._id);
      fd.append('date', date);
      fd.append('time', time);
      if (file) fd.append('image', file);
      const res = await api.post('/api/appointments/book', fd);
      if (res.data.success) { toast.success("Request sent, waiting for the doctor's approval"); onBooked(); }
    } catch (e) {
      toast.error(errMsg(e));
      // the slot may have been taken in the meantime: reload the availability
      api.get('/api/appointments/availability', { params: { doctorId: doctor._id, date } }).then((res) => setAvail(res.data.data)).catch(() => {});
    } finally { setLoading(false); }
  };

  const slots = avail?.slots || [];
  return (
    <Modal title="Book an appointment" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={loading} disabled={!!avail?.dayOff} onClick={submit}>Send request</Button></>}>
      <div className="mc-summary">
        <Avatar name={doctor.fullName} />
        <div><b>Dr. {doctor.fullName}</b><div style={{ fontSize: 13, color: 'var(--muted)' }}>{doctor.specialization} · {money(doctor.fees)}</div></div>
      </div>
      <Field label="Date" hint={avail?.upcomingDaysOff?.length ? `Days off: ${avail.upcomingDaysOff.slice(0, 5).map((d) => formatDay(d.date)).join(', ')}` : undefined}>
        <input className="mc-input" type="date" min={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label={`Working hours ${timingLabel(doctor.timings)}`}>
        {avail === null ? <Spinner label="Checking availability..." /> : avail.dayOff ? (
          <div className="mc-warnbox" style={{ marginBottom: 0 }}>Dr. {doctor.fullName} is not available on this date{avail.dayOff.reason ? ` (${avail.dayOff.reason})` : ''}. Please choose another date.</div>
        ) : slots.length === 0 ? <span className="mc-hint">This doctor has no working hours set.</span> : (
          <>
            <div className="mc-slots">
              {slots.map((s) => (
                <button type="button" key={s.time} disabled={s.taken || s.past} title={s.taken ? 'Already booked' : s.past ? 'Time has passed' : ''} className={`mc-slot ${time === s.time ? 'active' : ''}`} style={s.taken || s.past ? { opacity: .4, cursor: 'not-allowed', textDecoration: s.taken ? 'line-through' : 'none' } : null} onClick={() => setTime(s.time)}>{s.time}</button>
              ))}
            </div>
            {slots.every((s) => s.taken || s.past) && <span className="mc-hint">No free time left on this date. Try another date.</span>}
          </>
        )}
      </Field>
      <Field label="Supporting document (optional)" hint="Medical records, lab results (PDF / image, max 5 MB).">
        <label className="mc-file">
          <Icon name="upload" /> {file ? file.name : 'Choose a file...'}
          <input type="file" accept="image/*,.pdf" onChange={(e) => setFile(e.target.files[0] || null)} />
        </label>
      </Field>
    </Modal>
  );
}

export function FindDoctors() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [doctors, setDoctors] = useState(null);
  const [ratings, setRatings] = useState({});
  const [q, setQ] = useState('');
  const [spec, setSpec] = useState('All');
  const [sort, setSort] = useState('default');
  const [booking, setBooking] = useState(null);
  const [reviewsOf, setReviewsOf] = useState(null);
  const [hasProfile, setHasProfile] = useState(true);

  useEffect(() => {
    api.get('/api/patient/profile').then((res) => setHasProfile(res.data.data.exists)).catch(() => {});
    api.get('/api/user/getalldoctorsu')
      .then((res) => setDoctors(res.data.success ? res.data.data : []))
      .catch((e) => { toast.error(errMsg(e)); setDoctors([]); });
    api.get('/api/reviews/summary').then((res) => setRatings(res.data.data || {})).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const specs = useMemo(() => ['All', ...new Set((doctors || []).map((d) => d.specialization).filter(Boolean))], [doctors]);

  const list = useMemo(() => {
    let r = (doctors || []).filter((d) => d.userId !== user._id);
    if (spec !== 'All') r = r.filter((d) => d.specialization === spec);
    const s = q.trim().toLowerCase();
    if (s) r = r.filter((d) => [d.fullName, d.specialization, d.address].join(' ').toLowerCase().includes(s));
    if (sort === 'fee-asc') r = [...r].sort((a, b) => a.fees - b.fees);
    if (sort === 'fee-desc') r = [...r].sort((a, b) => b.fees - a.fees);
    if (sort === 'exp') r = [...r].sort((a, b) => Number(b.experience) - Number(a.experience));
    if (sort === 'rating') r = [...r].sort((a, b) => (ratings[b._id]?.average || 0) - (ratings[a._id]?.average || 0) || (ratings[b._id]?.count || 0) - (ratings[a._id]?.count || 0));
    return r;
  }, [doctors, ratings, q, spec, sort, user._id]);

  return (
    <>
      <PageHeader title="Find a doctor" subtitle="Choose a verified doctor and book an appointment." />
      {!hasProfile && <div className="mc-infobox">Tip: complete your <Link to="/app/health"><b>health profile</b></Link> (allergies, conditions, emergency contact) so your doctor has the information they need.</div>}
      <div className="mc-toolbar">
        <div className="mc-searchbox">
          <Icon name="search" />
          <input className="mc-input" placeholder="Search by name, specialty, or address..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="mc-select" style={{ width: 200 }} value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="default">Default order</option>
          <option value="rating">Top rated</option>
          <option value="fee-asc">Lowest fee</option>
          <option value="fee-desc">Highest fee</option>
          <option value="exp">Most experienced</option>
        </select>
      </div>
      <div className="mc-chips">
        {specs.map((s) => <button key={s} className={`mc-chip ${spec === s ? 'active' : ''}`} onClick={() => setSpec(s)}>{s}</button>)}
      </div>

      {doctors === null ? <Spinner /> : list.length === 0 ? (
        <Empty icon="search" title="No doctors found" text={doctors.length ? 'Try changing your keywords or filters.' : 'No doctors have been approved by an admin yet.'} />
      ) : (
        <div className="mc-doctors">
          {list.map((d) => {
            const r = ratings[d._id];
            return (
              <div className="mc-card mc-doc" key={d._id}>
                <div className="mc-doc-top">
                  <Avatar name={d.fullName} size={52} />
                  <div>
                    <h3>Dr. {d.fullName}</h3>
                    <Badge tone="primary">{d.specialization}</Badge>
                  </div>
                </div>
                {r ? (
                  <div className="mc-rating"><Stars value={r.average} /> <b>{r.average}</b> ({r.count}) <button className="mc-linkbtn" onClick={() => setReviewsOf(d)}>See reviews</button></div>
                ) : <div className="mc-rating">No reviews yet</div>}
                <div className="mc-doc-meta">
                  <div><Icon name="briefcase" size={16} /> {d.experience} years of experience</div>
                  <div><Icon name="clock" size={16} /> Hours {timingLabel(d.timings)}</div>
                  <div><Icon name="pin" size={16} /> {d.address || '-'}</div>
                </div>
                <div className="mc-doc-foot">
                  <div className="mc-price"><small>Consultation fee</small>{money(d.fees)}</div>
                  <Button onClick={() => setBooking(d)}>Book</Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {booking && <BookModal doctor={booking} onClose={() => setBooking(null)} onBooked={() => { setBooking(null); navigate('/app/appointments'); }} />}
      {reviewsOf && <ReviewsModal doctor={reviewsOf} onClose={() => setReviewsOf(null)} />}
    </>
  );
}

/* ============ My appointments (as a patient) ============ */
const FILTERS = [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];
const byDateDesc = (a, b) => String(b.date).localeCompare(String(a.date));

function ReviewModal({ appt, onClose, onDone }) {
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!rating) return toast.error('Please choose a star rating');
    setLoading(true);
    try {
      const res = await api.post('/api/reviews', { appointmentId: appt._id, rating, comment });
      toast.success(res.data.message); onDone();
    } catch (e) { toast.error(errMsg(e)); } finally { setLoading(false); }
  };
  return (
    <Modal title="Rate your visit" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={loading} onClick={submit}>Submit review</Button></>}>
      <p style={{ marginBottom: 14 }}>How was your appointment with <b>Dr. {appt.docName || appt.doctorInfo?.fullName}</b>?</p>
      <StarInput value={rating} onChange={setRating} />
      <Field label="Comment (optional)" hint={`${comment.length}/500`}>
        <textarea className="mc-textarea" rows={4} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share what went well or what could be better..." style={{ marginTop: 14 }} />
      </Field>
    </Modal>
  );
}

// Printable confirmation. The print stylesheet prints only the slip.
function PrintSlip({ appt, onClose }) {
  const d = appt.doctorInfo || {};
  const rows = [
    ['Patient', `${appt.userInfo?.fullName || '-'} (${appt.userInfo?.phone || '-'})`],
    ['Doctor', `Dr. ${appt.docName || d.fullName || '-'}`],
    ['Specialty', d.specialization || '-'],
    ['Clinic address', d.address || '-'],
    ['Doctor phone', d.phone || '-'],
    ['Date & time', formatDate(appt.date)],
    ['Consultation fee', money(d.fees)],
    ['Status', (appt.status || '').toUpperCase()],
  ];
  return (
    <Modal wide title="Appointment confirmation" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button icon="printer" onClick={() => window.print()}>Print</Button></>}>
      <div className="mc-slip">
        <div className="mc-slip-head"><Logo /><div className="mc-slip-ref">Reference<b>{String(appt._id).slice(-8).toUpperCase()}</b></div></div>
        <table><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody></table>
        <div className="mc-slip-foot">Please arrive 10 minutes early and bring a valid ID and any medical documents. Show this confirmation at the clinic.</div>
      </div>
    </Modal>
  );
}

export function MyAppointments() {
  const navigate = useNavigate();
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [extras, setExtras] = useState({ reviews: {}, notes: {} });
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState('');
  const [reviewing, setReviewing] = useState(null);
  const [viewNote, setViewNote] = useState(null);
  const [printing, setPrinting] = useState(null);

  const load = useCallback(() => {
    api.get('/api/user/getuserappointments')
      .then((res) => setItems(res.data.success ? [...res.data.data].sort(byDateDesc) : []))
      .catch((e) => { toast.error(errMsg(e)); setItems([]); });
    api.get('/api/extras/patient').then((res) => setExtras(res.data.data)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(load, [load]);

  const cancel = async (a) => {
    if (!window.confirm('Cancel this appointment?')) return;
    setBusyId(a._id);
    try { const res = await api.post(`/api/appointments/${a._id}/cancel`); toast.success(res.data.message); load(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusyId(''); }
  };

  const list = (items || []).filter((a) => filter === 'all' || a.status === filter);
  return (
    <>
      <PageHeader title="My appointments" subtitle="History and status of your appointment requests." actions={<Button icon="plus" onClick={() => navigate('/app/doctors')}>New appointment</Button>} />
      <div className="mc-chips">
        {FILTERS.map(([k, l]) => <button key={k} className={`mc-chip ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {items === null ? <Spinner /> : list.length === 0 ? (
        <Empty icon="calendar" title="No appointments yet" text="Find a doctor and book your first appointment." action={<Button onClick={() => navigate('/app/doctors')} style={{ marginTop: 14 }}>Find doctors</Button>} />
      ) : (
        <div className="mc-list">
          {list.map((a) => {
            const review = extras.reviews[a._id];
            const note = extras.notes[a._id];
            return (
              <div className="mc-card mc-appt" key={a._id}>
                <Avatar name={a.docName || a.doctorInfo?.fullName} />
                <div className="mc-appt-main">
                  <h3>Dr. {a.docName || a.doctorInfo?.fullName}</h3>
                  <p>{a.doctorInfo?.specialization} · {formatDate(a.date)}</p>
                  {review && <div className="mc-rating">Your rating: <Stars value={review.rating} size={14} /></div>}
                </div>
                <StatusBadge status={a.status} />
                <div className="mc-appt-actions">
                  <DocButtons appt={a} />
                  {note && <Button size="sm" variant="soft" icon="file" onClick={() => setViewNote({ appt: a, note })}>Visit summary</Button>}
                  {['approved', 'completed'].includes(a.status) && <Button size="sm" variant="ghost" icon="printer" onClick={() => setPrinting(a)}>Print</Button>}
                  {a.status === 'completed' && !review && <Button size="sm" icon="star" onClick={() => setReviewing(a)}>Rate</Button>}
                  {['pending', 'approved'].includes(a.status) && isFuture(a.date) && <Button size="sm" variant="danger" icon="x" loading={busyId === a._id} onClick={() => cancel(a)}>Cancel</Button>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {reviewing && <ReviewModal appt={reviewing} onClose={() => setReviewing(null)} onDone={() => { setReviewing(null); load(); }} />}
      {viewNote && <VisitSummaryModal appt={viewNote.appt} visit={viewNote.note} onClose={() => setViewNote(null)} />}
      {printing && <PrintSlip appt={printing} onClose={() => setPrinting(null)} />}
    </>
  );
}

/* ============ Doctor inbox ============ */
export function DoctorInbox() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [notes, setNotes] = useState({});
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState('');
  const [editing, setEditing] = useState(null);

  const load = useCallback(() => {
    api.get('/api/doctor/getdoctorappointments')
      .then((res) => setItems(res.data.success ? [...res.data.data].sort(byDateDesc) : []))
      .catch((e) => { toast.error(errMsg(e)); setItems([]); });
    api.get('/api/extras/doctor').then((res) => setNotes(res.data.data.notes || {})).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(load, [load]);

  const setStatus = async (a, status) => {
    setBusyId(a._id);
    try {
      const res = await api.post('/api/doctor/handlestatus', { userid: a.userInfo._id, appointmentId: a._id, status });
      if (res.data.success) { toast.success('Status updated, the patient will be notified'); load(); }
      else toast.error(res.data.message || 'Could not update the status');
    } catch (e) { toast.error(errMsg(e)); } finally { setBusyId(''); }
  };

  const count = (s) => (items || []).filter((a) => a.status === s).length;
  const list = (items || []).filter((a) => filter === 'all' || a.status === filter);
  return (
    <>
      <PageHeader title="Incoming appointments" subtitle={items ? `${count('pending')} request(s) waiting for your decision` : ''} />
      <div className="mc-chips">
        {FILTERS.map(([k, l]) => <button key={k} className={`mc-chip ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {items === null ? <Spinner /> : list.length === 0 ? (
        <Empty icon="calendar" title="No appointments" text="Requests from patients will appear here." />
      ) : (
        <div className="mc-list">
          {list.map((a) => (
            <div className="mc-card mc-appt" key={a._id}>
              <Avatar name={a.userInfo?.fullName} />
              <div className="mc-appt-main">
                <h3>{a.userInfo?.fullName}</h3>
                <p>{formatDate(a.date)} · {a.userInfo?.phone}</p>
                {notes[a._id] && <RecordBadge />}
              </div>
              <StatusBadge status={a.status} />
              <div className="mc-appt-actions">
                <DocButtons appt={a} />
                {a.status === 'pending' && <>
                  <Button size="sm" icon="check" loading={busyId === a._id} onClick={() => setStatus(a, 'approved')}>Approve</Button>
                  <Button size="sm" variant="danger" icon="x" disabled={busyId === a._id} onClick={() => setStatus(a, 'rejected')}>Decline</Button>
                </>}
                {a.status === 'approved' && <Button size="sm" variant="soft" icon="check" loading={busyId === a._id} onClick={() => setStatus(a, 'completed')}>Mark as completed</Button>}
                {['approved', 'completed'].includes(a.status) && <Button size="sm" variant="ghost" icon="file" onClick={() => setEditing(a)}>Patient record</Button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {editing && <PatientRecordModal appt={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </>
  );
}

/* ============ Notifications ============ */
export function Notifications() {
  const { user, refresh, save } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState('');

  useEffect(() => { refresh(); }, [refresh]);

  const act = async (kind) => {
    setBusy(kind);
    try {
      const url = kind === 'read' ? '/api/user/getallnotification' : '/api/user/deleteallnotification';
      const res = await api.post(url, {});
      if (res.data.success) { save(res.data.data); toast.success(res.data.message); }
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(''); }
  };

  const unread = [...(user.notification || [])].reverse();
  const read = [...(user.seennotification || [])].reverse();
  return (
    <>
      <PageHeader title="Notifications" subtitle={`${unread.length} unread`} actions={<>
        <Button variant="soft" icon="check" disabled={!unread.length} loading={busy === 'read'} onClick={() => act('read')}>Mark all as read</Button>
        <Button variant="danger" disabled={!unread.length && !read.length} loading={busy === 'del'} onClick={() => act('del')}>Delete all</Button>
      </>} />
      {!unread.length && !read.length ? <Empty icon="bell" title="No notifications yet" text="Appointment updates will appear here." /> : (
        <div className="mc-list">
          {unread.map((n, i) => <div className="mc-card mc-notif" key={`u${i}`}><Icon name="bell" /><p>{n.message}</p></div>)}
          {read.map((n, i) => <div className="mc-card mc-notif read" key={`r${i}`}><Icon name="check" /><p>{n.message}</p></div>)}
        </div>
      )}
    </>
  );
}

/* ============ Apply as a doctor ============ */
export function ApplyDoctor() {
  const { user } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ fullName: user.fullName || '', phone: user.phone || '', email: user.email || '', address: '', specialization: '', experience: '', fees: '', start: '09:00', end: '17:00' });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (f.end <= f.start) return toast.error('End time must be after the start time');
    setLoading(true);
    try {
      const { start, end, ...rest } = f;
      const res = await api.post('/api/user/registerdoc', { doctor: { ...rest, timings: [start, end] }, userId: user._id });
      if (res.data.success) setSent(true); else toast.error(res.data.message);
    } catch (err) { toast.error(errMsg(err)); } finally { setLoading(false); }
  };

  if (sent) return <Empty icon="check" title="Application submitted" text="An admin will review your application. You will be notified once it is approved." />;
  return (
    <>
      <PageHeader title="Apply as a doctor" subtitle="Fill in your professional details. An admin will verify them before your profile is listed." />
      <form className="mc-card mc-panel" style={{ maxWidth: 760 }} onSubmit={submit}>
        <div className="mc-grid2">
          <Field label="Full name"><input className="mc-input" required value={f.fullName} onChange={set('fullName')} /></Field>
          <Field label="Phone"><input className="mc-input" required value={f.phone} onChange={set('phone')} /></Field>
          <Field label="Email"><input className="mc-input" type="email" required value={f.email} onChange={set('email')} /></Field>
          <Field label="Practice address"><input className="mc-input" required value={f.address} onChange={set('address')} /></Field>
          <Field label="Specialty"><input className="mc-input" required list="mc-specs" value={f.specialization} onChange={set('specialization')} placeholder="Choose or type" /></Field>
          <Field label="Experience (years)"><input className="mc-input" type="number" min="0" required value={f.experience} onChange={set('experience')} /></Field>
          <Field label="Consultation fee (IDR)"><input className="mc-input" type="number" min="0" required value={f.fees} onChange={set('fees')} /></Field>
          <div className="mc-grid2">
            <Field label="Start time"><input className="mc-input" type="time" required value={f.start} onChange={set('start')} /></Field>
            <Field label="End time"><input className="mc-input" type="time" required value={f.end} onChange={set('end')} /></Field>
          </div>
        </div>
        <datalist id="mc-specs">{SPECS.map((s) => <option key={s} value={s} />)}</datalist>
        <Button type="submit" size="lg" loading={loading}>Submit application</Button>
      </form>
    </>
  );
}

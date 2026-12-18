import React, { useEffect, useState } from 'react';
import { api, errMsg, formatDate, formatDay } from '../api';
import { Badge, Button, Field, Icon, Logo, Modal, Spinner, useToast } from '../ui';

const pad = (n) => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const ageOf = (dob) => { if (!dob) return ''; const b = new Date(`${dob}T00:00:00`); const n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--; return a >= 0 ? `${a} years` : ''; };

/* ---------- read-only view of one visit record ---------- */
function VisitView({ visit }) {
  if (visit.unreadable) return <p className="mc-hint">This record could not be decrypted.</p>;
  const Sec = ({ title, children }) => (children ? <div className="mc-sec"><h5>{title}</h5>{children}</div> : null);
  const fu = visit.followUp || {};
  return (
    <>
      <Sec title="Observations">{visit.observations && <p>{visit.observations}</p>}</Sec>
      <Sec title="Diagnosis">{visit.diagnosis && <p>{visit.diagnosis}</p>}</Sec>
      {visit.prescriptions?.length > 0 && (
        <div className="mc-sec"><h5>Prescribed medication</h5>
          <table className="mc-rxtable"><thead><tr><th>Medicine</th><th>Dosage</th><th>Frequency</th><th>Duration</th></tr></thead>
            <tbody>{visit.prescriptions.map((r, i) => <tr key={i}><td><b>{r.medicine}</b>{r.instructions && <div style={{ color: '#64748b' }}>{r.instructions}</div>}</td><td>{r.dosage}</td><td>{r.frequency}</td><td>{r.duration}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <Sec title="Recommended follow-up">{(fu.recommendation || fu.date) && <p>{fu.recommendation}{fu.date ? `${fu.recommendation ? ' — ' : ''}Follow-up date: ${formatDay(fu.date)}` : ''}</p>}</Sec>
      <Sec title="Advice / summary">{visit.note && <p>{visit.note}</p>}</Sec>
    </>
  );
}

/* ---------- patient: printable visit summary ---------- */
export function VisitSummaryModal({ appt, visit, onClose }) {
  const d = appt.doctorInfo || {};
  return (
    <Modal wide title="Visit summary" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button icon="printer" onClick={() => window.print()}>Print</Button></>}>
      <div className="mc-slip">
        <div className="mc-slip-head"><Logo /><div className="mc-slip-ref">Visit summary<b>{String(appt._id).slice(-8).toUpperCase()}</b></div></div>
        <table style={{ marginBottom: 14 }}><tbody>
          <tr><td>Patient</td><td>{appt.userInfo?.fullName}</td></tr>
          <tr><td>Doctor</td><td>Dr. {appt.docName || d.fullName} ({d.specialization})</td></tr>
          <tr><td>Date & time</td><td>{formatDate(appt.date)}</td></tr>
        </tbody></table>
        <VisitView visit={visit} />
        <div className="mc-slip-foot">Last updated {formatDate(visit.updatedAt)}. This summary is for your information. Contact the clinic if you have questions about your treatment.</div>
      </div>
    </Modal>
  );
}

/* ---------- doctor: patient record (this visit / health profile / previous visits) ---------- */
const EMPTY = { observations: '', diagnosis: '', prescriptions: [], followUp: { recommendation: '', date: '' }, note: '' };
const EMPTY_RX = { medicine: '', dosage: '', frequency: '', duration: '', instructions: '' };

function VisitForm({ appt, initial, onSaved, onCancel }) {
  const toast = useToast();
  const [f, setF] = useState({ ...EMPTY, ...initial, followUp: { ...EMPTY.followUp, ...(initial?.followUp || {}) }, prescriptions: (initial?.prescriptions || []).map((r) => ({ ...EMPTY_RX, ...r })) });
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setRx = (i, k, v) => setF({ ...f, prescriptions: f.prescriptions.map((r, j) => (j === i ? { ...r, [k]: v } : r)) });

  const save = async () => {
    setLoading(true);
    try {
      const res = await api.put(`/api/notes/${appt._id}`, f);
      toast.success(res.data.message); onSaved();
    } catch (e) { toast.error(errMsg(e)); } finally { setLoading(false); }
  };

  return (
    <>
      <Field label="Observations"><textarea className="mc-textarea" rows={3} maxLength={2000} value={f.observations} onChange={set('observations')} placeholder="Key findings, vitals, symptoms..." /></Field>
      <Field label="Diagnosis"><input className="mc-input" maxLength={300} value={f.diagnosis} onChange={set('diagnosis')} /></Field>
      <div className="mc-label" style={{ marginBottom: 6 }}>Prescribed medication</div>
      {f.prescriptions.map((r, i) => (
        <div className="mc-rx" key={i}>
          <div className="mc-rx-grid">
            <input className="mc-input" placeholder="Medicine *" value={r.medicine} onChange={(e) => setRx(i, 'medicine', e.target.value)} />
            <input className="mc-input" placeholder="Dosage" value={r.dosage} onChange={(e) => setRx(i, 'dosage', e.target.value)} />
            <input className="mc-input" placeholder="Frequency" value={r.frequency} onChange={(e) => setRx(i, 'frequency', e.target.value)} />
            <input className="mc-input" placeholder="Duration" value={r.duration} onChange={(e) => setRx(i, 'duration', e.target.value)} />
          </div>
          <div className="mc-rx-foot">
            <input className="mc-input" placeholder="Instructions (e.g. take after meals)" value={r.instructions} onChange={(e) => setRx(i, 'instructions', e.target.value)} />
            <button type="button" className="mc-iconbtn" aria-label="Remove medication" onClick={() => setF({ ...f, prescriptions: f.prescriptions.filter((_, j) => j !== i) })}><Icon name="trash" /></button>
          </div>
        </div>
      ))}
      <Button variant="soft" size="sm" icon="plus" disabled={f.prescriptions.length >= 15} onClick={() => setF({ ...f, prescriptions: [...f.prescriptions, { ...EMPTY_RX }] })} style={{ marginBottom: 16 }}>Add medication</Button>
      <div className="mc-grid2">
        <Field label="Recommended follow-up"><input className="mc-input" maxLength={1000} value={f.followUp.recommendation} onChange={(e) => setF({ ...f, followUp: { ...f.followUp, recommendation: e.target.value } })} placeholder="e.g. Blood test and review" /></Field>
        <Field label="Follow-up date (optional)"><input className="mc-input" type="date" min={todayStr()} value={f.followUp.date} onChange={(e) => setF({ ...f, followUp: { ...f.followUp, date: e.target.value } })} /></Field>
      </div>
      <Field label="Advice / summary for the patient"><textarea className="mc-textarea" rows={3} maxLength={2000} value={f.note} onChange={set('note')} placeholder="Lifestyle advice, warning signs, next steps..." /></Field>
      <p className="mc-hint" style={{ marginBottom: 12 }}>The patient can read this in their appointment history. Clear every field and save to remove the record.</p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}><Button variant="ghost" onClick={onCancel}>Cancel</Button><Button loading={loading} onClick={save}>Save visit record</Button></div>
    </>
  );
}

function ProfileView({ profile, unreadable }) {
  if (unreadable) return <p className="mc-hint">The health profile could not be decrypted.</p>;
  if (!profile) return <p style={{ color: 'var(--muted)' }}>This patient has not filled in a health profile yet.</p>;
  const ec = profile.emergencyContact || {};
  const row = (k, v) => (v ? <><dt>{k}</dt><dd>{v}</dd></> : null);
  return (
    <>
      {profile.allergies.length > 0 && <div className="mc-allergy"><b>Allergies:</b> {profile.allergies.join(', ')}</div>}
      <dl className="mc-kv">
        {row('Date of birth', profile.dateOfBirth && `${formatDay(profile.dateOfBirth)} (${ageOf(profile.dateOfBirth)})`)}
        {row('Gender', profile.gender && profile.gender[0].toUpperCase() + profile.gender.slice(1))}
        {row('Blood type', profile.bloodType)}
        {row('Medical conditions', profile.conditions.join(', '))}
        {row('Current medications', profile.medications.join(', '))}
        {row('Emergency contact', ec.name && `${ec.name}${ec.phone ? ` · ${ec.phone}` : ''}`)}
        {row('Address', profile.address)}
        {row('Notes', profile.notes)}
      </dl>
    </>
  );
}

export function PatientRecordModal({ appt, onClose, onSaved }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('visit');

  useEffect(() => {
    api.get(`/api/patients/${appt.userInfo._id}/record`)
      .then((res) => setData(res.data.data))
      .catch((e) => { toast.error(errMsg(e)); onClose(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = data?.visits.find((v) => String(v.appointmentId) === String(appt._id));
  const previous = (data?.visits || []).filter((v) => String(v.appointmentId) !== String(appt._id));
  return (
    <Modal wide title={`Patient record: ${appt.userInfo?.fullName}`} onClose={onClose}>
      {!data ? <Spinner /> : (
        <>
          {data.profile?.allergies?.length > 0 && <div className="mc-allergy"><b>Allergies:</b> {data.profile.allergies.join(', ')}</div>}
          <div className="mc-tabs">
            {[['visit', `This visit (${formatDate(appt.date)})`], ['profile', 'Health profile'], ['history', `Previous visits (${previous.length})`]].map(([k, l]) => (
              <button key={k} className={`mc-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>
          {tab === 'visit' && <VisitForm appt={appt} initial={current} onSaved={onSaved} onCancel={onClose} />}
          {tab === 'profile' && <ProfileView profile={data.profile} unreadable={data.profileUnreadable} />}
          {tab === 'history' && (previous.length === 0 ? <p style={{ color: 'var(--muted)' }}>No earlier visit records written by you for this patient.</p> : previous.map((v) => (
            <div className="mc-visit" key={v.appointmentId}><h4>{formatDate(v.date)}</h4><VisitView visit={v} /></div>
          )))}
        </>
      )}
    </Modal>
  );
}

export const RecordBadge = () => <Badge tone="info">Record added</Badge>;

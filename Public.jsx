import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, errMsg } from '../api';
import { useAuth } from '../auth';
import { Button, Field, Icon, Logo, useToast } from '../ui';
import landingArt from '../assets/landing-illustration.png';
import loginArt from '../assets/login-illustration.png';

/* ============ Landing ============ */
export function Landing() {
  const { user } = useAuth();
  if (user) return <Navigate to="/app" replace />;
  return (
    <div className="mc-pub">
      <div className="mc-hero">
        <nav className="mc-pubnav">
          <Logo light outline />
          <div className="mc-pubnav-links">
            <Link to="/login" className="mc-textlink">Log in</Link>
            <Link to="/register" className="mc-pubbtn">Sign up</Link>
          </div>
        </nav>
        <div className="mc-hero-inner">
          <div>
            <h1>Book a doctor, simply and clearly.</h1>
            <p>Find the right doctor, pick a time slot, upload your medical documents, and track your appointment status in one place.</p>
            <div className="mc-hero-btns">
              <Link to="/register" className="mc-pubbtn lg">Get started <Icon name="arrow" size={16} /></Link>
              <Link to="/login" className="mc-pubbtn lg outline">I already have an account</Link>
            </div>
          </div>
          <img className="mc-hero-art" src={landingArt} alt="A doctor and a nurse reviewing appointments on a calendar" />
        </div>
      </div>

      <section className="mc-section">
        <h2>Built for every role</h2>
        <p>Patients, doctors, and admins each get their own workspace.</p>
        <div className="mc-features">
          {[
            ['user', 'For Patients', 'Find doctors, book appointments, keep your health profile, and follow your history, reminders, and visit summaries.'],
            ['briefcase', 'For Doctors', 'Receive appointment requests, approve or decline them, set your days off, and keep patient records.'],
            ['shield', 'For Admins', 'Verify doctor applications and oversee all users, appointments, and messages.'],
          ].map(([ic, t, s]) => (
            <div className="mc-card mc-feature" key={t}>
              <div className="mc-feature-head"><Icon name={ic} size={22} /><h3>{t}</h3></div>
              <p>{s}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mc-section" style={{ paddingTop: 0 }}>
        <h2>How it works</h2>
        <p>Three steps from searching to consulting.</p>
        <div className="mc-steps">
          {[['Sign up & log in', 'Create a patient account in seconds.'], ['Choose a doctor & time', 'Pick an available slot and attach your documents.'], ['Wait for confirmation', 'The doctor approves and you get a message and a reminder.']].map(([t, s]) => (
            <div className="mc-card mc-step" key={t}><h3>{t}</h3><p>{s}</p></div>
          ))}
        </div>
      </section>

      <div className="mc-footer">© {new Date().getFullYear()} MediConnect</div>
    </div>
  );
}

/* ============ Shared layout for log in / sign up ============ */
const AuthLayout = ({ title, subtitle, children, footer }) => (
  <div className="mc-auth mc-pub">
    <div className="mc-auth-side">
      <Link to="/"><Logo light outline /></Link>
      <div className="mc-auth-center">
        <img className="mc-auth-art" src={loginArt} alt="Two doctors next to an appointment calendar" />
        <h2>Your health, well scheduled.</h2>
        <p>One app to find doctors, book appointments, and follow their status.</p>
      </div>
      <small>© {new Date().getFullYear()} MediConnect</small>
    </div>
    <div className="mc-auth-form">
      <div className="mc-auth-box">
        <h1>{title}</h1>
        <p>{subtitle}</p>
        {children}
        <p style={{ marginTop: 20, textAlign: 'center', fontSize: 14, color: 'var(--muted)' }}>{footer}</p>
      </div>
    </div>
  </div>
);

/* ============ Login ============ */
export function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice] = useState(() => sessionStorage.getItem('mc-notice'));
  useEffect(() => () => sessionStorage.removeItem('mc-notice'), []);

  if (user) return <Navigate to="/app" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login(form.email.trim(), form.password);
      if (res.success) {
        toast.success('Logged in');
        navigate('/app', { replace: true });
      } else setError(res.message || 'Incorrect email or password');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to continue." footer={<>Don't have an account? <Link to="/register"><b>Sign up</b></Link></>}>
      <form onSubmit={submit}>
        {notice && <div className="mc-infobox">{notice}</div>}
        {error && <div className="mc-error">{error}</div>}
        <Field label="Email"><input className="mc-input" type="email" required autoFocus value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@email.com" /></Field>
        <Field label="Password"><input className="mc-input" type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" /></Field>
        <Button type="submit" size="lg" loading={loading} style={{ width: '100%' }}>Log in</Button>
      </form>
    </AuthLayout>
  );
}

/* ============ Register ============ */
export function Register() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ fullName: '', email: '', password: '', phone: '', type: 'user' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (user) return <Navigate to="/app" replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 6) return setError('Password must be at least 6 characters');
    setLoading(true);
    try {
      const res = await api.post('/api/user/register', { ...form, email: form.email.trim() });
      if (res.data.success) {
        toast.success('Registration successful, please log in');
        navigate('/login');
      } else setError(res.data.message);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Create an account" subtitle="Sign up as a patient to start booking doctors." footer={<>Already have an account? <Link to="/login"><b>Log in</b></Link></>}>
      <form onSubmit={submit}>
        {error && <div className="mc-error">{error}</div>}
        <Field label="Full name"><input className="mc-input" required value={form.fullName} onChange={set('fullName')} /></Field>
        <Field label="Email"><input className="mc-input" type="email" required value={form.email} onChange={set('email')} /></Field>
        <div className="mc-grid2">
          <Field label="Phone number"><input className="mc-input" required inputMode="tel" value={form.phone} onChange={set('phone')} /></Field>
          <Field label="Password"><input className="mc-input" type="password" required value={form.password} onChange={set('password')} /></Field>
        </div>
        <Button type="submit" size="lg" loading={loading} style={{ width: '100%' }}>Sign up</Button>
      </form>
    </AuthLayout>
  );
}

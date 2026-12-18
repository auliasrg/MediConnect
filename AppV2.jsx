import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import './v2.css';
import { AuthProvider, useAuth } from './auth';
import { Avatar, Icon, Logo, Spinner, ToastProvider } from './ui';
import { Landing, Login, Register } from './pages/Public';
import { ApplyDoctor, DoctorInbox, FindDoctors, MyAppointments, Notifications } from './pages/UserPages';
import { DoctorProfile } from './pages/DoctorProfile';
import { AdminAppointments, AdminDoctors, AdminDashboard, AdminMessages, AdminUsers } from './pages/AdminPages';
import { HealthProfile } from './pages/Health';

/* Sidebar menu per role */
const menuFor = (user) => {
  if (user.type === 'admin') {
    return [
      ['/app/admin', 'grid', 'Overview', true],
      ['/app/admin/doctors', 'briefcase', 'Doctor verification'],
      ['/app/admin/users', 'users', 'Users'],
      ['/app/admin/appointments', 'calendar', 'Appointments'],
      ['/app/admin/messages', 'file', 'Message log'],
      ['/app/notifications', 'bell', 'Notifications'],
    ];
  }
  if (user.isdoctor) {
    return [
      ['/app/inbox', 'calendar', 'Incoming appointments'],
      ['/app/profile', 'user', 'My profile'],
      ['/app/doctors', 'search', 'Find doctors'],
      ['/app/appointments', 'clock', 'My appointments'],
      ['/app/health', 'heart', 'Health profile'],
      ['/app/notifications', 'bell', 'Notifications'],
    ];
  }
  return [
    ['/app/doctors', 'search', 'Find doctors'],
    ['/app/appointments', 'calendar', 'My appointments'],
    ['/app/health', 'heart', 'Health profile'],
    ['/app/notifications', 'bell', 'Notifications'],
    ['/app/apply', 'briefcase', 'Apply as a doctor'],
  ];
};

const homeFor = (user) => (user.type === 'admin' ? '/app/admin' : user.isdoctor ? '/app/inbox' : '/app/doctors');
const roleLabel = (u) => (u.type === 'admin' ? 'Admin' : u.isdoctor ? 'Doctor' : 'Patient');

function Shell() {
  const { user, ready, logout, refresh } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  // on every page change: close the mobile menu and refresh the user (doctor status, new notifications)
  useEffect(() => { setOpen(false); refresh(); }, [loc.pathname, refresh]);

  if (!ready) return <Spinner label="Getting things ready..." />;
  if (!user) return <Navigate to="/login" replace />;

  const unread = (user.notification || []).length;
  return (
    <div className="mc-shell">
      <div className={`mc-scrim ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />
      <aside className={`mc-sidebar ${open ? 'open' : ''}`}>
        <Logo light />
        <nav className="mc-nav">
          {menuFor(user).map(([to, icon, label, end]) => (
            <NavLink key={to} to={to} end={!!end} className={({ isActive }) => `mc-navlink ${isActive ? 'active' : ''}`}>
              <Icon name={icon} /> {label}
              {to === '/app/notifications' && unread > 0 && <span className="mc-navbadge">{unread}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="mc-sidefoot">
          <div className="mc-sideuser">
            <Avatar name={user.fullName} size={38} />
            <div><b>{user.fullName}</b><small>{roleLabel(user)}</small></div>
          </div>
          <a className="mc-navlink" href="/login" onClick={(e) => { e.preventDefault(); logout(); }}><Icon name="logout" /> Log out</a>
        </div>
      </aside>
      <div className="mc-main">
        <div className="mc-topbar">
          <button className="mc-iconbtn" onClick={() => setOpen(true)} aria-label="Menu"><Icon name="menu" size={22} /></button>
          <Logo />
          <NavLink to="/app/notifications" className="mc-iconbtn" aria-label="Notifications">
            <Icon name="bell" size={22} />{unread > 0 && <span className="mc-navbadge" style={{ position: 'absolute', top: 0, right: 0 }}>{unread}</span>}
          </NavLink>
        </div>
        <main className="mc-content"><Outlet /></main>
      </div>
    </div>
  );
}

// Pages for specific roles; anyone else is sent to the home page of their own role
const Guard = ({ allow, children }) => {
  const { user } = useAuth();
  const role = user.type === 'admin' ? 'admin' : user.isdoctor ? 'doctor' : 'patient';
  return allow.includes(role) ? children : <Navigate to={homeFor(user)} replace />;
};

const AppIndex = () => {
  const { user } = useAuth();
  return <Navigate to={homeFor(user)} replace />;
};

export default function AppV2() {
  return (
    <div className="mc-root">
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              {/* old addresses still redirect to the new app */}
              <Route path="/userhome/*" element={<Navigate to="/app" replace />} />
              <Route path="/adminhome" element={<Navigate to="/app" replace />} />

              <Route path="/app" element={<Shell />}>
                <Route index element={<AppIndex />} />
                <Route path="doctors" element={<Guard allow={['patient', 'doctor']}><FindDoctors /></Guard>} />
                <Route path="appointments" element={<Guard allow={['patient', 'doctor']}><MyAppointments /></Guard>} />
                <Route path="inbox" element={<Guard allow={['doctor']}><DoctorInbox /></Guard>} />
                <Route path="health" element={<Guard allow={['patient', 'doctor']}><HealthProfile /></Guard>} />
                <Route path="profile" element={<Guard allow={['doctor']}><DoctorProfile /></Guard>} />
                <Route path="apply" element={<Guard allow={['patient']}><ApplyDoctor /></Guard>} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="admin" element={<Guard allow={['admin']}><AdminDashboard /></Guard>} />
                <Route path="admin/doctors" element={<Guard allow={['admin']}><AdminDoctors /></Guard>} />
                <Route path="admin/users" element={<Guard allow={['admin']}><AdminUsers /></Guard>} />
                <Route path="admin/messages" element={<Guard allow={['admin']}><AdminMessages /></Guard>} />
                <Route path="admin/appointments" element={<Guard allow={['admin']}><AdminAppointments /></Guard>} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

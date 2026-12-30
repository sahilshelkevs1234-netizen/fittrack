import { useEffect, useState } from 'react';
import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import { LogOut, Leaf, Search, Bell, ChevronDown, Menu, X, ArrowRight, CalendarDays } from 'lucide-react';
import { useAuth } from './authContext';
import { navItems } from './navigation';
import { displayDate, localDate, formatNumber } from './data';

export function Logo({ light = false }) {
  return <Link to="/welcome" className={'logo ' + (light ? 'logo-light' : '')}><span className="logo-mark"><Leaf size={29} strokeWidth={2.5}/></span><span><b>FitTrack</b><small>Live Healthy. Stay Fit.</small></span></Link>;
}
export function Sidebar({ open, close }) {
  const navigate = useNavigate();
  const auth = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      if (auth?.logout) await auth.logout();
    } catch {
      auth?.clearSession?.();
    } finally {
      setLoggingOut(false);
      close();
      navigate('/login', { replace: true });
    }
  }
  return <><div className={'scrim ' + (open ? 'visible' : '')} onClick={close}/><aside className={'sidebar ' + (open ? 'open' : '')}>
    <div className="side-logo"><Logo light/><button className="mobile-close icon-button" onClick={close} aria-label="Close menu"><X size={21}/></button></div>
    <nav>{navItems.map(([path, label, Icon]) => <NavLink key={path} to={path} onClick={close} className={({isActive}) => 'nav-item ' + (isActive ? 'active' : '')}><Icon size={21}/><span>{label}</span></NavLink>)}</nav>
    <div className="side-divider"/><button className="nav-item logout" onClick={handleLogout} disabled={loggingOut}><LogOut size={21}/>{loggingOut ? 'Logging out...' : 'Logout'}</button>
    <div className="side-art"><Botanical/><p>‘A healthier you,<br/> a happier you!</p><span>♥</span></div>
  </aside></>;
}
function Botanical() {
  return <svg viewBox="0 0 180 205" aria-hidden="true"><g fill="#4d955c"><path d="M88 193C66 165 52 146 26 128c-2 23 16 43 44 49-17-17-27-28-34-36 23 17 36 36 52 52Z"/><path d="M91 194c15-32 37-49 67-62-1 27-26 48-55 51 17-13 31-29 39-38-24 17-39 33-51 49Z"/><path d="M82 191c-22-12-51-10-75 5 26 5 55 2 75-5Z"/>
    <path d="M105 18c-7-3-15 1-16 9-1 7 3 12 9 14l-5 7-16 4-16 13-10 20 7 5 16-20 15-7-9 29-15 20-16 35-12 14 2 7 17-3 11-14 19-27 17-16 14 19-7 28-1 15 13 2 6-17 9-32-13-32 7-28 12 11 8-3 10-24-7-4-12 17-16-18-13-5 4-9c8-5 9-16 1-21Z"/></g></svg>;
}
export function Topbar({ onMenu }) {
  const auth = useAuth();
  const [query, setQuery] = useState('');
  const [menu, setMenu] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      if (auth?.logout) await auth.logout();
    } catch {
      auth?.clearSession?.();
    } finally {
      setLoggingOut(false);
      setMenu('');
      navigate('/login', { replace: true });
    }
  }
  useEffect(() => {
    setQuery('');
    setMenu('');
  }, [location.pathname]);
  useEffect(() => {
    function closeMenus(event) {
      if (event.type === 'pointerdown' && !event.target.closest?.('.popover-wrap')) setMenu('');
      if (event.key === 'Escape') { setMenu(''); setQuery(''); }
    }
    document.addEventListener('pointerdown', closeMenus);
    document.addEventListener('keydown', closeMenus);
    return () => {
      document.removeEventListener('pointerdown', closeMenus);
      document.removeEventListener('keydown', closeMenus);
    };
  }, []);
  const searchItems = navItems;
  const results = query.trim() ? searchItems.filter(([,label]) => label.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 6) : [];
  const displayName = auth?.user?.name || 'Account';
  const initials = displayName.split(' ').filter(Boolean).map(n => n[0]).slice(0,2).join('').toUpperCase() || '?';
  return <header className="topbar"><button className="icon-button menu-toggle" onClick={onMenu} aria-label="Open navigation"><Menu/></button>
    <div className="search-wrap" onBlur={e => {if (!e.currentTarget.contains(e.relatedTarget)) setQuery('');}}><Search size={20}/><input aria-label="Search foods, workouts and pages" placeholder="Search foods, workouts..." value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if(e.key === 'Enter' && results[0]) { navigate(results[0][0]); setQuery(''); } if(e.key === 'Escape') setQuery(''); }}/>{query && <div className="popover search-results">{results.length ? results.map(([path,label],i) => <button key={path + label + i} onClick={() => {navigate(path); setQuery('');}}>{label}</button>) : <span>No matching results</span>}</div>}</div>
    <div className="top-actions"><div className="popover-wrap"><button className="icon-button bell" aria-label="Notifications" onClick={() => setMenu(menu === 'bell' ? '' : 'bell')}><Bell size={22}/><i/></button>{menu === 'bell' && <div className="popover"><b>Notifications</b><span>Your daily tracker is ready.</span></div>}</div>
    <div className="popover-wrap"><button className="account" onClick={() => setMenu(menu === 'account' ? '' : 'account')} aria-expanded={menu === 'account'}><span className="avatar">{initials}</span><b>{displayName}</b><ChevronDown size={16}/></button>{menu === 'account' && <div className="popover"><button onClick={() => {navigate('/profile'); setMenu('');}}>Edit profile</button><button onClick={handleLogout} disabled={loggingOut}>{loggingOut ? 'Logging out...' : 'Logout'}</button></div>}</div></div>
  </header>;
}
export function PageHeading({ title, subtitle, date = false, children }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{subtitle}</p></div>{date && <span className="date-pill"><CalendarDays size={19}/>{displayDate(typeof date === 'string' ? date : localDate())}</span>}{children}</div>;
}
export function Card({ children, className = '' }) { return <section className={'card ' + className}>{children}</section>; }
export function CardTitle({ icon: Icon, children, color = 'green', action }) {
  return <div className="card-title"><h2><Icon size={22} className={'icon-' + color}/>{children}</h2>{action}</div>;
}
export function Ring({ value, max, color = 'green', children, size = 144 }) {
  const percent = max > 0 ? Math.min(100, Math.max(0, value / max * 100)) : 0;
  return <div className={'ring ring-' + color} style={{width:size, height:size, '--progress': percent + '%'}}><div className="ring-inner">{children}</div></div>;
}
export function ProgressBar({ value, max, color = 'green' }) {
  return <div className={'progress-bar bar-' + color}><span style={{width: Math.min(100, Math.max(0, max ? value / max * 100 : 0)) + '%'}}/></div>;
}
export function Button({ children, variant = 'primary', className = '', ...props }) {
  return <button className={'btn btn-' + variant + ' ' + className} {...props}>{children}</button>;
}
export function Field({ label, children }) { return <label className="field"><span>{label}</span>{children}</label>; }
export function Empty({ children }) { return <p className="empty">{children}</p>; }
export function LinkButton({ to, children, variant = 'soft' }) { return <Link className={'btn btn-' + variant} to={to}>{children}<ArrowRight size={16}/></Link>; }

export function GoalArt() {
  return <svg className="goal-art" viewBox="0 0 130 210" aria-hidden="true">
    <path d="M16 198c21-17 68-20 106-9l-4 21H8Z" fill="#a9dcb3"/>
    <path d="M62 127l-9 48-20 28 12 5 28-29 16-44Z" fill="#243d33"/>
    <path d="M82 130l12 39 1 34 14 2 6-41-12-42Z" fill="#203b30"/>
    <path d="M55 69c-14 5-22 16-28 38l-10 30c-2 9 5 17 13 21l8-8-8-13 18-34 12-18Z" fill="#e7a17d"/>
    <path d="M95 70c12 6 17 21 20 38l6 20-9 6-12-26-12-19Z" fill="#e7a17d"/>
    <path d="M59 64l-19 15 9 27 10-8-4 36c17 9 35 9 53-1l-9-39 8 6 8-23-24-15Z" fill="#23583c"/>
    <path d="M67 50l-2 18c7 10 20 10 27-1l-7-21Z" fill="#dc916c"/>
    <path d="M56 24c-1 18 7 34 20 38 11 3 22-12 23-31L85 15Z" fill="#edaa86"/>
    <path d="M54 36c-6-15 0-27 12-30 8-7 19-5 25 0 7-1 14 5 13 12-2 7-9 10-20 8-8-1-12 4-17 8l-4 10-5-1Z" fill="#173b2a"/>
    <path d="M86 38l4 1m-9 11c3 2 6 2 8 0" fill="none" stroke="#764531" strokeWidth="2" strokeLinecap="round"/>
    <rect x="109" y="119" width="15" height="29" rx="5" fill="#40a4be"/><rect x="113" y="114" width="8" height="7" rx="2" fill="#22788a"/>
  </svg>;
}

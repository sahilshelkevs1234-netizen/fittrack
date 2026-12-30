import { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Sidebar, Topbar } from './components';
import Dashboard from './Dashboard';
import { FoodDiary, WaterTracker, WorkoutTracker, ProgressHistory } from './Trackers';
import { Landing, AuthPage, Onboarding, GoalSelection, Profile } from './Account';
import { useAuth } from './authContext';
function DashboardLayout({ children }) {
  const [open,setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event) { if (event.key === 'Escape') setOpen(false); }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [open]);
  return <div className="app-shell"><Sidebar open={open} close={() => setOpen(false)}/><div className="main-shell"><Topbar onMenu={() => setOpen(true)}/><main className="main-content">{children}</main></div></div>;
}
function SessionLoader() {
  return <div className="public-shell"><p className="muted" role="status">Checking session...</p></div>;
}
function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <SessionLoader/>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }}/>;
  return <DashboardLayout>{children}</DashboardLayout>;
}
function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <SessionLoader/>;
  if (user) return <Navigate to="/dashboard" replace/>;
  return children;
}
const privatePage = page => <ProtectedRoute>{page}</ProtectedRoute>;
export default function App() {
  return <Routes>
    <Route path="/" element={<Navigate to="/dashboard" replace/>}/>
    <Route path="/welcome" element={<Landing/>}/>
    <Route path="/login" element={<PublicOnlyRoute><AuthPage/></PublicOnlyRoute>}/>
    <Route path="/register" element={<PublicOnlyRoute><AuthPage register/></PublicOnlyRoute>}/>
    <Route path="/onboarding" element={privatePage(<Onboarding/>)}/><Route path="/goals" element={privatePage(<GoalSelection/>)}/>
    <Route path="/dashboard" element={privatePage(<Dashboard/>)} />
    <Route path="/food" element={privatePage(<FoodDiary/>)} /><Route path="/water" element={privatePage(<WaterTracker/>)} />
    <Route path="/workouts" element={privatePage(<WorkoutTracker/>)} /><Route path="/progress" element={privatePage(<ProgressHistory/>)} /><Route path="/profile" element={privatePage(<Profile/>)} />
    <Route path="*" element={<Navigate to="/dashboard" replace/>}/>
  </Routes>;
}

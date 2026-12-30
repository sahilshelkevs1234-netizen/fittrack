import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { UserRound, TrendingDown, Scale, TrendingUp, Check, ArrowRight, Leaf, Activity, Utensils, Droplet, Dumbbell } from 'lucide-react';
import { Card, CardTitle, PageHeading, Field, Button, Logo, GoalArt, Empty } from './components';
import { ApiError } from './api';
import { useAuth } from './authContext';
import { formatAuthError } from './authApi';
import {
  profileGoalsApi,
  toApiActivity,
  fromApiActivity,
  toApiGoalType,
  fromApiGoalType,
} from './profileGoalsApi';
import { goals, localDate, activityFactors } from './data';
const activities = Object.keys(activityFactors);
const goalIcons = [TrendingDown, Scale, TrendingUp];
const DEFAULT_PROFILE_FORM = {
  age: '',
  gender: 'Male',
  height: '',
  weight: '',
  activity: 'Moderately active',
  goal: 'Weight Loss',
};

export function AuthPage({ register = false }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({name:'',email:location.state?.email || '',password:'',confirm:''});
  const [error,setError] = useState('');
  const [notice,setNotice] = useState(location.state?.notice || '');
  const [submitting,setSubmitting] = useState(false);
  const update = (key,value) => setForm(f => ({...f,[key]:value}));

  useEffect(() => {
    setError('');
    setNotice(register ? '' : (location.state?.notice || ''));
  }, [register, location.state?.notice]);

  async function submit(e) {
    e.preventDefault();
    if (submitting) return;

    const email = form.email.trim();
    const password = form.password;
    const name = form.name.trim();

    if (register) {
      if (!name) { setError('Enter your full name.'); return; }
      if (name.length > 100) { setError('Name must be between 1 and 100 characters.'); return; }
      if (password.length < 8) { setError('Password must be at least 8 characters long.'); return; }
      if (new TextEncoder().encode(password).length > 72) { setError('Password must be at most 72 bytes.'); return; }
      if (password !== form.confirm) { setError('Passwords must match.'); return; }
    } else if (!email || !password) {
      setError('Enter your email and password.');
      return;
    }

    setError('');
    setNotice('');
    setSubmitting(true);

    try {
      if (register) {
        const result = await auth.register({ name, email, password });
        if (result.loggedIn) {
          navigate('/onboarding', { replace: true });
        } else {
          navigate('/login', {
            replace: true,
            state: { notice: 'Account created successfully. Please log in to continue.', email },
          });
        }
      } else {
        await auth.login({ email, password });
        const fromPath = location.state?.from?.pathname;
        const target = fromPath && fromPath.startsWith('/') && fromPath !== '/login' && fromPath !== '/register'
          ? fromPath
          : '/dashboard';
        navigate(target, { replace: true });
      }
    } catch (err) {
      setError(formatAuthError(err, register ? 'Could not create account.' : 'Could not log in.'));
    } finally {
      setSubmitting(false);
    }
  }

  return <div className="public-shell"><header className="public-header"><Logo/><Link to="/welcome" className="text-link">Back to home</Link></header>
    <Card className="auth-card"><div className="auth-icon"><UserRound/></div><h1>{register ? 'Create your account' : 'Welcome back'}</h1><p className="muted">{register ? 'Start your personal fitness journey.' : 'Sign in to access your FitTrack dashboard.'}</p>
    <form className="stack-form" onSubmit={submit}>
      {register && <Field label="Full name"><input required maxLength={100} value={form.name} onChange={e => update('name',e.target.value)} placeholder="Your full name" disabled={submitting}/></Field>}
      <Field label="Email"><input required type="email" maxLength={254} value={form.email} onChange={e => update('email',e.target.value)} placeholder="you@example.com" autoComplete="email" disabled={submitting}/></Field>
      <Field label="Password"><input required type="password" minLength={register ? 8 : undefined} value={form.password} onChange={e => update('password',e.target.value)} autoComplete={register ? 'new-password' : 'current-password'} disabled={submitting}/></Field>
      {register && <Field label="Confirm password"><input required type="password" minLength={8} value={form.confirm} onChange={e => update('confirm',e.target.value)} autoComplete="new-password" disabled={submitting}/></Field>}
      {notice && <p className="saved" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <Button type="submit" disabled={submitting}>{submitting ? (register ? 'Creating account...' : 'Logging in...') : (register ? 'Create account' : 'Login')} <ArrowRight size={17}/></Button>
    </form><p className="auth-footer">{register ? 'Already have an account?' : 'New to FitTrack?'} <Link to={register ? '/login' : '/register'}>{register ? 'Login' : 'Register'}</Link></p>
    <small className="demo-note">Protected by FitTrack session authentication. Passwords are never stored in the browser.</small></Card></div>;
}
function BodyFields({ form, update, disabled = false }) {
  return <>
    <Field label="Age"><input type="number" min="18" max="120" required value={form.age} onChange={e => update('age',e.target.value)} disabled={disabled}/></Field>
    <Field label="Gender"><select value={form.gender} onChange={e => update('gender',e.target.value)} disabled={disabled}>{['Male','Female','Other / prefer not to say'].map(x => <option key={x}>{x}</option>)}</select></Field>
    <Field label="Height (cm)"><input type="number" step="0.01" min="1" max="999.99" required value={form.height} onChange={e => update('height',e.target.value)} disabled={disabled}/></Field>
    <Field label="Current weight (kg)"><input type="number" step="0.01" min="0.01" max="9999.99" required value={form.weight} onChange={e => update('weight',e.target.value)} disabled={disabled}/></Field>
    <Field label="Activity level"><select value={form.activity} onChange={e => update('activity',e.target.value)} disabled={disabled}>{activities.map(x => <option key={x}>{x}</option>)}</select></Field>
  </>;
}
function validateProfileForm(form) {
  const age = Number(form.age);
  const height = Number(form.height);
  const weight = Number(form.weight);
  if (!Number.isInteger(age) || age < 18 || age > 120) return 'Age must be an integer between 18 and 120.';
  if (!form.gender || !String(form.gender).trim()) return 'Gender is required.';
  if (!Number.isFinite(height) || height <= 0 || height > 999.99) return 'Height must be a positive number up to 999.99 cm.';
  if (!Number.isFinite(weight) || weight <= 0 || weight > 9999.99) return 'Weight must be a positive number up to 9999.99 kg.';
  return '';
}
function toProfilePayload(form) {
  return {
    age: Number(form.age),
    gender: String(form.gender).trim(),
    height: Number(form.height),
    weight: Number(form.weight),
    activity_level: toApiActivity(form.activity),
  };
}
function applyApiProfileToForm(apiProfile, fallback) {
  if (!apiProfile) return fallback;
  return {
    ...fallback,
    age: apiProfile.age,
    gender: apiProfile.gender,
    height: apiProfile.height,
    weight: apiProfile.weight,
    activity: fromApiActivity(apiProfile.activity_level),
  };
}
export function Onboarding() {
  const {withCsrf, clearSession} = useAuth();
  const [form,setForm] = useState({...DEFAULT_PROFILE_FORM});
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const profile = await profileGoalsApi.getProfile();
        if (active && profile) {
          setForm(prev => applyApiProfileToForm(profile, prev));
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) { clearSession(); return; }
        setError(formatAuthError(err, 'Could not load existing profile.'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [clearSession]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (saving) return;
    const validationError = validateProfileForm(form);
    if (validationError) { setError(validationError); return; }
    setError('');
    setSaving(true);
    try {
      await withCsrf(token => profileGoalsApi.upsertProfile(toProfilePayload(form), token));
      navigate('/goals');
    } catch (err) {
      setError(formatAuthError(err, 'Could not save profile.'));
    } finally {
      setSaving(false);
    }
  }

  return <div className="flow-wrap"><PageHeading title="Personal details" subtitle="Tell us a little about your body and activity."/>
    <Card><CardTitle icon={UserRound}>Step 1 · Your details</CardTitle>
    {loading ? <p className="muted" role="status">Loading profile...</p> :
    <form className="form-grid" onSubmit={handleSubmit}>
      <BodyFields form={form} update={(key,value) => { setForm(f => ({...f,[key]:value})); setError(''); }} disabled={saving}/>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions"><Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Continue to goals'} <ArrowRight size={17}/></Button></div>
    </form>}</Card></div>;
}
export function GoalSelection() {
  const {withCsrf, clearSession} = useAuth();
  const [goalList,setGoalList] = useState([]);
  const [goal,setGoal] = useState(DEFAULT_PROFILE_FORM.goal);
  const [targetWeight,setTargetWeight] = useState('');
  const [startDate,setStartDate] = useState(() => localDate());
  const [editingId,setEditingId] = useState(null);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');

  const syncActiveGoal = useCallback((list) => {
    const active = list.find(g => g.is_active);
    if (active) {
      setGoal(fromApiGoalType(active.goal_type));
    }
  }, []);

  const loadGoals = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const list = await profileGoalsApi.listGoals();
      setGoalList(list);
      syncActiveGoal(list);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { clearSession(); return; }
      setError(formatAuthError(err, 'Could not load goals.'));
    } finally {
      setLoading(false);
    }
  }, [clearSession, syncActiveGoal]);

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  function startEdit(item) {
    setEditingId(item.id);
    setGoal(fromApiGoalType(item.goal_type));
    setTargetWeight(item.target_weight == null ? '' : String(item.target_weight));
    setStartDate(item.start_date || localDate());
    setError('');
    setNotice('');
  }

  function cancelEdit() {
    setEditingId(null);
    setTargetWeight('');
    setStartDate(localDate());
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (saving) return;
    const trimmedWeight = targetWeight.trim();
    const parsedWeight = trimmedWeight === '' ? null : Number(trimmedWeight);
    if (parsedWeight !== null && (!Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 9999.99)) {
      setError('Target weight must be a positive number up to 9999.99 kg.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setError('Start date must use YYYY-MM-DD format.');
      return;
    }

    const payload = {
      goal_type: toApiGoalType(goal),
      target_weight: parsedWeight,
      start_date: startDate,
    };

    setError('');
    setNotice('');
    setSaving(true);
    try {
      if (editingId) {
        await withCsrf(token => profileGoalsApi.updateGoal(editingId, payload, token));
        setNotice('Goal updated.');
        setEditingId(null);
      } else {
        await withCsrf(token => profileGoalsApi.createGoal(payload, token));
        setNotice('Goal created and set as active.');
      }
      setTargetWeight('');
      setStartDate(localDate());
      const updatedList = await profileGoalsApi.listGoals();
      setGoalList(updatedList);
      syncActiveGoal(updatedList);
    } catch (err) {
      setError(formatAuthError(err, editingId ? 'Could not update goal.' : 'Could not create goal.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleActivate(id) {
    if (saving) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await withCsrf(token => profileGoalsApi.setGoalActivation(id, true, token));
      const updatedList = await profileGoalsApi.listGoals();
      setGoalList(updatedList);
      syncActiveGoal(updatedList);
      setNotice('Goal activated.');
    } catch (err) {
      setError(formatAuthError(err, 'Could not activate goal.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (saving) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await withCsrf(token => profileGoalsApi.deleteGoal(id, token));
      if (editingId === id) cancelEdit();
      const updatedList = await profileGoalsApi.listGoals();
      setGoalList(updatedList);
      syncActiveGoal(updatedList);
      setNotice('Goal deleted.');
    } catch (err) {
      setError(formatAuthError(err, 'Could not delete goal.'));
    } finally {
      setSaving(false);
    }
  }

  return <div className="flow-wrap"><PageHeading title="Choose your fitness goal" subtitle="Select the direction that fits your current plan."/>
    <div className="goal-options">{goals.map((g,i) => {const Icon = goalIcons[i]; return <button type="button" key={g.name} className={'goal-option ' + (goal === g.name ? 'selected' : '')} onClick={() => setGoal(g.name)} aria-pressed={goal === g.name} disabled={saving}>
      <span className="option-icon"><Icon/></span><span><b>{g.name}</b><small>{g.description}</small></span>{goal === g.name && <Check className="option-check"/>}</button>;})}</div>
    <Card><CardTitle icon={Scale}>{editingId ? 'Update goal details' : 'New goal details'}</CardTitle>
      <form className="form-grid" onSubmit={handleSubmit}>
        <Field label="Target weight (kg, optional)"><input type="number" step="0.01" min="0.01" max="9999.99" value={targetWeight} onChange={e => setTargetWeight(e.target.value)} placeholder="e.g. 72" disabled={saving}/></Field>
        <Field label="Start date"><input type="date" required value={startDate} onChange={e => setStartDate(e.target.value)} disabled={saving}/></Field>
        {notice && <p className="saved" role="status"><Check size={17}/> {notice}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions">
          <Button type="submit" disabled={saving}>{saving ? 'Saving...' : (editingId ? 'Update goal' : 'Save goal')}</Button>
          {editingId && <Button type="button" variant="soft" onClick={cancelEdit} disabled={saving}>Cancel edit</Button>}
          <Link className="btn btn-soft" to="/dashboard">Go to dashboard <ArrowRight size={17}/></Link>
        </div>
      </form>
    </Card>
    <Card><CardTitle icon={TrendingUp}>Your saved goals</CardTitle>
      {loading ? <p className="muted" role="status">Loading goals...</p> :
       goalList.length === 0 ? <Empty>No goals saved yet. Choose a goal above and click Save goal.</Empty> :
       <div className="goal-options">{goalList.map(item => (
         <div key={item.id} className={'goal-option ' + (item.is_active ? 'selected' : '')}>
           <span>
             <b>{fromApiGoalType(item.goal_type)}{item.is_active ? ' · Active' : ''}</b>
             <small>Start: {item.start_date}{item.target_weight != null ? ` · Target: ${item.target_weight} kg` : ''}</small>
           </span>
           <div className="form-actions">
             <Button type="button" variant="soft" onClick={() => startEdit(item)} disabled={saving}>Edit</Button>
             {!item.is_active && <Button type="button" variant="soft" onClick={() => handleActivate(item.id)} disabled={saving}>Activate</Button>}
             <Button type="button" variant="soft" onClick={() => handleDelete(item.id)} disabled={saving}>Delete</Button>
           </div>
         </div>
       ))}</div>}
    </Card>
  </div>;
}
export function Profile() {
  const {user, withCsrf, clearSession} = useAuth();
  const [form,setForm] = useState({...DEFAULT_PROFILE_FORM});
  const [activeGoal,setActiveGoal] = useState(null);
  const [hasProfile,setHasProfile] = useState(false);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [saved,setSaved] = useState(false);
  const [error,setError] = useState('');
  const update = (key,value) => {setForm(f => ({...f,[key]:value})); setSaved(false); setError('');};

  const loadProfileAndGoals = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [apiProfile, apiGoals] = await Promise.all([
        profileGoalsApi.getProfile(),
        profileGoalsApi.listGoals(),
      ]);
      const currentActiveGoal = apiGoals.find(g => g.is_active) ?? null;
      setHasProfile(Boolean(apiProfile));
      setActiveGoal(currentActiveGoal);
      setForm(prev => {
        let next = applyApiProfileToForm(apiProfile, prev);
        if (currentActiveGoal) {
          next = { ...next, goal: fromApiGoalType(currentActiveGoal.goal_type) };
        }
        return next;
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { clearSession(); return; }
      setError(formatAuthError(err, 'Could not load profile.'));
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    loadProfileAndGoals();
  }, [loadProfileAndGoals]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (saving) return;
    const validationError = validateProfileForm(form);
    if (validationError) { setError(validationError); return; }

    setError('');
    setSaved(false);
    setSaving(true);
    try {
      await withCsrf(token => profileGoalsApi.upsertProfile(toProfilePayload(form), token));

      const desiredGoalType = toApiGoalType(form.goal);
      if (!activeGoal) {
        await withCsrf(token => profileGoalsApi.createGoal({
          goal_type: desiredGoalType,
          target_weight: null,
          start_date: localDate(),
        }, token));
      } else if (activeGoal.goal_type !== desiredGoalType) {
        await withCsrf(token => profileGoalsApi.updateGoal(activeGoal.id, {
          goal_type: desiredGoalType,
          target_weight: activeGoal.target_weight ?? null,
          start_date: activeGoal.start_date || localDate(),
        }, token));
      }

      await loadProfileAndGoals();
      setSaved(true);
    } catch (err) {
      setError(formatAuthError(err, 'Could not save profile.'));
    } finally {
      setSaving(false);
    }
  }

  return <><PageHeading title="Your Profile" subtitle="Manage your personal details and fitness goal."/>
    <Card className="profile-card"><CardTitle icon={UserRound}>Personal information</CardTitle>
    {loading ? <p className="muted" role="status">Loading profile...</p> :
    <form className="form-grid" onSubmit={handleSubmit}>
      {!hasProfile && <p className="muted" role="status">No profile saved yet. Complete your details below and click Save profile.</p>}
      <Field label="Full name"><input value={user?.name || form.name || ''} readOnly disabled/></Field>
      <Field label="Email"><input value={user?.email || form.email || ''} readOnly disabled/></Field>
      <BodyFields form={form} update={update} disabled={saving}/>
      <Field label="Fitness goal"><select value={form.goal} onChange={e => update('goal',e.target.value)} disabled={saving}>{goals.map(g => <option key={g.name}>{g.name}</option>)}</select></Field>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions">
        <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save profile'}</Button>
        {!loading && error && <Button type="button" variant="soft" onClick={loadProfileAndGoals} disabled={saving}>Retry</Button>}
        {saved && <span className="saved" role="status"><Check size={17}/> Profile saved</span>}
      </div>
      <small className="demo-note">Account name and email are managed by authentication and are read-only here.</small>
    </form>}</Card></>;
}
export function Landing() {
  const features = [[Utensils,'Food diary','Log meals and see your daily calorie totals.'],[Droplet,'Water tracker','Keep hydration in view throughout the day.'],[Dumbbell,'Workout tracker','Record sessions and stay consistent.'],[Activity,'Progress insights','Review your weekly trends in one place.']];
  return <div className="landing"><header className="public-header"><Logo/><nav><a href="#features">Features</a><a href="#how">How it works</a><Link to="/login">Login</Link><Link className="btn btn-primary" to="/register">Get started</Link></nav></header>
    <main><section className="landing-hero"><div><span className="eyebrow"><Leaf size={16}/> YOUR FITNESS COMPANION</span><h1>Healthy habits start here.</h1><p>Bring your nutrition, hydration, and workouts together in one simple personal fitness planner.</p><div className="hero-actions"><Link className="btn btn-primary" to="/register">Create an account <ArrowRight size={17}/></Link><Link className="btn btn-soft" to="/login">Login</Link></div></div>
      <div className="hero-visual"><div className="hero-orb"/><GoalArt/><div className="hero-badge"><Check size={19}/> Your daily goals</div></div></section>
    <section id="features" className="landing-section"><span className="eyebrow">THE TOOLKIT</span><h2>Everything in one place</h2><div className="feature-grid">{features.map(([Icon,title,desc]) => <Card key={title}><span className="option-icon"><Icon/></span><h3>{title}</h3><p>{desc}</p></Card>)}</div></section>
    <section id="how" className="landing-section"><span className="eyebrow">GETTING STARTED</span><h2>How it works</h2><div className="feature-grid">{[['01','Set up your profile'],['02','Choose your goal'],['03','Log your daily habits'],['04','Review your progress']].map(([n,t]) => <Card key={n}><span className="step-number">{n}</span><h3>{t}</h3></Card>)}</div></section></main>
    <footer className="public-footer">FitTrack · Live Healthy. Stay Fit. <Link to="/login">Login</Link></footer>
  </div>;
}

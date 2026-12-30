import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Utensils, Plus, Pencil, Trash2, Droplet, Dumbbell, TrendingUp, Scale, Flame } from 'lucide-react';
import { Card, CardTitle, PageHeading, Button, Field, Ring, ProgressBar, Empty } from './components';
import { ApiError } from './api';
import { useAuth } from './authContext';
import { formatAuthError } from './authApi';
import { foodApi, toApiMealType, fromApiMealType } from './foodApi';
import { waterApi } from './waterApi';
import { workoutApi } from './workoutApi';
import { progressApi, buildProgressView } from './progressApi';
import { dashboardApi } from './dashboardApi';
import { fromApiGoalType } from './profileGoalsApi';
import { meals, localDate, daysAgo, formatNumber, displayDate } from './data';
import { mealIcons } from './icons';
import { LineChart } from './charts';
import { dashboardSeries } from './chartConfig';

const blankFood = meal => ({ meal, food_id: '', quantity_grams: '100' });
export function FoodDiary() {
  const { withCsrf, clearSession } = useAuth();
  const [params, setParams] = useSearchParams();
  const requested = params.get('meal');
  const today = localDate();
  const requestedDate = params.get('date');
  const date = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate <= today && !Number.isNaN(Date.parse(requestedDate)) && localDate(new Date(requestedDate + 'T12:00:00')) === requestedDate ? requestedDate : today;

  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({ total_calories: 0, meals: { breakfast: 0, lunch: 0, evening_snacks: 0, dinner: 0 } });
  const [foods, setFoods] = useState([]);
  const [search, setSearch] = useState('');
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [loadingFoods, setLoadingFoods] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(meals.includes(requested) ? blankFood(requested) : null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setForm(meals.includes(requested) ? blankFood(requested) : null);
    setError('');
    setNotice('');
  }, [requested, date]);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    setError('');
    try {
      const result = await foodApi.listFoodLogs({ date });
      setLogs(result.logs);
      setSummary(result.summary);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { clearSession(); return; }
      setError(formatAuthError(err, 'Could not load food logs.'));
    } finally {
      setLoadingLogs(false);
    }
  }, [clearSession, date]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  useEffect(() => {
    if (!form) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoadingFoods(true);
      try {
        const list = await foodApi.listFoods(search);
        if (active) setFoods(list);
      } catch (err) {
        if (active) setError(formatAuthError(err, 'Could not load foods.'));
      } finally {
        if (active) setLoadingFoods(false);
      }
    }, search.trim() ? 200 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [form !== null, search]);

  const selectedFood = foods.find(f => String(f.id) === String(form?.food_id));
  const previewCalories = selectedFood && Number(form?.quantity_grams) > 0
    ? Math.round(selectedFood.calories_per_100g * Number(form.quantity_grams)) / 100
    : null;

  async function save(e) {
    e.preventDefault();
    if (saving || !form) return;
    const foodId = Number(form.food_id);
    const quantityGrams = Number(form.quantity_grams);
    if (!Number.isInteger(foodId) || foodId < 1) {
      setError('Select a food item.'); return;
    }
    if (!Number.isFinite(quantityGrams) || quantityGrams <= 0 || quantityGrams > 9999999.99) {
      setError('Enter a valid quantity in grams.'); return;
    }
    const payload = {
      food_id: foodId,
      quantity_grams: quantityGrams,
      meal_type: toApiMealType(form.meal),
      log_date: form.log_date || date,
    };
    setError('');
    setNotice('');
    setSaving(true);
    try {
      if (form.id) {
        await withCsrf(token => foodApi.updateFoodLog(form.id, payload, token));
        setNotice('Food entry updated.');
      } else {
        await withCsrf(token => foodApi.createFoodLog(payload, token));
        setNotice('Food entry added.');
      }
      setForm(null);
      setSearch('');
      await loadLogs();
    } catch (err) {
      setError(formatAuthError(err, 'Could not save food entry.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(log) {
    if (saving) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await withCsrf(token => foodApi.deleteFoodLog(log.id, token));
      if (form?.id === log.id) setForm(null);
      setNotice('Food entry deleted.');
      await loadLogs();
    } catch (err) {
      setError(formatAuthError(err, 'Could not delete food entry.'));
    } finally {
      setSaving(false);
    }
  }

  const update = (key, value) => setForm(f => ({ ...f, [key]: value }));
  return <>
    <PageHeading title="Food Diary" subtitle="Track your meals and keep an eye on daily calories." date={date}/>
    <Card className="summary-banner diary-summary"><span className="summary-icon"><Flame/></span><div><small>{date === today ? 'Today’s total' : 'Daily total'}</small><h2>{formatNumber(summary.total_calories)} kcal</h2></div>
      <Field label="Diary date"><input type="date" value={date} max={today} onChange={e => {
        const next = e.target.value;
        if (!next || next > today) return;
        setParams(next === today ? {} : {date:next}); setForm(null); setError(''); setNotice('');
      }}/></Field></Card>
    {notice && <p className="saved" role="status">{notice}</p>}
    {error && !form && <div className="form-actions"><p className="error" role="alert">{error}</p><Button type="button" variant="soft" onClick={loadLogs} disabled={loadingLogs}>Retry</Button></div>}
    {form && <Card className="form-card"><CardTitle icon={Utensils}>{form.id ? 'Edit food' : 'Add food'} · {form.meal}</CardTitle>
      <form onSubmit={save} className="form-grid">
        <Field label="Search food"><input maxLength={100} value={search} onChange={e => setSearch(e.target.value)} placeholder="Type to filter foods..." disabled={saving}/></Field>
        <Field label="Food item"><select required value={form.food_id} onChange={e => update('food_id', e.target.value)} disabled={saving || loadingFoods}>
          <option value="">{loadingFoods ? 'Loading foods...' : foods.length ? 'Select a food' : 'No matching foods'}</option>
          {foods.map(f => <option key={f.id} value={f.id}>{f.food_name} ({formatNumber(f.calories_per_100g)} kcal / 100g)</option>)}
          {form.food_id && !foods.some(f => String(f.id) === String(form.food_id)) && form.food_name && <option value={form.food_id}>{form.food_name}</option>}
        </select></Field>
        <Field label="Meal"><select value={form.meal} onChange={e => update('meal', e.target.value)} disabled={saving}>{meals.map(m => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Quantity (grams)"><input type="number" step="0.01" required min="0.01" max="9999999.99" value={form.quantity_grams} onChange={e => update('quantity_grams', e.target.value)} disabled={saving}/></Field>
        {previewCalories !== null && <p className="muted" role="status">Estimated: {formatNumber(previewCalories)} kcal</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="form-actions"><Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save food'}</Button><Button type="button" variant="ghost" onClick={() => {setForm(null); setSearch(''); setError('');}} disabled={saving}>Cancel</Button></div>
      </form></Card>}
    {loadingLogs ? <p className="muted" role="status">Loading food diary...</p> :
    <div className="tracker-grid">{meals.map((meal,i) => {
      const apiMeal = toApiMealType(meal);
      const foodsForMeal = logs.filter(f => f.meal_type === apiMeal), Icon = mealIcons[i];
      return <Card key={meal}><CardTitle icon={Icon} action={<Button variant="soft" onClick={() => { setForm(blankFood(meal)); setSearch(''); setError(''); }} disabled={saving}><Plus size={16}/> Add</Button>}>{meal}</CardTitle>
        {foodsForMeal.length ? foodsForMeal.map(f => <div className="entry" key={f.id}><div><b>{f.food_name}</b><small>{formatNumber(f.quantity_grams)} g · {formatNumber(f.total_calories)} kcal</small></div><div className="entry-actions">
          <button aria-label={'Edit ' + f.food_name} onClick={() => { setForm({ id: f.id, meal: fromApiMealType(f.meal_type), food_id: String(f.food_id), food_name: f.food_name, quantity_grams: String(f.quantity_grams), log_date: f.log_date }); setSearch(''); setError(''); }} disabled={saving}><Pencil size={17}/></button>
          <button aria-label={'Delete ' + f.food_name} onClick={() => handleDelete(f)} disabled={saving}><Trash2 size={17}/></button></div></div>) : <Empty>No food logged yet.</Empty>}
        <div className="subtotal">Meal total <b>{formatNumber(summary.meals?.[apiMeal] ?? 0)} kcal</b></div>
      </Card>;
    })}</div>}
  </>;
}
export function WaterTracker() {
  const { withCsrf, clearSession } = useAuth();
  const [params, setParams] = useSearchParams();
  const today = localDate();
  const requestedDate = params.get('date');
  const date = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate <= today && !Number.isNaN(Date.parse(requestedDate)) && localDate(new Date(requestedDate + 'T12:00:00')) === requestedDate ? requestedDate : today;

  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({ total_ml: 0, entry_count: 0 });
  const [amount, setAmount] = useState('250');
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadWater = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await waterApi.listWaterLogs({ date });
      setLogs(result.logs);
      setSummary(result.summary);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { clearSession(); return; }
      setError(formatAuthError(err, 'Could not load water logs.'));
    } finally {
      setLoading(false);
    }
  }, [clearSession, date]);

  useEffect(() => {
    setEditing(null);
    setNotice('');
    loadWater();
  }, [loadWater]);

  const water = Math.round((Number(summary.total_ml || 0) / 1000) * 1000) / 1000;

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    const value = Number(amount);
    if (!Number.isInteger(value) || value < 1) {
      setError('Enter a whole number amount of at least 1 ml.');
      return;
    }
    setError('');
    setNotice('');
    setSaving(true);
    try {
      if (editing) {
        await withCsrf(token => waterApi.updateWaterLog(editing.id, { amount_ml: value, log_date: editing.log_date || date }, token));
        setNotice('Water entry updated.');
        setEditing(null);
      } else {
        await withCsrf(token => waterApi.createWaterLog({ amount_ml: value, log_date: date }, token));
        setNotice('Water entry added.');
      }
      setAmount('250');
      await loadWater();
    } catch (err) {
      setError(formatAuthError(err, 'Could not save water entry.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(log) {
    if (saving) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await withCsrf(token => waterApi.deleteWaterLog(log.id, token));
      if (editing?.id === log.id) { setEditing(null); setAmount('250'); }
      setNotice('Water entry deleted.');
      await loadWater();
    } catch (err) {
      setError(formatAuthError(err, 'Could not delete water entry.'));
    } finally {
      setSaving(false);
    }
  }

  return <><PageHeading title="Water Tracker" subtitle="Build a hydration habit, one glass at a time." date={date}/>
    <Card className="summary-banner"><span className="summary-icon"><Droplet/></span><div><small>{date === today ? 'Today’s hydration' : 'Daily hydration'}</small><h2>{formatNumber(water)} L</h2></div>
      <Field label="Diary date"><input type="date" value={date} max={today} onChange={e => {
        const next = e.target.value;
        if (!next || next > today) return;
        setParams(next === today ? {} : { date: next }); setEditing(null); setError(''); setNotice('');
      }}/></Field></Card>
    {notice && <p className="saved" role="status">{notice}</p>}
    {error && <div className="form-actions"><p className="error" role="alert">{error}</p><Button type="button" variant="soft" onClick={loadWater} disabled={loading}>Retry</Button></div>}
    <div className="detail-grid"><Card><CardTitle icon={Droplet} color="blue">Daily hydration</CardTitle><div className="center-metric"><Ring value={water} max={3} color="blue" size={180}><strong>{formatNumber(water)} L</strong><b>/ 3 L</b></Ring><p>{Math.round(water/3*100)}% of your daily target</p></div><ProgressBar value={water} max={3} color="blue"/></Card>
    <Card><CardTitle icon={Plus}>{editing ? 'Edit water entry' : 'Log water'}</CardTitle><p className="muted">Choose a glass size or enter your own amount.</p><form onSubmit={save}><Field label="Amount (ml)"><input type="number" min="1" step="1" required value={amount} onChange={e => { setAmount(e.target.value); setError(''); }} disabled={saving}/></Field><div className="chips">{[250,500,750].map(n => <Button key={n} type="button" variant="soft" onClick={() => setAmount(String(n))} disabled={saving}>{n} ml</Button>)}</div><div className="form-actions"><Button type="submit" disabled={saving}><Plus size={17}/> {saving ? 'Saving...' : (editing ? 'Update water' : 'Add water')}</Button>{editing && <Button type="button" variant="ghost" onClick={() => { setEditing(null); setAmount('250'); setError(''); }} disabled={saving}>Cancel</Button>}</div></form></Card></div>
    <Card><CardTitle icon={Droplet} color="blue">Logged entries</CardTitle>
      {loading ? <p className="muted" role="status">Loading water entries...</p> :
       logs.length ? logs.map(log => <div className="entry" key={log.id}><div><b>{formatNumber(log.amount_ml)} ml</b><small>{log.log_date}</small></div><div className="entry-actions">
         <button aria-label={`Edit ${log.amount_ml} ml entry`} onClick={() => { setEditing(log); setAmount(String(log.amount_ml)); setError(''); setNotice(''); }} disabled={saving}><Pencil size={17}/></button>
         <button aria-label={`Delete ${log.amount_ml} ml entry`} onClick={() => handleDelete(log)} disabled={saving}><Trash2 size={17}/></button></div></div>) :
       <Empty>No water logged yet.</Empty>}
    </Card>
  </>;
}
export function WorkoutTracker() {
  const { withCsrf, clearSession } = useAuth();
  const [params, setParams] = useSearchParams();
  const today = localDate();
  const requestedDate = params.get('date');
  const date = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate <= today && !Number.isNaN(Date.parse(requestedDate)) && localDate(new Date(requestedDate + 'T12:00:00')) === requestedDate ? requestedDate : today;

  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({ total_duration_minutes: 0, session_count: 0 });
  const [workouts, setWorkouts] = useState([]);
  const [search, setSearch] = useState('');
  const [activityFilter, setActivityFilter] = useState('');
  const [form, setForm] = useState({ workout_id: '', duration_minutes: '' });
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [loadingWorkouts, setLoadingWorkouts] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    setError('');
    try {
      const result = await workoutApi.listWorkoutLogs({ date });
      setLogs(result.logs);
      setSummary(result.summary);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { clearSession(); return; }
      setError(formatAuthError(err, 'Could not load workout logs.'));
    } finally {
      setLoadingLogs(false);
    }
  }, [clearSession, date]);

  useEffect(() => {
    setForm({ workout_id: '', duration_minutes: '' });
    setNotice('');
    loadLogs();
  }, [loadLogs]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoadingWorkouts(true);
      try {
        const list = await workoutApi.listWorkouts({ search, activityType: activityFilter });
        if (active) setWorkouts(list);
      } catch (err) {
        if (active) setError(formatAuthError(err, 'Could not load workouts.'));
      } finally {
        if (active) setLoadingWorkouts(false);
      }
    }, search.trim() ? 200 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, activityFilter]);

  const minutes = Number(summary.total_duration_minutes || 0);

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    const workoutId = Number(form.workout_id);
    const durationMinutes = Number(form.duration_minutes);
    if (!Number.isInteger(workoutId) || workoutId < 1) {
      setError('Select a workout.'); return;
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1) {
      setError('Enter a whole number duration of at least 1 minute.'); return;
    }
    const payload = {
      workout_id: workoutId,
      duration_minutes: durationMinutes,
      log_date: form.log_date || date,
    };
    setError('');
    setNotice('');
    setSaving(true);
    try {
      if (form.id) {
        await withCsrf(token => workoutApi.updateWorkoutLog(form.id, payload, token));
        setNotice('Workout updated.');
      } else {
        await withCsrf(token => workoutApi.createWorkoutLog(payload, token));
        setNotice('Workout logged.');
      }
      setForm({ workout_id: '', duration_minutes: '' });
      setSearch('');
      await loadLogs();
    } catch (err) {
      setError(formatAuthError(err, 'Could not save workout.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(w) {
    if (saving) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      await withCsrf(token => workoutApi.deleteWorkoutLog(w.id, token));
      if (form.id === w.id) setForm({ workout_id: '', duration_minutes: '' });
      setNotice('Workout deleted.');
      await loadLogs();
    } catch (err) {
      setError(formatAuthError(err, 'Could not delete workout.'));
    } finally {
      setSaving(false);
    }
  }

  return <><PageHeading title="Workout Tracker" subtitle="Record your activity and build a consistent routine." date={date}/>
    <Card className="summary-banner"><span className="summary-icon"><Dumbbell/></span><div><small>{date === today ? 'Today’s activity' : 'Daily activity'} · 30 min target</small><h2>{minutes} min</h2><ProgressBar value={minutes} max={30}/></div>
      <Field label="Diary date"><input type="date" value={date} max={today} onChange={e => {
        const next = e.target.value;
        if (!next || next > today) return;
        setParams(next === today ? {} : { date: next }); setForm({ workout_id: '', duration_minutes: '' }); setError(''); setNotice('');
      }}/></Field></Card>
    {notice && <p className="saved" role="status">{notice}</p>}
    {error && <div className="form-actions"><p className="error" role="alert">{error}</p><Button type="button" variant="soft" onClick={loadLogs} disabled={loadingLogs}>Retry</Button></div>}
    <div className="detail-grid"><Card><CardTitle icon={Dumbbell}>Completed sessions</CardTitle>
      {loadingLogs ? <p className="muted" role="status">Loading workouts...</p> :
       logs.length ? logs.map(w => <div className="entry" key={w.id}><div><b>{w.workout_name}</b><small>{w.activity_type} · {w.duration_minutes} min</small></div><div className="entry-actions">
         <button aria-label={'Edit ' + w.workout_name} onClick={() => { setForm({ id: w.id, workout_id: String(w.workout_id), workout_name: w.workout_name, duration_minutes: String(w.duration_minutes), log_date: w.log_date }); setError(''); setNotice(''); }} disabled={saving}><Pencil size={17}/></button>
         <button aria-label={'Delete ' + w.workout_name} onClick={() => handleDelete(w)} disabled={saving}><Trash2 size={17}/></button></div></div>) :
       <Empty>No workouts logged for this date.</Empty>}</Card>
    <Card><CardTitle icon={Plus}>{form.id ? 'Edit workout' : 'Record workout'}</CardTitle><form className="stack-form" onSubmit={save}>
      <Field label="Search workout"><input maxLength={100} value={search} onChange={e => setSearch(e.target.value)} placeholder="Type to filter workouts..." disabled={saving}/></Field>
      <Field label="Activity type"><select value={activityFilter} onChange={e => setActivityFilter(e.target.value)} disabled={saving}><option value="">All types</option>{['Strength','Cardio','Walking','Yoga','Cycling','Other'].map(x => <option key={x} value={x}>{x}</option>)}</select></Field>
      <Field label="Workout"><select required value={form.workout_id} onChange={e => setForm({...form, workout_id: e.target.value})} disabled={saving || loadingWorkouts}>
        <option value="">{loadingWorkouts ? 'Loading workouts...' : workouts.length ? 'Select a workout' : 'No matching workouts'}</option>
        {workouts.map(w => <option key={w.id} value={w.id}>{w.workout_name} ({w.activity_type})</option>)}
        {form.workout_id && !workouts.some(w => String(w.id) === String(form.workout_id)) && form.workout_name && <option value={form.workout_id}>{form.workout_name}</option>}
      </select></Field>
      <Field label="Duration (minutes)"><input required type="number" min="1" step="1" value={form.duration_minutes} onChange={e => setForm({...form, duration_minutes: e.target.value})} disabled={saving}/></Field>
      <div className="form-actions"><Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save session'}</Button>{form.id && <Button type="button" variant="ghost" onClick={() => { setForm({ workout_id: '', duration_minutes: '' }); setError(''); }} disabled={saving}>Cancel</Button>}</div>
    </form></Card></div></>;
}
export function ProgressHistory() {
  const { clearSession } = useAuth();
  const today = localDate();
  const [startDate, setStartDate] = useState(() => daysAgo(6));
  const [endDate, setEndDate] = useState(today);
  const [progress, setProgress] = useState(null);
  const [calorieTarget, setCalorieTarget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProgress = useCallback(async () => {
    if (startDate > endDate) {
      setError('Start date cannot be later than end date.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [prog, dash] = await Promise.all([
        progressApi.getProgress({ startDate, endDate }),
        dashboardApi.getDashboard(endDate),
      ]);
      setProgress(prog);
      setCalorieTarget(dash?.calories?.target ?? null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { clearSession(); return; }
      setError(formatAuthError(err, 'Could not load progress history.'));
    } finally {
      setLoading(false);
    }
  }, [clearSession, startDate, endDate]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  const view = buildProgressView(progress);
  const avg = view.avgCalories !== null ? formatNumber(view.avgCalories) + ' kcal' : '—';
  const water = view.avgWaterL !== null ? view.avgWaterL.toFixed(1) + ' L' : '—';
  const activeGoalLabel = progress?.active_goal ? fromApiGoalType(progress.active_goal.goal_type) : null;

  return <><PageHeading title="Progress History" subtitle="Review your nutrition, hydration, workouts, and weight over time." date={endDate}/>
    <Card className="summary-banner">
      <Field label="Start date"><input type="date" value={startDate} max={endDate} onChange={e => { if (e.target.value) setStartDate(e.target.value); }}/></Field>
      <Field label="End date"><input type="date" value={endDate} min={startDate} max={today} onChange={e => { if (e.target.value && e.target.value <= today) setEndDate(e.target.value); }}/></Field>
      <div>
        <small>{activeGoalLabel ? `Active goal: ${activeGoalLabel}` : 'No active goal'}</small>
        <p className="muted">{calorieTarget !== null ? `Daily target: ${formatNumber(calorieTarget)} kcal` : 'Set profile for calorie target'}</p>
      </div>
    </Card>
    {error && <div className="form-actions"><p className="error" role="alert">{error}</p><Button type="button" variant="soft" onClick={loadProgress} disabled={loading}>Retry</Button></div>}
    {loading ? <p className="muted" role="status">Loading progress history...</p> :
    <>
      <div className="stat-grid">{[
        [Flame, 'Average calories', avg, `${view.loggedFoodDays} logged ${view.loggedFoodDays === 1 ? 'day' : 'days'}`],
        [Droplet, 'Average water', water, `${view.loggedWaterDays} logged ${view.loggedWaterDays === 1 ? 'day' : 'days'}`],
        [Dumbbell, 'Workout consistency', `${view.activeWorkoutDays} / ${view.totalDays} days`, `${startDate} to ${endDate}`],
      ].map(([Icon, label, value, detail]) => <Card key={label} className="stat"><Icon size={23} className="icon-green"/><small>{label}</small><h2>{value}</h2><small>{detail}</small></Card>)}</div>
      <Card className="history-chart"><CardTitle icon={TrendingUp}>Calories and weight</CardTitle>
        {view.hasAnyData ? <LineChart points={view.chartPoints} series={dashboardSeries} height={220}/> : <Empty>No activity or weight records found for this date range.</Empty>}
      </Card>
      <Card><CardTitle icon={Scale}>Daily breakdown</CardTitle>
        {view.rows.length ? <div className="table-scroll"><table><thead><tr><th>Date</th><th>Calories</th><th>Weight</th><th>Water</th><th>Workout</th></tr></thead><tbody>
          {view.rows.map(d => <tr key={d.date}><td>{displayDate(d.date)}</td><td>{d.hasFood ? formatNumber(d.calories) + ' kcal' : '—'}</td><td>{d.weight == null ? '—' : formatNumber(d.weight) + ' kg'}</td><td>{d.hasWater ? formatNumber(d.water) + ' L' : '—'}</td><td>{d.workout ? `${d.workout} min` : '—'}</td></tr>)}
        </tbody></table></div> : <Empty>No days to display.</Empty>}
      </Card>
      {view.weightHistory.length === 0 && <p className="muted">No weight history entries recorded in this date range.</p>}
    </>}
  </>;
}

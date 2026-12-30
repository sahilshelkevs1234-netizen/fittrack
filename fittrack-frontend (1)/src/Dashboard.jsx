import { useCallback, useEffect, useState } from 'react';
import { Flame, Droplet, Target, Dumbbell, TrendingUp, Utensils, Lightbulb, CheckCircle2, ArrowRight, Scale } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardTitle, Ring, ProgressBar, LinkButton, GoalArt, PageHeading, Button, Field, Empty } from './components';
import { ApiError } from './api';
import { useAuth } from './authContext';
import { formatAuthError } from './authApi';
import { dashboardApi } from './dashboardApi';
import { foodApi, toApiMealType } from './foodApi';
import { progressApi, buildProgressView } from './progressApi';
import { fromApiGoalType } from './profileGoalsApi';
import { localDate, daysAgo, formatNumber, meals } from './data';
import { LineChart } from './charts';
import { dashboardSeries } from './chartConfig';
import { mealIcons } from './icons';

export default function Dashboard() {
  const { user, clearSession } = useAuth();
  const today = localDate();
  const [date, setDate] = useState(today);
  const [dashboard, setDashboard] = useState(null);
  const [foodData, setFoodData] = useState({ logs: [], summary: { total_calories: 0, meals: { breakfast: 0, lunch: 0, evening_snacks: 0, dinner: 0 } } });
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const start = daysAgo(6, date);
      const [summary, food, prog] = await Promise.all([
        dashboardApi.getDashboard(date),
        foodApi.listFoodLogs({ date }),
        progressApi.getProgress({ startDate: start, endDate: date }),
      ]);
      setDashboard(summary);
      setFoodData(food);
      setProgress(prog);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { clearSession(); return; }
      setError(formatAuthError(err, 'Could not load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, [clearSession, date]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const displayName = dashboard?.user?.name || user?.name || 'there';
  const first = displayName.trim().split(' ')[0] || 'there';
  const activeGoalLabel = dashboard?.active_goal ? fromApiGoalType(dashboard.active_goal.goal_type) : null;
  const consumed = Number(dashboard?.calories?.consumed ?? 0);
  const target = dashboard?.calories?.target ?? null;
  const remaining = dashboard?.calories?.remaining ?? null;
  const waterMl = Number(dashboard?.water?.total_ml ?? 0);
  const water = Math.round((waterMl / 1000) * 1000) / 1000;
  const minutes = Number(dashboard?.workouts?.total_duration_minutes ?? 0);
  const sessionCount = Number(dashboard?.workouts?.session_count ?? 0);
  const profileWeight = dashboard?.profile?.weight ?? null;
  const progressView = buildProgressView(progress);

  return <>
    <PageHeading title={'Hello, ' + first + '! 👋'} subtitle="Let’s achieve your fitness goals together." date={date}>
      <Field label="Date"><input type="date" value={date} max={today} onChange={e => { if (e.target.value && e.target.value <= today) setDate(e.target.value); }}/></Field>
    </PageHeading>
    {error && <div className="form-actions"><p className="error" role="alert">{error}</p><Button type="button" variant="soft" onClick={loadDashboard} disabled={loading}>Retry</Button></div>}
    {loading ? <p className="muted" role="status">Loading dashboard...</p> :
    <div className="dashboard-grid">
      <Card className="goal-card"><CardTitle icon={Target}>Your Fitness Goal</CardTitle><div className="goal-content">
        <h3>{activeGoalLabel || 'No active goal'}</h3>
        <p>{activeGoalLabel === 'Weight Loss' ? 'Stay in a calorie deficit for healthy weight loss.' : activeGoalLabel === 'Weight Gain' ? 'Build a steady routine to support weight gain.' : activeGoalLabel === 'Weight Maintenance' ? 'Keep your healthy routine in balance.' : 'Choose a fitness goal to personalize your calorie target.'}</p>
        <LinkButton to="/goals" variant="primary">{activeGoalLabel ? 'Edit Goal' : 'Set Goal'}</LinkButton>
      </div><GoalArt/></Card>
      <Card className="calorie-card"><CardTitle icon={Flame} color="orange">Daily Calorie Summary</CardTitle><div className="metric-row">
        <Ring value={consumed} max={target || 0}><strong>{formatNumber(consumed)}</strong><b>{target !== null ? '/ ' + formatNumber(target) : 'no target'}</b><small>kcal</small></Ring>
        <div className="metric-list">
          <div><i className="dot green"/><span>Consumed<b>{formatNumber(consumed)} kcal</b></span></div>
          <div><i className="dot pale"/><span>{remaining !== null && remaining < 0 ? 'Over target' : 'Remaining'}<b>{remaining !== null ? formatNumber(Math.abs(remaining)) + ' kcal' : 'Set profile'}</b></span></div>
        </div>
      </div></Card>
      <Card className="water-card"><CardTitle icon={Droplet} color="blue">Water Intake</CardTitle><div className="metric-row">
        <Ring value={water} max={3} color="blue"><strong>{formatNumber(water)}L</strong><b>/ 3L</b></Ring>
        <div className="water-detail"><b>{Math.round(water/3*100)}%</b><ProgressBar value={water} max={3} color="blue"/><span>{water >= 3 ? 'Target reached!' : `${Number(dashboard?.water?.entry_count ?? 0)} entries logged`}</span></div>
      </div></Card>
      <Card className="workout-card"><CardTitle icon={Dumbbell}>Workout Progress</CardTitle><div className="metric-row">
        <Ring value={minutes} max={30} size={130}><strong>{minutes >= 30 ? '1/1' : formatNumber(minutes) + '/30'}</strong><small>{minutes >= 30 ? 'Done' : 'min'}</small></Ring>
        <div className="workout-detail"><span><CheckCircle2 size={19}/>{sessionCount} {sessionCount === 1 ? 'session' : 'sessions'} · {minutes >= 30 ? 'Target reached!' : 'Target: 30 min'}</span><LinkButton to={date === today ? '/workouts' : '/workouts?date=' + encodeURIComponent(date)}>View Plan</LinkButton></div>
      </div></Card>
      <Card className="weekly-card"><CardTitle icon={TrendingUp}>Your Weekly Progress</CardTitle>{progressView.hasAnyData ? <LineChart points={progressView.chartPoints} series={dashboardSeries} height={140}/> : <Empty>No weekly records yet. <Link className="text-link" to="/progress">Open Progress</Link></Empty>}</Card>
      <Card className="diary-card"><CardTitle icon={Utensils} action={<Link className="text-link" to={date === today ? '/food' : '/food?date=' + encodeURIComponent(date)}>View All <ArrowRight size={16}/></Link>}>{date === today ? 'Today’s Food Diary' : 'Food Diary'}</CardTitle>
        <div className="meal-grid">{meals.map((meal,i) => {
          const Icon = mealIcons[i];
          const apiMeal = toApiMealType(meal);
          const foods = foodData.logs.filter(f => f.meal_type === apiMeal);
          const mealCalories = Number(foodData.summary?.meals?.[apiMeal] ?? 0);
          return <div className="meal-tile" key={meal}><div className="meal-label"><Icon size={21} className={'meal-icon meal-icon-' + i}/><div><b>{meal}</b><small>{formatNumber(mealCalories)} kcal</small></div></div><p>{foods.map(f => f.food_name).join(', ') || 'No foods yet'}</p><Link to={'/food?meal=' + encodeURIComponent(meal) + (date === today ? '' : '&date=' + encodeURIComponent(date))} className="add-food">+ Add Food</Link></div>;
        })}</div>
        <div className="total-strip"><CheckCircle2 size={19}/> Total: {formatNumber(consumed)} kcal</div>
      </Card>
      <div className="dashboard-aside"><Card className="tip-card"><CardTitle icon={Lightbulb} color="gold">Quick Tips</CardTitle><p>Keep a water bottle nearby and sip regularly throughout the day.</p></Card>
      <Card className="targets-card"><h2>Your Daily Targets</h2>
        <p><Flame className="icon-orange" size={18}/> Calories: <b>{target !== null ? formatNumber(target) + ' kcal' : 'Set profile'}</b></p>
        <p><Droplet className="icon-blue" size={18}/> Water: <b>3 L</b></p>
        <p><Dumbbell className="icon-green" size={18}/> Workout: <b>30 min</b></p>
        <p><Scale className="icon-green" size={18}/> Current weight: <b>{profileWeight !== null ? formatNumber(profileWeight) + ' kg' : 'Not set'}</b></p>
      </Card></div>
    </div>}
  </>;
}

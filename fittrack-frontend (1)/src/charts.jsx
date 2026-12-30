import { useId } from 'react';
import { formatNumber } from './data';
export function LineChart({ points, series: baseSeries, height = 170 }) {
  const id = useId().replace(/:/g, '');
  const series = baseSeries.map(s => {
    const values = points.map(p => p[s.key]).filter(v => v != null);
    return {...s, min:Math.min(s.min || 0, ...values), max:Math.max(s.max, ...values)};
  });
  const width = 640, left = 42, right = series.length > 1 ? 35 : 18, top = 12, bottom = 30;
  const plotHeight = height - top - bottom;
  const x = i => left + i * (width - left - right) / Math.max(1, points.length - 1);
  const y = (v, s) => top + plotHeight * (1 - Math.max(0, Math.min(1, (v - (s.min || 0)) / (s.max - (s.min || 0)))));
  return <div className="chart"><svg viewBox={'0 0 ' + width + ' ' + height} role="img" aria-label="Weekly progress chart">
    <defs>{series.map((s, i) => <linearGradient key={s.key} id={id + i} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={s.color} stopOpacity=".15"/><stop offset="100%" stopColor={s.color} stopOpacity=".01"/></linearGradient>)}</defs>
    {Array.from({length:5}, (_,i) => <g key={i}><line x1={left} x2={width-right} y1={top + plotHeight*i/4} y2={top + plotHeight*i/4} stroke="#dce5df" strokeDasharray="3 3"/><text x={left-8} y={top + plotHeight*i/4 + 4} textAnchor="end" className="chart-label">{formatNumber((series[0].max - (series[0].min || 0))*(1-i/4)+(series[0].min || 0))}</text></g>)}
    {series.length > 1 && Array.from({length:5}, (_,i) => <text key={i} x={width-right+7} y={top + plotHeight*i/4 + 4} className="chart-label">{formatNumber((series[1].max-series[1].min)*(1-i/4)+series[1].min)}</text>)}
    {series.map((s, j) => {
      const segments = [];
      let segment = [];
      points.forEach((p,i) => {
        if (p[s.key] == null) {
          if (segment.length) segments.push(segment);
          segment = [];
        } else segment.push([x(i), y(p[s.key],s)]);
      });
      if (segment.length) segments.push(segment);
      return <g key={s.key}>{segments.map((valid,k) => {
        const line = valid.map(([a,b],i) => (i ? 'L' : 'M') + a + ' ' + b).join(' ');
        return <g key={k}><path d={line + ' L' + valid.at(-1)[0] + ' ' + (top+plotHeight) + ' L' + valid[0][0] + ' ' + (top+plotHeight) + ' Z'} fill={'url(#' + id + j + ')'}/><path d={line} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round"/>{valid.map(([a,b],i) => <circle key={i} cx={a} cy={b} r="4" fill={s.color}/>)}</g>;
      })}</g>;
    })}
    {points.map((p,i) => <text key={p.date} x={x(i)} y={height-7} textAnchor="middle" className="chart-label">{p.label}</text>)}
  </svg><div className="legend">{series.map(s => <span key={s.key}><i style={{background:s.color}}/>{s.label}</span>)}</div></div>;
}

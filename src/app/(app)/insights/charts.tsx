'use client';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
const css = (v: string) => `rgb(var(--c-${v}))`;
export function TrendChart({ data }: { data: { day: string; active_users: number; completions: number }[] }) {
  return (
    <div className="h-64"><ResponsiveContainer>
      <AreaChart data={data.map((d) => ({ ...d, day: d.day.slice(5) }))} margin={{ left: -20, right: 8 }}>
        <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={css('accent')} stopOpacity={0.35} /><stop offset="1" stopColor={css('accent')} stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid stroke={css('border')} vertical={false} /><XAxis dataKey="day" tick={{ fontSize: 11, fill: css('muted') }} tickLine={false} axisLine={false} interval={4} />
        <YAxis tick={{ fontSize: 11, fill: css('muted') }} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip contentStyle={{ background: css('surface'), border: `1px solid ${css('border')}`, borderRadius: 4, fontSize: 12 }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Area type="monotone" dataKey="completions" name="Completions" stroke={css('accent')} fill="url(#g1)" strokeWidth={2} />
        <Area type="monotone" dataKey="active_users" name="Active learners" stroke={css('gold')} fill="transparent" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer></div>
  );
}
export function UnitChart({ data }: { data: { unit_name: string; compliance_pct: number; avg_score: number }[] }) {
  return (
    <div className="h-64"><ResponsiveContainer>
      <BarChart data={data} margin={{ left: -20, right: 8 }}><CartesianGrid stroke={css('border')} vertical={false} />
        <XAxis dataKey="unit_name" tick={{ fontSize: 11, fill: css('muted') }} tickLine={false} axisLine={false} /><YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: css('muted') }} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={{ background: css('surface'), border: `1px solid ${css('border')}`, borderRadius: 4, fontSize: 12 }} /><Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="compliance_pct" name="Compliance %" fill={css('accent')} radius={[3, 3, 0, 0]} /><Bar dataKey="avg_score" name="Avg score %" fill={css('gold')} radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer></div>
  );
}

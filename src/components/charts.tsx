"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const tooltipStyle = {
  background: "#0D1526",
  border: "1px solid #202D43",
  borderRadius: 10,
  fontSize: 12,
  color: "#F4F6FC",
};

export function TrafficChart({ data }: { data: { date: string; sessions: number; visitors: number }[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="tSessions" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7865F5" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#7865F5" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="tVisitors" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#27C4DC" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#27C4DC" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#202D43" vertical={false} />
          <XAxis dataKey="date" tick={{ fill: "#98A6BE", fontSize: 11 }} tickFormatter={(v: string) => v.slice(5)} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: "#98A6BE", fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: "#98A6BE" }} cursor={{ stroke: "#202D43" }} />
          <Area type="monotone" dataKey="sessions" name="Sessions" stroke="#7865F5" strokeWidth={2} fill="url(#tSessions)" />
          <Area type="monotone" dataKey="visitors" name="Visitors" stroke="#27C4DC" strokeWidth={2} fill="url(#tVisitors)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CampaignSpendChart({ data }: { data: { name: string; spend: number }[] }) {
  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#202D43" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: "#98A6BE", fontSize: 10 }} axisLine={false} tickLine={false} interval={0} />
          <YAxis tick={{ fill: "#98A6BE", fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgba(120,101,245,0.08)" }} />
          <Bar dataKey="spend" name="Spend" fill="#398BFF" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const COLORS = ["#7865F5", "#398BFF", "#27C4DC", "#22C98A", "#F5B65C", "#F26D8D", "#5C6B85"];

export function DeviceDonut({ data }: { data: { name: string; value: number }[] }) {
  if (data.length === 0) {
    return <div className="flex h-44 items-center justify-center text-[12px] text-muted">No sessions recorded yet</div>;
  }
  return (
    <div className="relative h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={68} paddingAngle={3} stroke="none">
            {data.map((_, i) => (
              <Cell key={i} fill={COLORS[i % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SourceBars({ data }: { data: { name: string; value: number }[] }) {
  if (data.length === 0) {
    return <div className="py-8 text-center text-[12px] text-muted">No sessions recorded yet</div>;
  }
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="space-y-2.5">
      {data.slice(0, 6).map((row) => (
        <div key={row.name}>
          <div className="mb-1 flex justify-between text-[12px]">
            <span className="text-muted">{row.name}</span>
            <span className="text-ink">{row.value}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-gradient-to-r from-purple to-blue" style={{ width: `${(row.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

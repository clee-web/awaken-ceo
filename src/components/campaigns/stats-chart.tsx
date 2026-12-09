"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const tooltipStyle = {
  background: "#0D1526",
  border: "1px solid #202D43",
  borderRadius: 10,
  fontSize: 12,
  color: "#F4F6FC",
};

export default function CampaignStatsChart({
  data,
}: {
  data: { date: string; impressions: number; clicks: number; conversions: number; spend: number }[];
}) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="clicksGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#398BFF" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#398BFF" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="convGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22C98A" stopOpacity={0.3} />
              <stop offset="100%" stopColor="#22C98A" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7865F5" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#7865F5" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#202D43" vertical={false} />
          <XAxis dataKey="date" tick={{ fill: "#98A6BE", fontSize: 11 }} tickFormatter={(v: string) => v.slice(5)} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: "#98A6BE", fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: "#98A6BE" }} cursor={{ stroke: "#202D43" }} />
          <Area type="monotone" dataKey="clicks" name="Clicks" stroke="#398BFF" strokeWidth={2} fill="url(#clicksGrad)" />
          <Area type="monotone" dataKey="conversions" name="Conversions" stroke="#22C98A" strokeWidth={2} fill="url(#convGrad)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

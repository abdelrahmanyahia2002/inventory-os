import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList, ResponsiveContainer } from 'recharts';
import { SEQUENTIAL, CHROME } from '../../utils/chartColors';
import { formatCurrency } from '../../utils/format';

// Magnitude comparison across products = sequential, one hue. Horizontal so
// longer product names stay legible.
export default function ValuationBarChart({ data }) {
  const height = Math.max(180, data.length * 34 + 32);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 56, left: 4, bottom: 4 }}>
        <CartesianGrid horizontal={false} stroke={CHROME.hairline} />
        <XAxis type="number" hide />
        <YAxis
          type="category"
          dataKey="label"
          tickLine={false}
          axisLine={false}
          width={150}
          tick={{ fill: CHROME.textSecondary, fontSize: 12 }}
        />
        <Tooltip
          cursor={{ fill: 'rgba(11,11,11,0.04)' }}
          contentStyle={{ background: CHROME.surface, border: `1px solid ${CHROME.hairline}`, borderRadius: 8, fontSize: 12 }}
          formatter={(value) => [formatCurrency(value), 'Stock value']}
          labelFormatter={(label) => label}
        />
        <Bar dataKey="total_value" fill={SEQUENTIAL[450]} radius={[0, 4, 4, 0]} maxBarSize={20}>
          <LabelList
            dataKey="total_value"
            position="right"
            formatter={(v) => formatCurrency(v, { compact: true })}
            style={{ fill: CHROME.ink, fontSize: 12, fontWeight: 500 }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

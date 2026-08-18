import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, ResponsiveContainer } from 'recharts';
import { SEQUENTIAL, CHROME } from '../../utils/chartColors';
import { formatCurrency } from '../../utils/format';

// ABC band is ordinal (A > B > C is meaningful order), so it takes a single
// hue with monotone lightness steps, not three distinct categorical hues.
const BAND_COLOR = { A: SEQUENTIAL[500], B: SEQUENTIAL[350], C: SEQUENTIAL[250] };

export default function AbcBandChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="35%">
        <CartesianGrid vertical={false} stroke={CHROME.hairline} />
        <XAxis
          dataKey="band"
          tickLine={false}
          axisLine={{ stroke: CHROME.axis }}
          tick={{ fill: CHROME.textMuted, fontSize: 12 }}
          tickFormatter={(band) => `Band ${band}`}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={{ fill: CHROME.textMuted, fontSize: 11 }}
          tickFormatter={(v) => formatCurrency(v, { compact: true })}
          width={56}
        />
        <Tooltip
          cursor={{ fill: 'rgba(11,11,11,0.04)' }}
          contentStyle={{ background: CHROME.surface, border: `1px solid ${CHROME.hairline}`, borderRadius: 8, fontSize: 12 }}
          labelFormatter={(band) => `Band ${band}`}
          formatter={(value, _name, props) => [formatCurrency(value), `${props.payload.count} SKU${props.payload.count === 1 ? '' : 's'}`]}
        />
        <Bar dataKey="totalValue" radius={[4, 4, 0, 0]} maxBarSize={72}>
          {data.map((d) => (
            <Cell key={d.band} fill={BAND_COLOR[d.band]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// Small aggregation helpers that turn raw analytics API rows into the shape
// each chart wants. Kept separate from the components so the chart stays a
// pure render of already-shaped data.

export function aggregateAbcByBand(rows = []) {
  const order = ['A', 'B', 'C'];
  const byBand = Object.fromEntries(order.map((b) => [b, { band: b, totalValue: 0, count: 0 }]));
  rows.forEach((r) => {
    if (!byBand[r.band]) return;
    byBand[r.band].totalValue += Number(r.stock_value) || 0;
    byBand[r.band].count += 1;
  });
  return order.map((b) => byBand[b]);
}

export function aggregateAgingBuckets(rows = []) {
  const buckets = { active: 0, slow_moving: 0, dead_stock: 0 };
  rows.forEach((r) => {
    if (buckets[r.aging_bucket] !== undefined) buckets[r.aging_bucket] += 1;
  });
  const total = buckets.active + buckets.slow_moving + buckets.dead_stock;
  return { ...buckets, total };
}

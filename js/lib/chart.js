// Dependency-free SVG line chart. Colors come from CSS variables (--chart-1, --chart-2).

const PAD = { left: 40, right: 10, top: 10, bottom: 20 };
const r1 = (n) => Math.round(n * 10) / 10;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * @param {{label:string, points:{x:number, y:number}[]}[]} series
 * @param {{width:number, height:number, unit:string}} opts
 */
export function lineChartSvg(series, { width, height, unit }) {
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" class="chart">`;
  const all = series.flatMap((s) => s.points);
  if (!all.length) {
    return `${open}<text x="${width / 2}" y="${height / 2}" text-anchor="middle" class="chart-empty">No data yet</text></svg>`;
  }
  let [xMin, xMax] = [Math.min(...all.map((p) => p.x)), Math.max(...all.map((p) => p.x))];
  let [yMin, yMax] = [Math.min(...all.map((p) => p.y)), Math.max(...all.map((p) => p.y))];
  if (xMin === xMax) { xMin -= 1; xMax += 1; }
  if (yMin === yMax) { yMin -= 1; yMax += 1; }

  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const sx = (x) => r1(PAD.left + ((x - xMin) / (xMax - xMin)) * plotW);
  const sy = (y) => r1(PAD.top + (1 - (y - yMin) / (yMax - yMin)) * plotH);

  const parts = [
    `<line x1="${PAD.left}" y1="${PAD.top + plotH}" x2="${width - PAD.right}" y2="${PAD.top + plotH}" class="chart-axis"/>`,
    `<text x="${PAD.left - 4}" y="${sy(yMax) + 4}" text-anchor="end" class="chart-label">${r1(yMax)} ${esc(unit)}</text>`,
    `<text x="${PAD.left - 4}" y="${sy(yMin) + 4}" text-anchor="end" class="chart-label">${r1(yMin)} ${esc(unit)}</text>`,
  ];
  series.forEach((s, i) => {
    const color = `var(--chart-${i + 1})`;
    if (s.points.length >= 2) {
      const pts = s.points.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ');
      parts.push(`<polyline class="s${i}" points="${pts}" fill="none" stroke="${color}" stroke-width="2"/>`);
    }
    for (const p of s.points) parts.push(`<circle cx="${sx(p.x)}" cy="${sy(p.y)}" r="3" fill="${color}"/>`);
  });
  return `${open}${parts.join('')}</svg>`;
}

/* Statistics page — zero-dependency inline SVG bar & line charts (no Chart.js CDN) */
import { readJsonScript } from '../core/dom.js';

function renderBarChart(container, labels, values) {
  if (!container) return;
  const maxVal = Math.max(...values, 1);
  if (values.length === 0 || values.every((v) => !v)) {
    container.innerHTML = '<p class="text-sm text-muted">No activity in this period.</p>';
    return;
  }

  const W = 480;
  const H = 200;
  const padL = 32;
  const padR = 8;
  const padT = 12;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const step = plotW / values.length;
  const barW = Math.max(4, Math.min(22, step * 0.68));
  const labelEvery = Math.max(1, Math.ceil(labels.length / 6));

  let svg = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`;
  for (let i = 0; i <= 3; i++) {
    const y = padT + (plotH * i) / 3;
    const tick = Math.round(maxVal * (1 - i / 3));
    svg += `<line class="chart-grid-line" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" />`;
    svg += `<text class="chart-axis-text" x="${padL - 6}" y="${y + 4}" text-anchor="end">${tick}</text>`;
  }

  values.forEach((v, idx) => {
    const h = (v / maxVal) * plotH;
    const x = padL + idx * step + (step - barW) / 2;
    const y = padT + plotH - h;
    svg += `<rect class="chart-bar" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2"><title>${labels[idx]}: ${v}</title></rect>`;
    if (idx % labelEvery === 0 || idx === labels.length - 1) {
      svg += `<text class="chart-axis-text" x="${(x + barW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${labels[idx]}</text>`;
    }
  });
  svg += '</svg>';
  container.innerHTML = svg;
}

function renderLineChart(container, labels, values) {
  if (!container) return;
  const activePoints = values.map((v, idx) => ({ v, idx })).filter((p) => p.v > 0);
  if (activePoints.length === 0) {
    container.innerHTML = '<p class="text-sm text-muted">No accuracy data in this period.</p>';
    return;
  }

  const W = 480;
  const H = 200;
  const padL = 36;
  const padR = 12;
  const padT = 12;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const count = Math.max(labels.length - 1, 1);
  const labelEvery = Math.max(1, Math.ceil(labels.length / 6));

  let svg = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">`;
  [100, 50, 0].forEach((tick) => {
    const y = padT + plotH * (1 - tick / 100);
    svg += `<line class="chart-grid-line" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" />`;
    svg += `<text class="chart-axis-text" x="${padL - 6}" y="${y + 4}" text-anchor="end">${tick}%</text>`;
  });

  const pts = activePoints.map(({ v, idx }) => {
    const x = padL + (idx / count) * plotW;
    const y = padT + plotH * (1 - Math.min(100, Math.max(0, v)) / 100);
    return { x, y, v, label: labels[idx] };
  });

  if (pts.length > 1) {
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    svg += `<path class="chart-line" d="${d}" />`;
  }
  pts.forEach((p) => {
    svg += `<circle class="chart-dot" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5"><title>${p.label}: ${p.v}%</title></circle>`;
  });

  labels.forEach((lbl, idx) => {
    if (idx % labelEvery === 0 || idx === labels.length - 1) {
      const x = padL + (idx / count) * plotW;
      svg += `<text class="chart-axis-text" x="${x.toFixed(1)}" y="${H - 6}" text-anchor="middle">${lbl}</text>`;
    }
  });
  svg += '</svg>';
  container.innerHTML = svg;
}

document.addEventListener('DOMContentLoaded', () => {
  const periodSelect = document.getElementById('periodSelect');
  periodSelect?.addEventListener('change', (e) => {
    const url = new URL(window.location.href);
    url.searchParams.set('period', e.target.value);
    window.location.href = url.toString();
  });

  const data = readJsonScript('statistics-data', null);
  if (!data) return;

  renderBarChart(document.getElementById('questionsChart'), data.chartDates || [], data.questionsAnswered || []);
  renderLineChart(document.getElementById('accuracyChart'), data.chartDates || [], data.accuracyRates || []);
});

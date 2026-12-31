/* Statistics page Chart.js visualizations */
import { readJsonScript } from '../core/dom.js';

document.addEventListener('DOMContentLoaded', () => {
  const data = readJsonScript('statistics-data', {});
  const periodSelect = document.getElementById('periodSelect');
  if (periodSelect) {
    periodSelect.addEventListener('change', () => {
      window.location.href = `?period=${encodeURIComponent(periodSelect.value)}`;
    });
  }

  if (typeof window.Chart !== 'function') return;

  const baseConfig = {
    responsive: true,
    maintainAspectRatio: true,
    aspectRatio: 2,
    plugins: { legend: { display: false } },
    scales: {
      y: {
        beginAtZero: true,
        grid: { color: 'rgba(255,255,255,0.1)' },
        ticks: { color: 'var(--card-text-muted)', font: { size: 11 } },
      },
      x: {
        grid: { color: 'rgba(255,255,255,0.1)' },
        ticks: { color: 'var(--card-text-muted)', font: { size: 11 }, maxRotation: 45 },
      },
    },
    elements: { point: { radius: 3, hoverRadius: 5 } },
  };

  const pctScale = {
    ...baseConfig.scales,
    y: {
      ...baseConfig.scales.y,
      max: 100,
      ticks: { ...baseConfig.scales.y.ticks, callback: (v) => `${v}%` },
    },
  };

  const makeChart = (id, config) => {
    const canvas = document.getElementById(id);
    if (canvas) new window.Chart(canvas.getContext('2d'), config);
  };

  makeChart('studyTimeChart', {
    type: 'line',
    data: {
      labels: data.chartDates || [],
      datasets: [{
        data: data.studyTimes || [],
        borderColor: '#6a6cff',
        backgroundColor: 'rgba(106,108,255,0.1)',
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointBackgroundColor: '#6a6cff',
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
      }],
    },
    options: baseConfig,
  });

  makeChart('questionsChart', {
    type: 'bar',
    data: {
      labels: data.chartDates || [],
      datasets: [{
        data: data.questionsAnswered || [],
        backgroundColor: 'rgba(46,204,113,0.7)',
        borderColor: '#2ecc71',
        borderWidth: 1,
        borderRadius: 4,
        borderSkipped: false,
      }],
    },
    options: baseConfig,
  });

  makeChart('accuracyChart', {
    type: 'line',
    data: {
      labels: data.chartDates || [],
      datasets: [{
        data: data.accuracyRates || [],
        borderColor: '#f39c12',
        backgroundColor: 'rgba(243,156,18,0.1)',
        borderWidth: 2,
        fill: true,
        tension: 0.4,
        pointBackgroundColor: '#f39c12',
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
      }],
    },
    options: { ...baseConfig, scales: pctScale },
  });

  makeChart('consistencyChart', {
    type: 'bar',
    data: {
      labels: data.weeklyLabels || [],
      datasets: [{
        data: data.weeklyConsistency || [],
        backgroundColor: 'rgba(155,89,182,0.7)',
        borderColor: '#9b59b6',
        borderWidth: 1,
        borderRadius: 4,
        borderSkipped: false,
      }],
    },
    options: { ...baseConfig, scales: pctScale },
  });

  if (data.deckLabels && data.deckLabels.length > 0) {
    makeChart('deckChart', {
      type: 'bar',
      data: {
        labels: data.deckLabels,
        datasets: [{
          data: data.deckCounts || [],
          backgroundColor: 'rgba(106,108,255,0.7)',
          borderColor: '#6a6cff',
          borderWidth: 1,
          borderRadius: 4,
          borderSkipped: false,
        }],
      },
      options: {
        ...baseConfig,
        aspectRatio: 2.5,
        scales: {
          ...baseConfig.scales,
          x: {
            ...baseConfig.scales.x,
            ticks: { ...baseConfig.scales.x.ticks, maxRotation: 45, minRotation: 0 },
          },
        },
      },
    });
  }
});

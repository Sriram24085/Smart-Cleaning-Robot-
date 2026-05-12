/* ============================================
   BOAT-1 DASHBOARD — MASTER SCRIPT
   Smart Water Cleaning Robot IoT Dashboard
   ============================================ */

'use strict';

// ============================================
// CONFIG & STATE
// ============================================
const CONFIG = {
  refreshInterval: 5000,
  tsBaseUrl: 'https://api.thingspeak.com/channels',
  maxChartPoints: 20,
  demoMode: false,
};

const STATE = {
  channelId: '',
  apiKey: '',
  connected: false,
  lastFetch: null,
  fetchTimer: null,
  chartActive: 'waste',
  wasteData: [],
  obsData: [],
  activityData: [],
  labels: [],
};

// ============================================
// BOOT / LOADING SCREEN
// ============================================
const bootMessages = [
  'Initializing ESP32 subsystem...',
  'Loading sensor drivers...',
  'Calibrating ultrasonic sensors...',
  'Connecting to ThingSpeak API...',
  'Rendering dashboard UI...',
  'System ready.',
];

function runBootSequence() {
  const bar = document.getElementById('bootBar');
  const log = document.getElementById('bootLog');
  let step = 0;
  const total = bootMessages.length;
  const interval = setInterval(() => {
    if (step >= total) {
      clearInterval(interval);
      setTimeout(showDashboard, 400);
      return;
    }
    log.textContent = bootMessages[step];
    bar.style.width = ((step + 1) / total * 100) + '%';
    step++;
  }, 500);
}

function showDashboard() {
  const ls = document.getElementById('loadingScreen');
  ls.style.transition = 'opacity 0.8s ease';
  ls.style.opacity = '0';
  setTimeout(() => {
    ls.style.display = 'none';
    document.getElementById('mainDash').style.display = 'flex';
    document.getElementById('mainDash').style.flexDirection = 'column';
    initApp();
  }, 800);
}

// ============================================
// PARTICLES
// ============================================
function initParticles() {
  const canvas = document.getElementById('particleCanvas');
  const ctx = canvas.getContext('2d');
  let particles = [];

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  for (let i = 0; i < 60; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.5 + 0.3,
      dx: (Math.random() - 0.5) * 0.3,
      dy: (Math.random() - 0.5) * 0.3,
      alpha: Math.random() * 0.5 + 0.1,
    });
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0,229,255,${p.alpha})`;
      ctx.fill();
      p.x += p.dx; p.y += p.dy;
      if (p.x < 0) p.x = canvas.width;
      if (p.x > canvas.width) p.x = 0;
      if (p.y < 0) p.y = canvas.height;
      if (p.y > canvas.height) p.y = 0;
    });
    requestAnimationFrame(draw);
  }
  draw();
}

// ============================================
// CLOCK
// ============================================
function initClock() {
  function tick() {
    const now = new Date();
    document.getElementById('clockTime').textContent =
      now.toLocaleTimeString('en-US', { hour12: false });
    document.getElementById('clockDate').textContent =
      now.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }).toUpperCase();
  }
  tick();
  setInterval(tick, 1000);
}

// ============================================
// CHARTS
// ============================================
let wasteChart, obsChart, activityChart;

const chartDefaults = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 600 },
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: 'rgba(2,11,24,0.9)',
      borderColor: 'rgba(0,229,255,0.3)',
      borderWidth: 1,
      titleColor: '#00e5ff',
      bodyColor: '#c8f0ff',
    },
  },
  scales: {
    x: {
      grid: { color: 'rgba(0,229,255,0.05)' },
      ticks: { color: '#8ab', font: { size: 10 } },
    },
    y: {
      grid: { color: 'rgba(0,229,255,0.05)' },
      ticks: { color: '#8ab', font: { size: 10 } },
    },
  },
};

function makeGradient(ctx, color) {
  const g = ctx.createLinearGradient(0, 0, 0, 200);
  g.addColorStop(0, color.replace('1)', '0.4)'));
  g.addColorStop(1, color.replace('1)', '0.0)'));
  return g;
}

function initCharts() {
  const cw = document.getElementById('wasteChart');
  const co = document.getElementById('obsChart');
  const ca = document.getElementById('activityChart');

  wasteChart = new Chart(cw, {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        data: [],
        borderColor: '#00e5ff',
        backgroundColor: makeGradient(cw.getContext('2d'), 'rgba(0,229,255,1)'),
        borderWidth: 2, pointRadius: 3, pointBackgroundColor: '#00e5ff',
        tension: 0.4, fill: true,
      }],
    },
    options: { ...chartDefaults, scales: { ...chartDefaults.scales, y: { ...chartDefaults.scales.y, title: { display: true, text: 'Distance (cm)', color: '#8ab' } } } },
  });

  obsChart = new Chart(co, {
    type: 'line',
    data: {
      labels: [],
      datasets: [{
        data: [],
        borderColor: '#ffd600',
        backgroundColor: makeGradient(co.getContext('2d'), 'rgba(255,214,0,1)'),
        borderWidth: 2, pointRadius: 3, pointBackgroundColor: '#ffd600',
        tension: 0.4, fill: true,
      }],
    },
    options: { ...chartDefaults, scales: { ...chartDefaults.scales, y: { ...chartDefaults.scales.y, title: { display: true, text: 'Distance (cm)', color: '#8ab' } } } },
  });

  activityChart = new Chart(ca, {
    type: 'bar',
    data: {
      labels: [],
      datasets: [
        { label: 'Boat', data: [], backgroundColor: 'rgba(0,229,255,0.5)', borderColor: '#00e5ff', borderWidth: 1 },
        { label: 'Conveyor', data: [], backgroundColor: 'rgba(0,255,136,0.4)', borderColor: '#00ff88', borderWidth: 1 },
      ],
    },
    options: { ...chartDefaults, plugins: { ...chartDefaults.plugins, legend: { display: true, labels: { color: '#8ab', font: { size: 10 } } } } },
  });
}

function switchChart(type) {
  STATE.chartActive = type;
  ['waste', 'obs', 'activity'].forEach(t => {
    document.getElementById(t + 'Chart').style.display = t === type ? 'block' : 'none';
    document.getElementById('tab-' + t).classList.toggle('active', t === type);
  });
}

function pushChartData(wasteDist, obsDist, boatActive, convActive) {
  const ts = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const max = CONFIG.maxChartPoints;

  if (STATE.labels.length >= max) STATE.labels.shift();
  STATE.labels.push(ts);

  [wasteChart, obsChart, activityChart].forEach(c => {
    if (c.data.labels.length >= max) c.data.labels.shift();
    c.data.labels.push(ts);
  });

  if (wasteChart.data.datasets[0].data.length >= max) wasteChart.data.datasets[0].data.shift();
  wasteChart.data.datasets[0].data.push(wasteDist);
  wasteChart.update('none');

  if (obsChart.data.datasets[0].data.length >= max) obsChart.data.datasets[0].data.shift();
  obsChart.data.datasets[0].data.push(obsDist);
  obsChart.update('none');

  [0, 1].forEach(i => {
    if (activityChart.data.datasets[i].data.length >= max) activityChart.data.datasets[i].data.shift();
  });
  activityChart.data.datasets[0].data.push(boatActive ? 1 : 0);
  activityChart.data.datasets[1].data.push(convActive ? 1 : 0);
  activityChart.update('none');
}

// ============================================
// UI UPDATERS
// ============================================
function updateSensorCards(d) {
  const wasteDist = parseFloat(d.wasteDist) || 0;
  const obsDist = parseFloat(d.obsDist) || 0;
  const boatStatus = (d.boatStatus || '').toString().trim();
  const conveyorStatus = (d.conveyorStatus || '').toString().trim();

  // Waste distance
  document.getElementById('wasteDistVal').textContent = wasteDist + ' cm';
  const wasteBarPct = Math.min((wasteDist / 200) * 100, 100);
  document.getElementById('wasteDistBar').style.width = wasteBarPct + '%';
  const wasteDetected = wasteDist > 0 && wasteDist < 30;
  setStatusPill('wasteDistStatus', wasteDetected ? 'DETECTED' : 'CLEAR', wasteDetected ? 'warn' : 'active');
  document.getElementById('wasteDetVal').textContent = wasteDetected ? 'WASTE FOUND' : 'CLEAR';
  setStatusPill('wasteDetPill', wasteDetected ? 'DETECTED' : 'SCANNING', wasteDetected ? 'warn' : '');

  // Obstacle distance
  document.getElementById('obsDistVal').textContent = obsDist + ' cm';
  const obsBarPct = Math.min((obsDist / 200) * 100, 100);
  document.getElementById('obsDistBar').style.width = obsBarPct + '%';
  const obsDetected = obsDist > 0 && obsDist < 40;
  setStatusPill('obsDistStatus', obsDetected ? 'OBSTACLE' : 'CLEAR', obsDetected ? 'danger' : 'active');
  document.getElementById('obsDetVal').textContent = obsDetected ? 'OBSTACLE!' : 'CLEAR';
  setStatusPill('obsDetPill', obsDetected ? 'DANGER' : 'CLEAR', obsDetected ? 'danger' : 'active');

  // Boat status
  const boatMoving = boatStatus === '1' || boatStatus.toUpperCase() === 'FORWARD';
  const boatStopped = boatStatus === '0' || boatStatus.toUpperCase() === 'STOP';
  const boatTurning = boatStatus === '2' || boatStatus.toUpperCase().includes('TURN');
  let boatLabel = boatMoving ? 'FORWARD' : boatStopped ? 'STOP' : boatTurning ? 'TURNING RIGHT' : boatStatus || '--';
  document.getElementById('boatStatusVal').textContent = boatLabel;
  setStatusPill('boatStatusPill', boatLabel, boatMoving ? 'active' : boatTurning ? 'warn' : 'danger');

  // Conveyor
  const convOn = conveyorStatus === '1' || conveyorStatus.toUpperCase() === 'ON';
  document.getElementById('conveyorVal').textContent = convOn ? 'RUNNING' : 'OFF';
  setStatusPill('conveyorPill', convOn ? 'ACTIVE' : 'OFF', convOn ? 'active' : '');

  // Status buttons
  clearStatusBtns();
  if (boatMoving) activateBtn('btn-forward', 'active');
  if (boatStopped || wasteDetected) activateBtn('btn-stop', 'active-red');
  if (boatTurning || obsDetected) activateBtn('btn-right', 'active-yellow');
  if (convOn) activateBtn('btn-conv-on', 'active-green');
  if (!convOn) activateBtn('btn-conv-off', 'active');

  // Boat animation
  const boatEl = document.getElementById('boatAnim');
  if (boatMoving) boatEl.style.animation = 'boatMove 1.5s ease-in-out infinite, boatFloat 2s ease-in-out infinite';
  else boatEl.style.animation = 'boatFloat 3s ease-in-out infinite';

  // System health & ESP
  document.getElementById('healthVal').textContent = 'NOMINAL';
  setStatusPill('healthPill', 'ONLINE', 'active');
  document.getElementById('espVal').textContent = 'CONNECTED';
  setStatusPill('espPill', 'ONLINE', 'active');
  activateSignalBars(3);

  // Footer
  document.getElementById('footerEsp').textContent = 'ONLINE';
  document.getElementById('footerEsp').className = 'tag-val online';

  // Diagnostics
  document.getElementById('battPct').textContent = '87%';
  document.getElementById('battFill').style.width = '87%';
  document.getElementById('cpuTemp').textContent = '42°C';
  document.getElementById('memUsage').textContent = '120 KB';
  document.getElementById('signalPct').textContent = '-62dBm';
  document.getElementById('fpsCnt').textContent = '24';

  // Last update
  document.getElementById('lastUpdate').textContent = 'Last update: ' + new Date().toLocaleTimeString();

  // Charts
  pushChartData(wasteDist, obsDist, boatMoving, convOn);

  // WiFi indicator
  document.getElementById('wifiDot').className = 'pulse-dot online';
  document.getElementById('wifiLabel').textContent = 'ONLINE';

  // Notifications
  if (wasteDetected) showNotif('Waste Detected', 'Conveyor activated — collecting waste.', 'warn');
  if (obsDetected) showNotif('Obstacle Detected!', 'Boat turning right to avoid collision.', 'danger');
}

function setStatusPill(id, text, cls) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = 'sc-status ' + (cls || '');
}

function clearStatusBtns() {
  ['btn-forward', 'btn-stop', 'btn-right', 'btn-conv-on', 'btn-conv-off'].forEach(id => {
    const el = document.getElementById(id);
    el.className = 'status-btn';
  });
}

function activateBtn(id, cls) {
  document.getElementById(id).classList.add(cls);
}

function activateSignalBars(count) {
  document.querySelectorAll('.sbar').forEach((bar, i) => {
    bar.classList.toggle('active', i < count);
  });
}

// ============================================
// DEMO DATA (when no API configured)
// ============================================
function getDemoData() {
  const t = Date.now() / 1000;
  const wasteDist = Math.round(15 + Math.sin(t * 0.3) * 20 + Math.random() * 5);
  const obsDist = Math.round(80 + Math.sin(t * 0.15) * 40 + Math.random() * 5);
  const boatOn = Math.sin(t * 0.1) > 0;
  const convOn = wasteDist < 30;
  return {
    wasteDist,
    obsDist,
    boatStatus: boatOn ? '1' : obsDist < 40 ? '2' : '0',
    conveyorStatus: convOn ? '1' : '0',
  };
}

// ============================================
// THINGSPEAK FETCH
// ============================================
async function fetchThingSpeak() {
  if (!STATE.channelId || !STATE.apiKey) {
    updateSensorCards(getDemoData());
    return;
  }
  try {
    const url = `${CONFIG.tsBaseUrl}/${STATE.channelId}/feeds.json?api_key=${STATE.apiKey}&results=1`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    const feed = json.feeds && json.feeds[0];
    if (!feed) throw new Error('No feed data');
    updateSensorCards({
      wasteDist: feed.field1 || 0,
      obsDist: feed.field2 || 0,
      boatStatus: feed.field3 || '0',
      conveyorStatus: feed.field4 || '0',
    });
    STATE.connected = true;
    setTsStatus(true);
    showNotif('ThingSpeak', 'Data fetched successfully.', 'success');
  } catch (err) {
    console.warn('ThingSpeak error:', err.message);
    setTsStatus(false);
    updateSensorCards(getDemoData());
  }
}

function setTsStatus(ok) {
  const chip = document.getElementById('tsChip');
  const label = document.getElementById('tsLabel');
  const footer = document.getElementById('footerTs');
  label.textContent = ok ? 'CONNECTED' : 'ERROR';
  chip.style.borderColor = ok ? 'rgba(0,255,136,0.3)' : 'rgba(255,61,113,0.3)';
  chip.style.color = ok ? 'var(--green)' : 'var(--red)';
  footer.textContent = ok ? 'CONNECTED' : 'DISCONNECTED';
  footer.className = ok ? 'tag-val online' : 'tag-val';
}

function startFetching() {
  if (STATE.fetchTimer) clearInterval(STATE.fetchTimer);
  fetchThingSpeak();
  STATE.fetchTimer = setInterval(fetchThingSpeak, CONFIG.refreshInterval);
}

// ============================================
// SETTINGS PANEL
// ============================================
function openSettings() {
  const panel = document.getElementById('settingsPanelInline');
  panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  if (panel.style.display === 'block') {
    document.getElementById('chanId').value = STATE.channelId;
    document.getElementById('apiKey').value = STATE.apiKey;
    panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function closeSettings() {
  document.getElementById('settingsPanelInline').style.display = 'none';
}

function saveSettings() {
  const cid = document.getElementById('chanId').value.trim();
  const key = document.getElementById('apiKey').value.trim();
  if (!cid || !key) {
    document.getElementById('settingsStatus').style.color = 'var(--red)';
    document.getElementById('settingsStatus').textContent = '✗ Channel ID and API Key are required.';
    return;
  }
  STATE.channelId = cid;
  STATE.apiKey = key;
  localStorage.setItem('boat1_channelId', cid);
  localStorage.setItem('boat1_apiKey', key);
  document.getElementById('settingsStatus').style.color = 'var(--green)';
  document.getElementById('settingsStatus').textContent = '✓ Saved! Connecting to ThingSpeak...';
  startFetching();
  showNotif('Settings Saved', 'ThingSpeak connection initiated.', 'success');
  setTimeout(closeSettings, 1500);
}

function testConnection() {
  document.getElementById('settingsStatus').style.color = 'var(--cyan)';
  document.getElementById('settingsStatus').textContent = '⟳ Testing connection...';
  fetchThingSpeak().then(() => {
    document.getElementById('settingsStatus').textContent = STATE.connected ? '✓ Connection OK' : '✗ Connection failed';
    document.getElementById('settingsStatus').style.color = STATE.connected ? 'var(--green)' : 'var(--red)';
  });
}

function resetSettings() {
  localStorage.removeItem('boat1_channelId');
  localStorage.removeItem('boat1_apiKey');
  STATE.channelId = '';
  STATE.apiKey = '';
  document.getElementById('chanId').value = '';
  document.getElementById('apiKey').value = '';
  document.getElementById('settingsStatus').style.color = 'var(--yellow)';
  document.getElementById('settingsStatus').textContent = '⚠ Settings cleared. Running in demo mode.';
  showNotif('Settings Reset', 'Running in demo mode.', 'warn');
}

function loadSettings() {
  STATE.channelId = localStorage.getItem('boat1_channelId') || '';
  STATE.apiKey = localStorage.getItem('boat1_apiKey') || '';
}

// ============================================
// NOTIFICATIONS
// ============================================
const recentNotifs = new Set();
function showNotif(title, msg, type = '') {
  const key = title + msg;
  if (recentNotifs.has(key)) return;
  recentNotifs.add(key);
  setTimeout(() => recentNotifs.delete(key), 10000);

  const area = document.getElementById('notifArea');
  const el = document.createElement('div');
  el.className = 'notif ' + type;
  const icons = { warn: 'fa-exclamation-circle', danger: 'fa-skull-crossbones', success: 'fa-check-circle', '': 'fa-info-circle' };
  el.innerHTML = `
    <div class="notif-icon"><i class="fas ${icons[type] || 'fa-info-circle'}"></i></div>
    <div class="notif-body">
      <div class="notif-title">${title}</div>
      <div class="notif-msg">${msg}</div>
    </div>
    <div class="notif-close" onclick="this.parentElement.remove()"><i class="fas fa-times"></i></div>
  `;
  area.appendChild(el);
  setTimeout(() => { if (el.parentElement) el.remove(); }, 6000);
}

// ============================================
// AI DETECTION SIMULATION
// ============================================
function simulateAI() {
  const labels = ['NO DETECTION', 'PLASTIC BOTTLE', 'FOAM DEBRIS', 'PLASTIC BAG', 'WASTE CLUSTER'];
  const colors = ['var(--cyan)', 'var(--yellow)', 'var(--yellow)', 'var(--red)', 'var(--red)'];
  let idx = 0;
  setInterval(() => {
    idx = Math.random() < 0.7 ? 0 : Math.floor(Math.random() * labels.length);
    const el = document.getElementById('aiDetLabel');
    el.textContent = (idx > 0 ? '⚠ ' : '') + labels[idx];
    el.style.color = colors[idx];
    document.getElementById('fpsCnt').textContent = Math.floor(Math.random() * 4 + 22);
  }, 3000);
}

// ============================================
// INIT
// ============================================
function initApp() {
  initParticles();
  initClock();
  initCharts();
  loadSettings();
  startFetching();
  simulateAI();
  showNotif('BOAT-1 Online', 'System initialized and monitoring active.', 'success');
}

// Start boot sequence on load
window.addEventListener('DOMContentLoaded', runBootSequence);

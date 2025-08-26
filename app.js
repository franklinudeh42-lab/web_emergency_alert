/* ======= Storage Helpers ======= */
const LS = {
  users: "ca_users",
  alerts: "ca_alerts",
  reports: "ca_reports",
  me: "ca_current_user",
};

function get(key, fallback = []) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function set(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

/* ======= Demo Users / Auth ======= */
function bootstrapDemoUsers() {
  const users = get(LS.users, []);
  if (users.length) return;
  set(LS.users, [
    {
      email: "admin@campus.edu",
      password: "admin123",
      role: "security",
      name: "Security Admin",
    },
    {
      email: "student@campus.edu",
      password: "student123",
      role: "student",
      name: "Jane Student",
    },
  ]);
}

function login(email, password, role) {
  const users = get(LS.users, []);
  const u = users.find(
    (x) => x.email === email && x.password === password && x.role === role
  );
  if (!u) return false;
  set(LS.me, u);
  return true;
}
function getCurrentUser() {
  return get(LS.me, null);
}
function logout() {
  localStorage.removeItem(LS.me);
  window.location.href = "index.html";
}

function guardRole(roleExpected) {
  const me = getCurrentUser();
  if (!me || me.role !== roleExpected) window.location.href = "index.html";
}

/* ======= Alerts & Reports ======= */
function saveAlert(alert) {
  const alerts = get(LS.alerts, []);
  // Attach ack set
  alert.acks = []; // list of emails that acknowledged
  alerts.unshift(alert);
  set(LS.alerts, alerts);
}
function listAlerts() {
  return get(LS.alerts, []);
}

function toggleAcknowledge(alertId, userEmail) {
  const alerts = listAlerts();
  const idx = alerts.findIndex((a) => a.id === alertId);
  if (idx === -1) return;
  const setAck = new Set(alerts[idx].acks || []);
  if (setAck.has(userEmail)) setAck.delete(userEmail);
  else setAck.add(userEmail);
  alerts[idx].acks = Array.from(setAck);
  set(LS.alerts, alerts);
}

function saveReport(report) {
  const reports = get(LS.reports, []);
  reports.unshift(report);
  set(LS.reports, reports);
}
function listReports() {
  return get(LS.reports, []);
}

/* ======= Cross-tab Broadcast ======= */
const channel = new BroadcastChannel("campus-alerts");
function broadcast(type, payload) {
  channel.postMessage({ type, payload });
}
function listen(fn) {
  channel.onmessage = (e) => fn(e.data.type, e.data.payload);
}

/* ======= UI Bits ======= */
function timeAgo(ts) {
  const ms = Date.now() - ts;
  const s = Math.round(ms / 1000),
    m = Math.round(s / 60),
    h = Math.round(m / 60);
  if (s < 60) return `${s}s ago`;
  if (m < 60) return `${m}m ago`;
  return `${h}h ago`;
}

function severityBadge(sev) {
  const map = { info: "info", warning: "warning", critical: "critical" };
  return `<span class="badge ${
    map[sev] || "info"
  }">${sev.toUpperCase()}</span>`;
}

function renderAlerts() {
  const root = document.getElementById("alertList");
  if (!root) return;
  const alerts = listAlerts();
  root.innerHTML =
    alerts
      .map(
        (a) => `
    <div class="item">
      <div class="row" style="gap:8px; align-items:flex-start;">
        <div>${severityBadge(a.severity)}</div>
        <div>
          <div><strong>${a.category}</strong>${
          a.location ? " · " + a.location : ""
        }</div>
          <div class="muted small">${new Date(a.ts).toLocaleString()} · by ${
          a.createdBy
        }</div>
        </div>
      </div>
      <p style="margin:.5rem 0 0">${a.message}</p>
      <div class="row" style="margin-top:8px;">
        <span class="muted small">${a.acks?.length || 0} acknowledgments</span>
      </div>
    </div>
  `
      )
      .join("") || `<p class="muted">No alerts yet.</p>`;
}

function renderReports() {
  const root = document.getElementById("reportList");
  if (!root) return;
  const reports = listReports();
  root.innerHTML =
    reports
      .map(
        (r) => `
    <div class="item">
      <div class="row">
        <strong>${r.category}</strong>
        <span class="muted small">${timeAgo(r.ts)}</span>
      </div>
      <div class="muted small">${r.userEmail || "anonymous"}</div>
      <div><strong>Location:</strong> ${r.location}</div>
      <p style="margin:.5rem 0 0">${r.details}</p>
    </div>
  `
      )
      .join("") || `<p class="muted">No reports yet.</p>`;
}

function renderStudentAlerts() {
  const root = document.getElementById("studentAlertList");
  if (!root) return;
  const me = getCurrentUser();
  const alerts = listAlerts();
  root.innerHTML =
    alerts
      .map((a) => {
        const acked = (a.acks || []).includes(me.email);
        return `
      <div class="item">
        <div class="row">
          <div>${severityBadge(a.severity)}</div>
          <div><strong>${a.category}</strong>${
          a.location ? " · " + a.location : ""
        }</div>
          <span class="muted small">${timeAgo(a.ts)}</span>
        </div>
        <p style="margin:.5rem 0 0">${a.message}</p>
        <div class="row">
          <button class="btn ${acked ? "" : "primary"}" onclick="ack('${
          a.id
        }')">${acked ? "Acknowledged" : "Acknowledge"}</button>
          ${a.requireAck ? '<span class="muted small">Required</span>' : ""}
        </div>
      </div>
    `;
      })
      .join("") || `<p class="muted">No alerts yet.</p>`;
}

function ack(id) {
  const me = getCurrentUser();
  toggleAcknowledge(id, me.email);
  broadcast("ack-changed", { id });
  renderStudentAlerts();
  toast("Acknowledged");
}

/* ======= Notifications ======= */
function enableNotifications() {
  if (!("Notification" in window)) {
    toast("Notifications not supported", "error");
    return;
  }
  Notification.requestPermission().then((perm) => {
    if (perm === "granted") toast("Browser notifications enabled");
    else toast("Permission denied", "error");
  });
}
function tryBrowserNotify(alert) {
  if (!("Notification" in window)) return;
  if (Notification.permission === "granted") {
    new Notification(`${alert.severity.toUpperCase()}: ${alert.category}`, {
      body: alert.message,
    });
  }
}
function notifyInPage(alert) {
  const el = document.createElement("div");
  el.className = "banner";
  el.innerHTML = `<strong>${alert.category}</strong> — ${alert.message}`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 5000);
}

/* ======= Toast ======= */
function toast(msg, type) {
  const el = document.createElement("div");
  el.className = "toast" + (type === "error" ? " error" : "");
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2400);
}

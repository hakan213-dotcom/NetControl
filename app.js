let state = { devices: [], blockedSites: [], logs: [] };

const $ = id => document.getElementById(id);

async function api(url, options = {}) {
  const r = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || "Request failed");
  return data;
}

function toast(message) {
  const t = $("toast");
  t.textContent = message;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function showPage(name) {
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === name));
  document.querySelectorAll(".nav").forEach(b => b.classList.toggle("active", b.dataset.page === name));
  $("pageTitle").textContent = {
    dashboard: "Dashboard",
    devices: "MAC Registration",
    traffic: "Traffic Engineering",
    content: "Content Moderation"
  }[name];
}

document.querySelectorAll(".nav").forEach(b => b.addEventListener("click", () => showPage(b.dataset.page)));

async function refresh() {
  state = await api("/api/state");

  $("total").textContent = state.devices.length;
  $("allowed").textContent = state.devices.filter(d => d.status === "Allowed").length;
  $("blocked").textContent = state.devices.filter(d => d.status === "Blocked").length;
  $("sitesCount").textContent = state.blockedSites.length;

  const rows = state.devices.map(d =>
    `<div class="device-row">` +
      `<div>` +
        `<div class="device-name">${esc(d.name)}</div>` +
        `<div class="muted">${esc(d.mac)} ${d.ip ? "· " + esc(d.ip) : ""}</div>` +
      `</div>` +
      `<span class="status ${d.status}">${d.status}</span>` +
    `</div>`
  ).join("");
  $("dashDevices").innerHTML = rows || '<div class="empty">No registered devices yet.</div>';

  $("deviceTable").innerHTML = state.devices.map(d =>
    `<div class="device-row">` +
      `<div>` +
        `<div class="device-name">${esc(d.name)}</div>` +
        `<div class="muted">${esc(d.mac)} · ${esc(d.ip || "IP not set")}</div>` +
      `</div>` +
      `<span class="status ${d.status}">${d.status}</span>` +
      `<div class="actions">` +
        `<button class="small-btn ${d.status === "Allowed" ? "danger" : "good"}" onclick="toggleDevice(${d.id},'${d.status === "Allowed" ? "Blocked" : "Allowed"}')">${d.status === "Allowed" ? "Block" : "Allow"}</button>` +
        `<button class="small-btn" onclick="removeDevice(${d.id})">Delete</button>` +
      `</div>` +
    `</div>`
  ).join("") || '<div class="empty">No devices registered.</div>';

  $("trafficTable").innerHTML =
    '<div class="table-head"><span>Device</span><span>MAC address</span><span>Limit (Mbps)</span><span>Priority</span></div>' +
    state.devices.map(d =>
      `<div class="traffic-row">` +
        `<b>${esc(d.name)}</b>` +
        `<span>${esc(d.mac)}</span>` +
        `<input type="number" min="1" max="1000" value="${d.limit}" onchange="updateTraffic(${d.id},'limit',this.value)">` +
        `<select onchange="updateTraffic(${d.id},'priority',this.value)">` +
          `<option ${d.priority === "Low" ? "selected" : ""}>Low</option>` +
          `<option ${d.priority === "Normal" ? "selected" : ""}>Normal</option>` +
          `<option ${d.priority === "High" ? "selected" : ""}>High</option>` +
        `</select>` +
      `</div>`
    ).join("") || '<div class="empty">Register a device first.</div>';

  $("siteList").innerHTML = state.blockedSites.map(s =>
    `<div class="site-row">` +
      `<span>⛔ ${esc(s)}</span>` +
      `<button class="small-btn danger" onclick="removeSite('${encodeURIComponent(s)}')">Remove</button>` +
    `</div>`
  ).join("") || '<div class="empty">No blocked websites.</div>';

  $("logs").innerHTML = state.logs.slice(0, 6).map(x => `<div class="log-row">${esc(x)}</div>`).join("");
}

async function toggleDevice(id, status) {
  try {
    await api(`/api/devices/${id}/status`, { method: "POST", body: JSON.stringify({ status }) });
    await refresh();
    toast(`Device marked ${status}.`);
  } catch (e) {
    toast(e.message);
  }
}

async function removeDevice(id) {
  if (!confirm("Delete this device registration?")) return;
  try {
    await api(`/api/devices/${id}`, { method: "DELETE" });
    await refresh();
    toast("Device removed.");
  } catch (e) {
    toast(e.message);
  }
}

async function updateTraffic(id, key, value) {
  try {
    await api(`/api/devices/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ [key]: key === "limit" ? Number(value) : value })
    });
    await refresh();
    toast("Traffic policy saved.");
  } catch (e) {
    toast(e.message);
    refresh();
  }
}

async function removeSite(domain) {
  try {
    await api(`/api/sites/${domain}`, { method: "DELETE" });
    await refresh();
    toast("Domain removed.");
  } catch (e) {
    toast(e.message);
  }
}

$("deviceForm").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    await api("/api/devices", {
      method: "POST",
      body: JSON.stringify({ name: $("deviceName").value, mac: $("mac").value, ip: $("ip").value })
    });
    e.target.reset();
    await refresh();
    toast("Device registered.");
  } catch (err) {
    toast(err.message);
  }
});

$("siteForm").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    await api("/api/sites", { method: "POST", body: JSON.stringify({ domain: $("domain").value }) });
    e.target.reset();
    await refresh();
    toast("Website added to block list.");
  } catch (err) {
    toast(err.message);
  }
});

$("scanBtn").addEventListener("click", async () => {
  $("scanResult").textContent = "Scanning Windows neighbor table...";
  try {
    const rows = await api("/api/scan");
    $("scanResult").innerHTML = rows.length
      ? rows.map(x => `${esc(x.ip)} — ${esc(x.mac)} (${esc(x.state)})`).join("<br>")
      : "No neighbor devices found. Connect a device to the hotspot first.";
  } catch (e) {
    $("scanResult").textContent = e.message;
  }
});

refresh().catch(e => toast(e.message));

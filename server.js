const express = require("express");
const path = require("path");
const { execFile } = require("child_process");

const app = express();
const PORT = 3000;
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

let devices = [
  { id: 1, name: "Demo Phone", mac: "AA:BB:CC:11:22:33", ip: "192.168.137.2", status: "Allowed", limit: 10, priority: "Normal" },
  { id: 2, name: "Demo Laptop", mac: "DD:EE:FF:44:55:66", ip: "192.168.137.3", status: "Blocked", limit: 5, priority: "Low" }
];
let blockedSites = ["example-gambling.test", "malware-test.test"];
let logs = ["System started. Demo data loaded."];

function log(message) {
  logs.unshift(`${new Date().toLocaleString()} — ${message}`);
  logs = logs.slice(0, 100);
}

// The firewall action is an experimental Windows host-firewall rule.
// It does NOT guarantee filtering of forwarded Mobile Hotspot client traffic.
function runPowerShell(script) {
  return new Promise((resolve, reject) => {
    execFile("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
      { windowsHide: true }, (error, stdout, stderr) => {
        if (error) return reject(new Error(stderr || error.message));
        resolve(stdout.trim());
      });
  });
}

app.get("/api/state", (req, res) => res.json({ devices, blockedSites, logs }));

app.post("/api/devices", (req, res) => {
  const { name, mac, ip } = req.body;
  const cleanMac = String(mac || "").trim().toUpperCase();
  const macPattern = /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/;
  if (!name || !macPattern.test(cleanMac)) return res.status(400).json({ error: "Enter a device name and valid MAC (AA:BB:CC:11:22:33)." });
  if (devices.some(d => d.mac === cleanMac)) return res.status(400).json({ error: "MAC address already registered." });
  const device = { id: Date.now(), name: String(name).trim(), mac: cleanMac, ip: String(ip || "").trim(), status: "Allowed", limit: 10, priority: "Normal" };
  devices.push(device);
  log(`Registered ${device.name} (${device.mac}).`);
  res.json(device);
});

app.post("/api/devices/:id/status", async (req, res) => {
  const device = devices.find(d => d.id === Number(req.params.id));
  if (!device) return res.status(404).json({ error: "Device not found." });
  const status = req.body.status;
  if (!["Allowed", "Blocked"].includes(status)) return res.status(400).json({ error: "Invalid status." });

  // Blokir klien hotspot: arahkan IP-nya ke MAC palsu di tabel neighbor laptop,
  // sehingga balasan dari internet tidak sampai ke HP tersebut.
  const ip = device.ip;
  if (!/^192\.168\.137\.([2-9]|[1-9]\d|1\d\d|2[0-4]\d|25[0-4])$/.test(ip)) {
    return res.status(400).json({ error: "Isi IP perangkat hotspot (192.168.137.x)." });
  }
  const find = "$ErrorActionPreference='Stop'; $i=(Get-NetIPAddress -IPAddress '192.168.137.1').InterfaceIndex; ";
  const remove = `if (Get-NetNeighbor -InterfaceIndex $i -IPAddress '${ip}' -ErrorAction SilentlyContinue) { Remove-NetNeighbor -InterfaceIndex $i -IPAddress '${ip}' -Confirm:$false }; `;
  const add = `New-NetNeighbor -InterfaceIndex $i -IPAddress '${ip}' -LinkLayerAddress '02-00-00-00-00-01' -State Permanent -PolicyStore ActiveStore | Out-Null`;
  try {
    await runPowerShell(find + remove + (status === "Blocked" ? add : "exit 0"));
  } catch (e) {
    return res.status(500).json({ error: `Gagal. Pastikan hotspot nyala dan terminal Run as administrator. ${e.message}` });
  }
  device.status = status;
  log(`${device.name} marked ${status}.`);
  res.json(device);
});

app.delete("/api/devices/:id", (req, res) => {
  const before = devices.length;
  devices = devices.filter(d => d.id !== Number(req.params.id));
  if (before === devices.length) return res.status(404).json({ error: "Device not found." });
  log("Removed a device registration.");
  res.json({ ok: true });
});

app.patch("/api/devices/:id", (req, res) => {
  const device = devices.find(d => d.id === Number(req.params.id));
  if (!device) return res.status(404).json({ error: "Device not found." });
  if (req.body.limit !== undefined) {
    const n = Number(req.body.limit);
    if (!Number.isFinite(n) || n < 1 || n > 1000) return res.status(400).json({ error: "Bandwidth limit must be 1–1000 Mbps." });
    device.limit = n;
  }
  if (req.body.priority) device.priority = req.body.priority;
  log(`Updated traffic policy for ${device.name}.`);
  res.json(device);
});

app.post("/api/sites", (req, res) => {
  const domain = String(req.body.domain || "").trim().toLowerCase();
  if (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(domain))
    return res.status(400).json({ error: "Enter a valid domain, e.g. example.com." });
  if (!blockedSites.includes(domain)) blockedSites.push(domain);
  log(`Added ${domain} to content moderation block list.`);
  res.json({ blockedSites });
});

app.delete("/api/sites/:domain", (req, res) => {
  const domain = decodeURIComponent(req.params.domain);
  blockedSites = blockedSites.filter(x => x !== domain);
  log(`Removed ${domain} from the block list.`);
  res.json({ blockedSites });
});

app.get("/api/scan", async (req, res) => {
  if (process.platform !== "win32") return res.status(400).json({ error: "Network scan is available on Windows only." });
  try {
    const output = await runPowerShell("Get-NetNeighbor -AddressFamily IPv4 | Where-Object {$_.State -ne 'Unreachable' -and $_.LinkLayerAddress -ne '00-00-00-00-00-00'} | Select-Object IPAddress,LinkLayerAddress,State | ConvertTo-Json -Compress");
    const parsed = output ? JSON.parse(output) : [];
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    res.json(rows.map(x => ({ ip: x.IPAddress, mac: String(x.LinkLayerAddress || "").replace(/-/g, ":").toUpperCase(), state: x.State })));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => console.log(`Smart WiFi Management running at http://localhost:${PORT}`));
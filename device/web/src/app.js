import { Coordinates, CalculationMethod, PrayerTimes, Madhab } from "adhan";
import * as gems from "./gems.js";

const $ = (s) => document.querySelector(s);
const NATIVE = typeof window.SiqaDevice !== "undefined";
const PRAYERS = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];
const NAMES = { fajr: "Fajr", sunrise: "Sunrise", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha" };

const CITIES = [
  ["Houston, TX", 29.7604, -95.3698], ["Dallas, TX", 32.7767, -96.797], ["Austin, TX", 30.2672, -97.7431],
  ["San Antonio, TX", 29.4241, -98.4936], ["Chicago, IL", 41.8781, -87.6298], ["New York, NY", 40.7128, -74.006],
  ["Los Angeles, CA", 34.0522, -118.2437], ["Atlanta, GA", 33.749, -84.388], ["Detroit, MI", 42.3314, -83.0458],
  ["Washington, DC", 38.9072, -77.0369], ["Denver, CO", 39.7392, -104.9903], ["Custom", null, null],
];
const METHODS = {
  NorthAmerica: "ISNA (North America)", MuslimWorldLeague: "Muslim World League", Egyptian: "Egyptian",
  UmmAlQura: "Umm al-Qura", Karachi: "Karachi", MoonsightingCommittee: "Moonsighting Committee",
};
// Arabic without diacritics; English renderings are plain-language paraphrases.
const AYAT = [
  ["إن مع العسر يسرا", "Indeed, with hardship comes ease.", "Ash-Sharh 94:6"],
  ["فاذكروني أذكركم", "So remember Me; I will remember you.", "Al-Baqarah 2:152"],
  ["ألا بذكر الله تطمئن القلوب", "Truly, in the remembrance of Allah hearts find rest.", "Ar-Ra'd 13:28"],
  ["لا يكلف الله نفسا إلا وسعها", "Allah does not burden a soul beyond what it can bear.", "Al-Baqarah 2:286"],
  ["ومن يتوكل على الله فهو حسبه", "Whoever relies on Allah, He is enough for them.", "At-Talaq 65:3"],
  ["رب زدني علما", "My Lord, increase me in knowledge.", "Ta-Ha 20:114"],
  ["إن الله مع الصابرين", "Indeed, Allah is with the patient.", "Al-Baqarah 2:153"],
  ["لا تقنطوا من رحمة الله", "Do not despair of the mercy of Allah.", "Az-Zumar 39:53"],
  ["فبأي آلاء ربكما تكذبان", "So which of your Lord's favors will you deny?", "Ar-Rahman 55:13"],
  ["إياك نعبد وإياك نستعين", "You alone we worship, and You alone we ask for help.", "Al-Fatihah 1:5"],
];

const DEFAULTS = {
  city: "Houston, TX", lat: 29.7604, lng: -95.3698, method: "NorthAmerica", madhab: "shafi", masjid: "",
  iqamah: { fajr: 20, dhuhr: 15, asr: 10, maghrib: 5, isha: 15 },
  athan: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
  preMinutes: 30, hijriAdjust: 0, kiosk: false, pin: "", askEnabled: true, gemsUrl: "https://www.siqa.us",
};
let S;
try { S = Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem("siqa.device") || "null") || {}); }
catch { S = { ...DEFAULTS }; }
const firstRun = !localStorage.getItem("siqa.device");
const save = () => localStorage.setItem("siqa.device", JSON.stringify(S));

// ---------- athan audio (IndexedDB) ----------
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open("siqa-device", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("audio");
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function putAudio(key, blob) { const db = await idb(); return new Promise((res) => { const t = db.transaction("audio", "readwrite"); t.objectStore("audio").put(blob, key); t.oncomplete = res; }); }
async function getAudio(key) { try { const db = await idb(); return await new Promise((res) => { const q = db.transaction("audio").objectStore("audio").get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch { return null; } }

// ---------- prayer times ----------
let today = null, times = null;
function compute(date) {
  const p = CalculationMethod[S.method] ? CalculationMethod[S.method]() : CalculationMethod.NorthAmerica();
  p.madhab = S.madhab === "hanafi" ? Madhab.Hanafi : Madhab.Shafi;
  const t = new PrayerTimes(new Coordinates(+S.lat, +S.lng), date, p);
  const o = {}; PRAYERS.forEach((k) => (o[k] = t[k])); return o;
}
const fmt = (d) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const iqamahOf = (k) => (k === "sunrise" ? null : new Date(times[k].getTime() + (+S.iqamah[k] || 0) * 60000));

function nextPrayer(now) {
  for (const k of PRAYERS) if (k !== "sunrise" && times[k] > now) return [k, times[k]];
  const tm = compute(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  return ["fajr", tm.fajr];
}

// ---------- Hijri date ----------
const HMONTHS = ["Muharram", "Safar", "Rabi al-Awwal", "Rabi al-Thani", "Jumada al-Ula", "Jumada al-Akhirah", "Rajab", "Sha'ban", "Ramadan", "Shawwal", "Dhu al-Qadah", "Dhu al-Hijjah"];
function hijri(date, adjust) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + adjust, 12);
  // Prefer the device's Umm al-Qura calendar, but only if it really returns an Islamic date
  for (const cal of ["islamic-umalqura", "islamic-civil"]) {
    try {
      const f = new Intl.DateTimeFormat("en-u-ca-" + cal + "-nu-latn", { day: "numeric", month: "numeric", year: "numeric" });
      if (f.resolvedOptions().calendar !== cal) continue;
      const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
      const day = +p.day, mon = +p.month, yr = parseInt(String(p.year || p.relatedYear || ""), 10);
      if (day >= 1 && day <= 30 && mon >= 1 && mon <= 12 && yr > 1400 && yr < 1600) return `${day} ${HMONTHS[mon - 1]} ${yr}`;
    } catch {}
  }
  // Fallback: tabular (Kuwaiti) Islamic calendar, can be a day off from local sighting
  const jd = Math.floor((d.getTime() / 86400000) + 2440587.5);
  let l = jd - 1948440 + 10632; const n = Math.floor((l - 1) / 10631); l = l - 10631 * n + 354;
  const j = Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l = l - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const m = Math.floor((24 * l) / 709), day = l - Math.floor((709 * m) / 24), y = 30 * n + j - 30;
  return `${day} ${HMONTHS[m - 1]} ${y}`;
}

// ---------- render ----------
function renderRow(now) {
  const [nk, nt] = nextPrayer(now);
  const tomorrow = nt.getDate() !== now.getDate();
  $("#row").innerHTML = PRAYERS.map((k) => {
    const next = k === nk;
    const tk = next && tomorrow ? nt : times[k];
    const iq = k === "sunrise" ? null : new Date(tk.getTime() + (+S.iqamah[k] || 0) * 60000);
    const icon = k === "sunrise" ? "" : S.athan[k]
      ? `<svg role="img" aria-label="Athan on" viewBox="0 0 24 24" class="spk on"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>`
      : `<svg role="img" aria-label="Athan muted" viewBox="0 0 24 24" class="spk"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/></svg>`;
    const [hm, ap] = fmt(tk).split(" ");
    return `<div class="pc${next ? " next" : ""}"><div class="pt"><span>${NAMES[k]}${next ? (tomorrow ? " · Tomorrow" : " · Next") : ""}</span>${icon}</div>
      <div class="ptime">${hm} <small>${ap}</small></div><div class="piq">${iq ? "Iqamah " + fmt(iq) : "No athan"}</div></div>`;
  }).join("");
}

function renderDay(now) {
  times = compute(now);
  today = now.toDateString();
  const g = now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const h = hijri(now, +S.hijriAdjust || 0);
  $("#date").textContent = h ? `${g} · ${h}` : g;
  const day = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5);
  const a = AYAT[day % AYAT.length];
  $("#ayah-ar").textContent = a[0]; $("#ayah-en").textContent = a[1]; $("#ayah-ref").textContent = a[2];
  $("#city").textContent = S.city === "Custom" ? `${(+S.lat).toFixed(2)}, ${(+S.lng).toFixed(2)}` : S.city;
  renderRow(now);
}

let lastMinute = -1;
const fired = new Set(JSON.parse(sessionStorage.getItem("fired") || "[]"));
function tick() {
  const now = new Date();
  if (now.toDateString() !== today) renderDay(now);
  const [hm, ap] = fmt(now).split(" ");
  $("#clock").textContent = hm; $("#ampm").textContent = ap;
  const [nk, nt] = nextPrayer(now);
  const mins = Math.ceil((nt - now) / 60000);
  $("#next-name").textContent = `${NAMES[nk]} at ${fmt(nt)}`;
  $("#next-in").textContent = mins >= 60 ? `in ${Math.floor(mins / 60)} hr ${mins % 60} min` : `in ${mins} min`;
  $("#next-in").classList.toggle("soon", mins <= S.preMinutes);
  const iq = new Date(nt.getTime() + (+S.iqamah[nk] || 0) * 60000);
  const where = S.masjid ? ` at ${S.masjid}` : "";
  $("#next-sub").textContent = `${iq ? `Iqamah ${fmt(iq)}${where} · ` : ""}${S.athan[nk] ? "Athan will play aloud" : "Athan is muted for this prayer"}`;
  if (now.getMinutes() !== lastMinute) { lastMinute = now.getMinutes(); renderRow(now); }
  // athan trigger: within 90 s after the time, once per prayer per day
  for (const k of PRAYERS) {
    if (k === "sunrise") continue;
    const key = today + k, dt = now - times[k];
    if (dt >= 0 && dt < 90000 && !fired.has(key)) {
      fired.add(key); sessionStorage.setItem("fired", JSON.stringify([...fired]));
      if (S.athan[k]) startAthan(k);
    }
  }
}

// ---------- athan ----------
let audio = null, athanTimer = null;
async function startAthan(k) {
  if (NATIVE) try { window.SiqaDevice.showHome(); } catch {}
  if (!$("#ask").hidden) closeAsk();
  const wasPlaying = gems.pause();
  $("#athan-resume").hidden = !wasPlaying;
  $("#athan-kicker").textContent = wasPlaying ? "Paused for the athan" : "Time for prayer";
  $("#athan-sub").textContent = wasPlaying ? `Your lecture will pick up at ${gems.pauseLabel()}.` : "";
  $("#athan-name").textContent = NAMES[k];
  $("#athan-time").textContent = fmt(times[k]);
  $("#athan").hidden = false;
  stopAudio();
  const blob = (k === "fajr" && (await getAudio("fajr"))) || (await getAudio("main"));
  if (blob) {
    audio = new Audio(URL.createObjectURL(blob));
    audio.onended = () => (athanTimer = setTimeout(endAthan, 60000));
    audio.play().catch(() => chime());
  } else chime();
  clearTimeout(athanTimer); athanTimer = setTimeout(endAthan, 6 * 60000);
}
function stopAudio() { if (audio) { audio.pause(); audio = null; } }
function endAthan() { stopAudio(); clearTimeout(athanTimer); $("#athan").hidden = true; }
function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 1.2, 2.4].forEach((t, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = [659.25, 783.99, 987.77][i]; o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 1.6);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 1.7);
    });
  } catch {}
}

// ---------- settings ----------
function openSettings() {
  const f = $("#settings form");
  f.city.innerHTML = CITIES.map(([n]) => `<option${n === S.city ? " selected" : ""}>${n}</option>`).join("");
  f.method.innerHTML = Object.entries(METHODS).map(([k, v]) => `<option value="${k}"${k === S.method ? " selected" : ""}>${v}</option>`).join("");
  f.madhab.value = S.madhab; f.lat.value = S.lat; f.lng.value = S.lng; f.masjid.value = S.masjid;
  f.preMinutes.value = S.preMinutes; f.hijriAdjust.value = S.hijriAdjust || 0; f.gemsUrl.value = S.gemsUrl; f.kiosk.checked = !!S.kiosk;
  for (const k of ["fajr", "dhuhr", "asr", "maghrib", "isha"]) { f["iq_" + k].value = S.iqamah[k]; f["ath_" + k].checked = !!S.athan[k]; }
  toggleCustom();
  Promise.all([getAudio("main"), getAudio("fajr")]).then(([m, fj]) => {
    $("#aud-main").textContent = m ? `Saved: ${m.name || "audio file"}` : "None. A soft chime plays instead.";
    $("#aud-fajr").textContent = fj ? `Saved: ${fj.name || "audio file"}` : "None. Uses the main athan.";
  });
  $("#native-only").hidden = !NATIVE;
  f.pin.value = S.pin || ""; f.askEnabled.checked = S.askEnabled !== false;
  if (NATIVE) {
    let owner = false;
    try { owner = window.SiqaDevice.isDeviceOwner(); f.kiosk.checked = window.SiqaDevice.isKiosk(); S.kiosk = f.kiosk.checked; } catch {}
    $("#owner-status").textContent = owner
      ? "Full lockdown is on: Siqa Home is this tablet's device owner. It starts on boot and nothing else can be opened."
      : "Basic lock only (app pinning). For full lockdown, set Siqa Home as device owner. See the setup guide.";
    $("#release-owner").hidden = !owner;
    try { $("#version").textContent = window.SiqaDevice.getVersion(); } catch {}
    const st = () => { try { $("#update-status").textContent = window.SiqaDevice.getUpdateStatus(); } catch {} };
    st(); clearInterval(window.__upd); window.__upd = setInterval(st, 1000);
  }
  $("#settings").hidden = false;
}
function toggleCustom() { const f = $("#settings form"); $("#custom-loc").hidden = f.city.value !== "Custom"; }
function saveSettings(e) {
  e.preventDefault();
  const f = e.target, c = CITIES.find(([n]) => n === f.city.value);
  S.city = f.city.value;
  if (c && c[1] !== null) { S.lat = c[1]; S.lng = c[2]; } else { S.lat = parseFloat(f.lat.value) || S.lat; S.lng = parseFloat(f.lng.value) || S.lng; }
  S.method = f.method.value; S.madhab = f.madhab.value; S.masjid = f.masjid.value.trim();
  S.preMinutes = Math.max(0, parseInt(f.preMinutes.value) || 0); S.hijriAdjust = parseInt(f.hijriAdjust.value) || 0; S.gemsUrl = f.gemsUrl.value.trim() || DEFAULTS.gemsUrl;
  for (const k of ["fajr", "dhuhr", "asr", "maghrib", "isha"]) { S.iqamah[k] = parseInt(f["iq_" + k].value) || 0; S.athan[k] = f["ath_" + k].checked; }
  const wantKiosk = f.kiosk.checked;
  if (NATIVE && wantKiosk !== !!S.kiosk) try { wantKiosk ? window.SiqaDevice.lockKiosk() : window.SiqaDevice.unlockKiosk(); } catch {}
  S.kiosk = wantKiosk;
  S.askEnabled = f.askEnabled.checked; $("#ask-btn").hidden = !S.askEnabled;
  S.pin = (f.pin.value || "").replace(/\D/g, "").slice(0, 8);
  save(); $("#settings").hidden = true; renderDay(new Date()); tick();
}

// ---------- over-the-air screen updates ----------
let reloadPending = false;
window.siqaUpdateReady = () => { reloadPending = true; };
setInterval(() => {
  if (reloadPending && screen === "home" && $("#athan").hidden && $("#settings").hidden && $("#pin").hidden && $("#wifi").hidden && $("#ask").hidden) location.reload();
}, 15000);

// ---------- Wi-Fi ----------
const BARS = (n) => `<svg viewBox="0 0 24 24" class="wbars" aria-label="Signal ${n + 1} of 4" role="img">${[0, 1, 2, 3].map((i) =>
  `<rect x="${3 + i * 5}" y="${17 - i * 4}" width="3.4" height="${4 + i * 4}" rx="1" fill="${i <= n ? "#edf1f7" : "#3a4560"}"/>`).join("")}</svg>`;
const LOCK = `<svg viewBox="0 0 24 24" class="wlock" aria-label="Password protected" role="img"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
let netState = { online: navigator.onLine, ssid: "", owner: false, enabled: true };
function readWifi() {
  if (NATIVE) { try { netState = JSON.parse(window.SiqaDevice.wifiStatus()); } catch {} }
  else netState = { online: navigator.onLine, ssid: "", owner: false, enabled: true };
  const pill = $("#net");
  pill.classList.toggle("offline", !netState.online);
  $("#net-text").textContent = netState.online ? "" : "No internet · Set up Wi-Fi";
  pill.setAttribute("aria-label", netState.online ? `Wi-Fi: ${netState.ssid || "connected"}` : "No internet. Set up Wi-Fi");
  return netState;
}
function wifiState() {
  const s = readWifi();
  $("#wifi-state").textContent = s.online ? `Connected to ${s.ssid || "the internet"}` : s.ssid ? `Joined ${s.ssid}, no internet yet` : "Not connected";
}
let wifiNets = [], scanT = null;
function renderNets() {
  const l = $("#wifi-list");
  if (!NATIVE) { l.innerHTML = `<p class="hint">Wi-Fi setup works on the Siqa Home device.</p>`; return; }
  const sorted = [...wifiNets].sort((a, b) => (b.connected - a.connected) || (b.level - a.level));
  l.innerHTML = sorted.length ? sorted.map((n, i) => `<button class="wnet" data-i="${i}">${BARS(n.level)}<span class="wname">${n.ssid.replace(/[<&>"]/g, "")}</span>
    ${n.connected ? `<span class="wcon">Connected</span>` : ""}${n.security !== "open" ? LOCK : ""}</button>`).join("")
    : `<p class="hint">Looking for networks…</p>`;
  l.querySelectorAll(".wnet").forEach((b) => (b.onclick = () => joinSheet(sorted[+b.dataset.i])));
}
function scanWifi() {
  if (!NATIVE) return renderNets();
  try { wifiNets = JSON.parse(window.SiqaDevice.wifiScan()); } catch { wifiNets = []; }
  renderNets();
  clearTimeout(scanT); scanT = setTimeout(() => { try { wifiNets = JSON.parse(window.SiqaDevice.wifiScan()); } catch {} renderNets(); }, 3500);
}
function openWifi() {
  $("#wifi").hidden = false; $("#wifi-join").hidden = true; wifiState(); scanWifi();
  $("#wifi-system").hidden = netState.owner;
  clearInterval(window.__wst); window.__wst = setInterval(() => { if ($("#wifi").hidden) clearInterval(window.__wst); else wifiState(); }, 2000);
}
function joinSheet(net) {
  const other = !net;
  $("#wifi-join").hidden = false;
  $("#join-title").textContent = other ? "Join another network" : `Join ${net.ssid}`;
  $("#join-name-row").hidden = !other; $("#join-sec-row").hidden = !other;
  $("#join-name").value = ""; $("#join-pass").value = ""; $("#join-pass").type = "password"; $("#join-show").checked = false;
  $("#join-sec").value = "wpa";
  const needsPass = () => (other ? $("#join-sec").value !== "open" : net.security !== "open");
  const sync = () => ($("#join-pass-row").hidden = !needsPass());
  $("#join-sec").onchange = sync; sync();
  $("#join-msg").textContent = ""; $("#join-settings").hidden = true;
  setTimeout(() => (other ? $("#join-name") : needsPass() ? $("#join-pass") : $("#join-go")).focus(), 60);
  $("#join-cancel").onclick = () => ($("#wifi-join").hidden = true);
  $("#join-go").onclick = () => {
    const ssid = other ? $("#join-name").value.trim() : net.ssid;
    const sec = other ? $("#join-sec").value : net.security;
    const pass = $("#join-pass").value;
    if (!ssid) return ($("#join-msg").textContent = "Enter the network name.");
    if (sec !== "open" && pass.length < 8) return ($("#join-msg").textContent = "Wi-Fi passwords are at least 8 characters.");
    let r = "error";
    try { r = window.SiqaDevice.wifiConnect(ssid, pass, sec, other); } catch {}
    if (r === "needs_settings" || r === "unsupported") {
      $("#join-msg").textContent = r === "unsupported" ? "This kind of network has to be joined in Android's Wi-Fi settings." : "This tablet needs Android's Wi-Fi settings to join networks.";
      $("#join-settings").hidden = false; return;
    }
    if (r !== "ok") return ($("#join-msg").textContent = "Couldn't join. " + r);
    $("#join-msg").textContent = "Connecting…";
    const t0 = Date.now();
    const poll = setInterval(() => {
      const s = readWifi();
      if (s.ssid === ssid && s.online) {
        clearInterval(poll); $("#join-msg").textContent = "Connected."; setTimeout(() => { $("#wifi-join").hidden = true; scanWifi(); wifiState(); }, 900);
      } else if (Date.now() - t0 > 25000) {
        clearInterval(poll);
        $("#join-msg").textContent = s.ssid === ssid ? `Joined ${ssid}, but it isn't reaching the internet.` : "Couldn't connect. Check the password and try again.";
      }
    }, 1000);
  };
  $("#join-pass").onkeydown = (e) => { if (e.key === "Enter") $("#join-go").click(); };
  $("#join-show").onchange = (e) => ($("#join-pass").type = e.target.checked ? "text" : "password");
}

// ---------- Ask Siqa (tap to talk) ----------
const ASK_URL = "https://eixlmylbqqrfazjlgxcz.supabase.co/functions/v1/ask-siqa";
const ASK_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVpeGxteWxicXFyZmF6amxneGN6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY4OTcwMTQsImV4cCI6MjA5MjQ3MzAxNH0.aEBjvPJLod0bWpxkcBbf3sP1coNbj6kCX6Y7EAtPhsM";
let deviceId = localStorage.getItem("siqa.deviceId");
if (!deviceId) { deviceId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)); localStorage.setItem("siqa.deviceId", deviceId); }
const MIC = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>`;
const PRAYER_WORDS = { fajr: "fajr", fajer: "fajr", dhuhr: "dhuhr", zuhr: "dhuhr", duhr: "dhuhr", zohar: "dhuhr", asr: "asr", maghrib: "maghrib", magrib: "maghrib", isha: "isha", esha: "isha" };
let askState = "idle", askWasPlaying = false;
const speakOut = (t) => { if (NATIVE) try { window.SiqaDevice.speak(t); } catch {} };
function askUi(status, q, a, sources) {
  if (status !== undefined) $("#ask-status").textContent = status;
  if (q !== undefined) $("#ask-q").textContent = q;
  if (a !== undefined) $("#ask-a").textContent = a;
  if (sources !== undefined) {
    $("#ask-src").innerHTML = sources.map((s, i) => `<button class="srcbtn" data-i="${i}"><span class="srcplay">${gemsPlayIcon}</span><span><b>${esc(s.title)}</b><small>${esc(s.speaker || "")}${s.format === "short" ? " · Short reminder" : ""}</small></span></button>`).join("");
    $("#ask-src").querySelectorAll(".srcbtn").forEach((b) => (b.onclick = async () => { closeAsk(); if (!(await gems.playById(sources[+b.dataset.i].id))) openGems(); }));
  }
}
const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const gemsPlayIcon = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>`;
function openAsk() {
  if (!$("#athan").hidden) return;
  askWasPlaying = gems.pause();
  $("#ask").hidden = false; askUi("", "", "", []); $("#ask-text").value = "";
  startListening();
}
function closeAsk() {
  $("#ask").hidden = true; askState = "idle";
  if (NATIVE) try { window.SiqaDevice.stopListening(); window.SiqaDevice.stopSpeaking(); } catch {}
}
function startListening() {
  if (!NATIVE) { askUi("Type your question below.", "", "", []); $("#ask-text").focus(); return; }
  let ok = true; try { ok = window.SiqaDevice.voiceAvailable(); } catch {}
  if (!ok) { askUi("Voice isn't available on this tablet. Type your question below.", "", "", []); return; }
  askState = "listening"; $("#ask-orb").classList.add("live"); askUi("Listening…", "", "", []);
  try { window.SiqaDevice.listen(); } catch {}
}
window.siqaVoice = (ev, data) => {
  const orb = $("#ask-orb");
  if (ev === "level") orb.style.setProperty("--lvl", data);
  else if (ev === "partial") askUi(undefined, data);
  else if (ev === "thinking") { orb.classList.remove("live"); askUi("One moment…"); }
  else if (ev === "final") { orb.classList.remove("live"); handleQuestion(data); }
  else if (ev === "error") {
    orb.classList.remove("live"); askState = "idle";
    const msg = data === "permission" ? "Siqa needs microphone permission to listen." : data === "7" || data === "6" ? "I didn't catch that. Tap the mic and try again." : "Voice isn't working right now. You can type your question below.";
    askUi(msg);
  }
};
async function handleQuestion(text) {
  text = (text || "").trim();
  if (!text) return askUi("I didn't catch that. Tap the mic and try again.");
  askUi("", text, "", []);
  const local = localIntent(text.toLowerCase());
  if (local) { askUi("", text, local); speakOut(local); return; }
  if (!netState.online) { const m = "I need the internet for that question. Prayer times and athan settings still work."; askUi("", text, m); speakOut(m); return; }
  askState = "thinking"; askUi("Thinking…");
  try {
    const r = await fetch(ASK_URL, { method: "POST", headers: { "content-type": "application/json", apikey: ASK_KEY, Authorization: `Bearer ${ASK_KEY}` },
      body: JSON.stringify({ question: text, device_id: deviceId }) });
    const out = await r.json();
    if ($("#ask").hidden) return;
    askUi("", text, out.answer || "Sorry, I couldn't answer that.", out.sources || []);
    speakOut(out.answer || "");
  } catch {
    const m = "I couldn't reach Siqa just now. Please try again in a moment."; askUi("", text, m); speakOut(m);
  }
  askState = "idle";
}
function prayerIn(t) { for (const [w, k] of Object.entries(PRAYER_WORDS)) if (new RegExp("\\b" + w + "\\b").test(t)) return k; return null; }
function localIntent(t) {
  const k = prayerIn(t);
  if (/\b(turn off|mute|disable|silence|stop playing|no)\b.*\b(athan|adhan|azan)\b|\b(athan|adhan|azan)\b.*\boff\b/.test(t) && k) {
    S.athan[k] = false; save(); renderDay(new Date()); return `Okay. The athan for ${NAMES[k]} is off.`;
  }
  if (/\b(turn on|unmute|enable|play)\b.*\b(athan|adhan|azan)\b|\b(athan|adhan|azan)\b.*\bon\b/.test(t) && k) {
    S.athan[k] = true; save(); renderDay(new Date()); return `Okay. The athan will play for ${NAMES[k]}.`;
  }
  if (k && /\b(when|what time|time)\b/.test(t)) {
    const now = new Date(), tk = times[k] < now && k === "fajr" ? nextPrayer(now)[1] : times[k];
    const iq = k === "sunrise" ? null : new Date(tk.getTime() + (+S.iqamah[k] || 0) * 60000);
    return `${NAMES[k]} is at ${fmt(tk)}${iq ? `, and iqamah is at ${fmt(iq)}` : ""}.`;
  }
  if (/\bnext (prayer|salah|salat)\b|\bwhen do (we|i) pray\b|\bhow long (until|till)\b/.test(t)) {
    const now = new Date(), [nk, nt] = nextPrayer(now), m = Math.ceil((nt - now) / 60000);
    return `The next prayer is ${NAMES[nk]} at ${fmt(nt)}, in ${m >= 60 ? Math.floor(m / 60) + " hours and " + (m % 60) + " minutes" : m + " minutes"}.`;
  }
  if (/\b(hijri|islamic date|islamic month|what('s| is) the date|today('s)? date)\b/.test(t)) return `Today is ${$("#date").textContent.replace(" · ", ". In the Hijri calendar, it's ")}.`;
  if (/^(stop|pause|be quiet|quiet|cancel|never mind|nevermind)\b/.test(t)) { closeAsk(); return null; }
  if (/\b(open|go to|show)\b.*\bgems\b/.test(t) && !/\babout\b/.test(t)) { closeAsk(); openGems(); return null; }
  if (/^(play|watch|show me|put on)\b/.test(t)) {
    const { video, speaker } = gems.findLocal(t);
    if (video) { setTimeout(() => { closeAsk(); gems.playById(video.id); }, 1600); return `Playing ${video.title}${gems.speakerName(video.speaker_id) ? " from " + gems.speakerName(video.speaker_id) : ""}.`; }
    if (speaker) { setTimeout(() => { closeAsk(); gems.showSpeaker(speaker.id); }, 1400); return `Here are Gems from ${speaker.display_name}.`; }
  }
  return null;
}

// ---------- PIN gate ----------
function askPin(then) {
  if (!S.pin) return then();
  const box = $("#pin"), inp = $("#pin-input");
  box.hidden = false; inp.value = ""; $("#pin-msg").textContent = "Enter the settings PIN";
  setTimeout(() => inp.focus(), 50);
  $("#pin-ok").onclick = () => {
    if (inp.value === S.pin) { box.hidden = true; then(); }
    else { $("#pin-msg").textContent = "Wrong PIN. Try again."; inp.value = ""; }
  };
  $("#pin-cancel").onclick = () => (box.hidden = true);
  inp.onkeydown = (e) => { if (e.key === "Enter") $("#pin-ok").click(); };
}

// ---------- wire up ----------
function fit() {
  const s = Math.min(innerWidth / 1280, innerHeight / 800);
  const st = $("#stage"); st.style.transform = `scale(${s})`;
  st.style.left = `${(innerWidth - 1280 * s) / 2}px`; st.style.top = `${(innerHeight - 800 * s) / 2}px`;
}
const QURAN_URL = "https://www.siqa.us/quran";
function openUrl(url) {
  if (NATIVE) window.SiqaDevice.openGems(url); else window.open(url, "_blank");
}
function openSite() { openUrl(S.gemsUrl); }
let screen = "home";
let confirmRelease = false;
function show(name) {
  screen = name;
  for (const n of ["home", "gems", "speaker", "player"]) $("#screen-" + n).hidden = n !== name;
  $("header").hidden = name === "player";
  $("#nav-home").classList.toggle("on", name === "home");
  $("#nav-gems").classList.toggle("on", name !== "home");
  lastTouch = Date.now();
}
function openGems() { if (screen === "player") gems.back(); show("gems"); gems.renderBrowse(); }
function nextPrayerLabel() {
  const now = new Date(), [k, t] = nextPrayer(now), m = Math.ceil((t - now) / 60000);
  return `${NAMES[k]} in ${m >= 60 ? Math.floor(m / 60) + " hr " + (m % 60) + " min" : m + " min"}`;
}
let lastTouch = Date.now();
window.siqaBack = () => {
  if (!$("#settings").hidden) { $("#settings").hidden = true; return; }
  if (screen === "player") gems.back();
  else if (screen === "speaker") show("gems");
  else if (screen === "gems") show("home");
};
window.addEventListener("resize", fit);
document.addEventListener("DOMContentLoaded", () => {
  fit();
  $("#nav-gems").onclick = openGems; $("#watch").onclick = openGems;
  $("#nav-quran").onclick = () => { if (screen === "player") gems.back(); openUrl(QURAN_URL); };
  $("#nav-home").onclick = () => { if (screen === "player") gems.back(); show("home"); };
  $("#athan-stop").onclick = endAthan;
  $("#athan-resume").onclick = () => { endAthan(); gems.resume(); };
  document.addEventListener("pointerdown", () => (lastTouch = Date.now()), true);
  setInterval(() => { if (screen !== "home" && !gems.isPlaying() && Date.now() - lastTouch > 20 * 60000) { if (screen === "player") gems.back(); show("home"); } }, 30000);
  gems.init({ show, current: () => screen, nextPrayerLabel, openSite });
  // hold the logo for 2 s to open settings (keeps kids out)
  let hold;
  const logo = $("#logo");
  const start = (e) => { e.preventDefault(); logo.classList.add("holding"); hold = setTimeout(() => { logo.classList.remove("holding"); askPin(openSettings); }, 2000); };
  const cancel = () => { clearTimeout(hold); logo.classList.remove("holding"); };
  logo.addEventListener("pointerdown", start); ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => logo.addEventListener(ev, cancel));
  const f = $("#settings form");
  f.addEventListener("submit", saveSettings);
  f.city.addEventListener("change", toggleCustom);
  $("#settings-cancel").onclick = () => ($("#settings").hidden = true);
  $("#test-athan").onclick = () => { $("#settings").hidden = true; const [k] = nextPrayer(new Date()); startAthan(k); };
  $("#pick-main").onchange = async (e) => { const fl = e.target.files[0]; if (fl) { await putAudio("main", fl); openSettings(); } };
  $("#pick-fajr").onchange = async (e) => { const fl = e.target.files[0]; if (fl) { await putAudio("fajr", fl); openSettings(); } };
  $("#ask-btn").onclick = openAsk;
  $("#ask-close").onclick = () => { closeAsk(); if (askWasPlaying) gems.resume(); };
  $("#ask-orb").onclick = () => (askState === "listening" ? (window.SiqaDevice?.stopListening?.(), $("#ask-orb").classList.remove("live"), askUi("Tap the mic to ask.")) : startListening());
  $("#ask-send").onclick = () => { const v = $("#ask-text").value; $("#ask-text").value = ""; if (NATIVE) try { window.SiqaDevice.stopListening(); } catch {} $("#ask-orb").classList.remove("live"); handleQuestion(v); };
  $("#ask-text").onkeydown = (e) => { if (e.key === "Enter") $("#ask-send").click(); };
  $("#ask-btn").hidden = S.askEnabled === false;
  $("#net").onclick = () => (netState.online ? askPin(openWifi) : openWifi());
  $("#settings-wifi").onclick = openWifi;
  $("#wifi-close").onclick = () => { $("#wifi").hidden = true; readWifi(); };
  $("#wifi-rescan").onclick = scanWifi;
  $("#wifi-other").onclick = () => joinSheet(null);
  $("#wifi-system").onclick = $("#join-settings").onclick = () => { try { window.SiqaDevice.openWifiSettings(); } catch {} };
  readWifi(); setInterval(readWifi, 10000);
  window.addEventListener("online", readWifi); window.addEventListener("offline", readWifi);
  $("#check-updates").onclick = () => { try { window.SiqaDevice.checkUpdates(); } catch {} };
  $("#sys-settings").onclick = () => { try { window.SiqaDevice.openSystemSettings(); } catch {} };
  $("#release-owner").onclick = () => {
    if (!confirmRelease) { confirmRelease = true; $("#release-owner").textContent = "Tap again to release the lock"; return; }
    try { window.SiqaDevice.releaseDeviceOwner(); } catch {}
    S.kiosk = false; save(); $("#settings").hidden = true;
  };
  renderDay(new Date()); tick(); setInterval(tick, 1000);
  if (firstRun) openSettings();
});

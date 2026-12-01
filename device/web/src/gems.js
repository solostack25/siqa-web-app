// Lean-back Gems for the Siqa Home device: browse, speaker pages and a big-control player.
// Reads published Gems straight from Siqa's Supabase (public, read-only key; same rules as siqa.us).
const SB_URL = "https://eixlmylbqqrfazjlgxcz.supabase.co";
const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVpeGxteWxicXFyZmF6amxneGN6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY4OTcwMTQsImV4cCI6MjA5MjQ3MzAxNH0.aEBjvPJLod0bWpxkcBbf3sP1coNbj6kCX6Y7EAtPhsM";
const VCOLS = "id,speaker_id,title,video_url,thumbnail_url,duration_secs,platform,platform_video_id,format,published_at,view_count";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const PLAY = `<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>`;

let data = { speakers: [], long: [], shorts: [] };
let speakersById = {};
let progress = {};
try { progress = JSON.parse(localStorage.getItem("siqa.progress") || "{}"); } catch {}
let hooks = { show: () => {}, nextPrayerLabel: () => "" };

async function sb(path) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } });
  if (!r.ok) throw new Error(`Supabase ${r.status}`);
  return r.json();
}

async function load() {
  try {
    const [speakers, long, shorts] = await Promise.all([
      sb("speakers?select=id,display_name,avatar_url,is_verified,youtube_channel_id&approval_status=eq.approved&order=display_name"),
      sb(`videos?select=${VCOLS}&is_published=eq.true&format=eq.long&order=published_at.desc.nullslast&limit=80`),
      sb(`videos?select=${VCOLS}&is_published=eq.true&format=eq.short&order=published_at.desc.nullslast&limit=40`),
    ]);
    data = { speakers, long, shorts };
    localStorage.setItem("siqa.gemsCache", JSON.stringify(data));
  } catch (e) {
    try { data = JSON.parse(localStorage.getItem("siqa.gemsCache")) || data; } catch {}
  }
  speakersById = Object.fromEntries(data.speakers.map((s) => [s.id, s]));
}

const dur = (s) => {
  if (!s) return "";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
};
const ytId = (v) => v.platform_video_id || (v.video_url || "").match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/)?.[1];
const thumb = (v) => v.thumbnail_url || (ytId(v) ? `https://i.ytimg.com/vi/${ytId(v)}/hqdefault.jpg` : "");
const spName = (v) => speakersById[v.speaker_id]?.display_name || "";
const initials = (n) => (n || "?").replace(/^(Sh\.|Shaykh|Sheikh|Mufti|Imam|Dr\.)\s+/i, "").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const allVideos = () => [...data.long, ...data.shorts];
const byId = (id) => allVideos().find((v) => v.id === id) || extra[id];
const extra = {};

function card(v, opts = {}) {
  const p = progress[v.id];
  const pct = p && p.d ? Math.min(100, (p.t / p.d) * 100) : 0;
  return `<button class="gcard${opts.short ? " short" : ""}" data-play="${v.id}">
    <div class="gthumb"><img loading="lazy" src="${esc(thumb(v))}" alt="">
      <span class="gplay">${PLAY}</span>${v.duration_secs ? `<span class="gdur">${dur(v.duration_secs)}</span>` : ""}
      ${pct > 2 ? `<span class="gbar"><i style="width:${pct}%"></i></span>` : ""}</div>
    <span class="gtitle">${esc(v.title)}</span>${opts.noSpeaker ? "" : `<span class="gsp">${esc(spName(v))}</span>`}</button>`;
}

function continueItem() {
  const items = Object.entries(progress).filter(([id, p]) => p.t > 30 && (!p.d || p.t < p.d - 45) && byId(id)).sort((a, b) => b[1].at - a[1].at);
  return items.length ? byId(items[0][0]) : null;
}

// ---------- screens ----------
export function renderBrowse() {
  const cont = continueItem();
  const hero = cont || data.long[0];
  const el = $("#screen-gems");
  if (!hero) {
    el.innerHTML = `<div class="gempty"><h2 class="tight">Gems need the internet the first time</h2><p>Connect the tablet to Wi-Fi, then come back here.</p><button class="btn primary" id="g-retry">Try again</button></div>`;
    $("#g-retry").onclick = async () => { await load(); renderBrowse(); };
    return;
  }
  const p = progress[hero.id];
  const left = cont && p.d ? `${dur(Math.max(0, p.d - p.t))} left` : dur(hero.duration_secs);
  el.innerHTML = `
    <h1 class="gh tight">${cont ? "Continue watching" : "Featured"}</h1>
    <div class="ghero">
      <button class="ghthumb" data-play="${hero.id}"><img src="${esc(thumb(hero))}" alt=""><span class="gplay big">${PLAY}</span>
        ${cont && p.d ? `<span class="gbar"><i style="width:${(p.t / p.d) * 100}%"></i></span>` : ""}</button>
      <div class="ghinfo">
        <button class="gspeak" data-speaker="${hero.speaker_id}">${avatar(speakersById[hero.speaker_id], 36)}<span>${esc(spName(hero))}</span></button>
        <h2 class="tight">${esc(hero.title)}</h2>
        <p class="gmeta">${left}</p>
        <div class="gbtns"><button class="btn primary" data-play="${hero.id}">${PLAY.replace('fill="#fff"', 'fill="currentColor"')}${cont ? "Resume" : "Play"}</button>
          ${cont ? `<button class="btn" data-play="${hero.id}" data-restart="1">Start over</button>` : ""}</div>
        <p class="gnote"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>Pauses for the athan and picks up after</p>
      </div>
    </div>
    <h2 class="gh tight">Speakers</h2>
    <div class="grow speakers">${data.speakers.filter((s) => data.long.concat(data.shorts).some((v) => v.speaker_id === s.id)).map((s) =>
      `<button class="gspk" data-speaker="${s.id}">${avatar(s, 96)}<span>${esc(s.display_name)}</span></button>`).join("")}</div>
    <h2 class="gh tight">Latest lectures</h2>
    <div class="grow">${data.long.filter((v) => v.id !== hero.id).slice(0, 24).map((v) => card(v)).join("")}</div>
    <h2 class="gh tight">Short reminders</h2>
    <div class="grow">${data.shorts.slice(0, 24).map((v) => card(v, { short: true })).join("")}</div>
    <div class="gfoot"><button class="btn" id="g-site">Open the full Siqa site</button></div>`;
  el.scrollTop = 0;
  wire(el);
  const site = $("#g-site");
  if (site) site.onclick = () => hooks.openSite();
}

function avatar(s, size) {
  if (!s) return "";
  return s.avatar_url
    ? `<img class="gav" style="width:${size}px;height:${size}px" src="${esc(s.avatar_url)}" alt="">`
    : `<span class="gav" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.36)}px">${esc(initials(s.display_name))}</span>`;
}

let spState = { id: null, tab: "latest", list: [] };
export async function openSpeaker(id) {
  spState = { id, tab: "latest", list: [] };
  hooks.show("speaker");
  const s = speakersById[id];
  const el = $("#screen-speaker");
  el.innerHTML = `<div class="sphead">
      <button class="iconbtn" id="sp-back" aria-label="Back to Gems"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></button>
      ${avatar(s, 112)}
      <div class="spinfo"><h1 class="tight">${esc(s?.display_name)}</h1>
        <p class="gmeta">${s?.is_verified ? "Verified speaker · " : ""}${s?.youtube_channel_id ? "From their official YouTube channel" : ""}</p></div>
      <button class="btn primary" id="sp-play">${PLAY.replace('fill="#fff"', 'fill="currentColor"')}Play latest</button>
    </div>
    <div class="seg" role="radiogroup" aria-label="Sort Gems">
      <button role="radio" data-tab="latest">Latest</button><button role="radio" data-tab="popular">Most watched</button><button role="radio" data-tab="shorts">Shorts</button>
    </div>
    <div class="ggrid" id="sp-grid"><p class="gmeta">Loading…</p></div>`;
  $("#sp-back").onclick = () => hooks.show("gems");
  el.querySelectorAll(".seg button").forEach((b) => (b.onclick = () => spTab(b.dataset.tab)));
  await spTab("latest");
  if (!spState.list.length && spState.id === id) await spTab("shorts");
  $("#sp-play").onclick = () => spState.list[0] && play(spState.list[0].id, spState.list);
}

async function spTab(tab) {
  spState.tab = tab;
  document.querySelectorAll("#screen-speaker .seg button").forEach((b) => b.setAttribute("aria-checked", b.dataset.tab === tab));
  const id = spState.id;
  const q = tab === "shorts" ? "format=eq.short&order=published_at.desc.nullslast"
    : tab === "popular" ? "format=eq.long&order=view_count.desc.nullslast" : "format=eq.long&order=published_at.desc.nullslast";
  let list;
  try { list = await sb(`videos?select=${VCOLS}&is_published=eq.true&speaker_id=eq.${id}&${q}&limit=48`); }
  catch { list = allVideos().filter((v) => v.speaker_id === id && (tab === "shorts" ? v.format === "short" : v.format !== "short")); }
  list.forEach((v) => (extra[v.id] = v));
  if (spState.id !== id || spState.tab !== tab) return;
  spState.list = list;
  const g = $("#sp-grid");
  g.innerHTML = list.length ? list.map((v) => card(v, { noSpeaker: true, short: tab === "shorts" })).join("") : `<p class="gmeta">Nothing here yet.</p>`;
  g.scrollTop = 0;
  wire(g, list);
}

function wire(root, list) {
  root.querySelectorAll("[data-play]").forEach((b) => (b.onclick = () => play(b.dataset.play, list, !!b.dataset.restart)));
  root.querySelectorAll("[data-speaker]").forEach((b) => (b.onclick = () => openSpeaker(b.dataset.speaker)));
}

// ---------- helpers for Ask Siqa ----------
export async function playById(id) {
  if (!byId(id)) {
    try { const r = await sb(`videos?select=${VCOLS}&id=eq.${encodeURIComponent(id)}&is_published=eq.true`); r.forEach((v) => (extra[v.id] = v)); } catch {}
  }
  if (byId(id)) { play(id); return true; }
  return false;
}
export function findLocal(query) {
  const q = query.toLowerCase();
  const sp = data.speakers.find((s) => s.display_name.toLowerCase().replace(/^(sh\.|shaykh|sheikh|mufti|imam|dr\.)\s+/, "").split(/\s+/).some((w) => w.length > 2 && q.includes(w)));
  const words = q.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 3 && !["play", "show", "watch", "open", "about", "lecture", "video", "reminder", "something", "from", "gems"].includes(w));
  let pool = allVideos();
  if (sp) pool = pool.filter((v) => v.speaker_id === sp.id);
  const scored = pool.map((v) => ({ v, s: words.reduce((n, w) => n + (v.title.toLowerCase().includes(w) ? 1 : 0), 0) + (v.format === "long" ? 0.2 : 0) }))
    .filter((x) => x.s >= (words.length && !sp ? 1 : 0)).sort((a, b) => b.s - a.s);
  return { video: scored[0]?.v || null, speaker: sp || null };
}
export const speakerName = (id) => speakersById[id]?.display_name || "";
export { openSpeaker as showSpeaker };

// ---------- player ----------
let yt = null, vid = null, current = null, queue = [], pollT = null, ytApi = null, playing = false, lastScreen = "gems";
function loadYT() {
  if (ytApi) return ytApi;
  ytApi = new Promise((res) => {
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(s);
  });
  return ytApi;
}

export async function play(id, list, restart) {
  const v = byId(id); if (!v) return;
  current = v;
  queue = (list && list.length ? list : (v.format === "short" ? data.shorts : data.long));
  const from = hooks.current();
  if (from !== "player") lastScreen = from;
  hooks.show("player");
  const p = progress[v.id];
  const start = restart || !p || (p.d && p.t > p.d - 45) ? 0 : Math.floor(p.t);
  $("#pl-title").textContent = v.title;
  $("#pl-speaker").textContent = spName(v);
  $("#pl-speaker").onclick = () => { stopPlayer(); openSpeaker(v.speaker_id); };
  const nxt = nextOf(v);
  $("#pl-next").hidden = !nxt;
  if (nxt) { $("#pl-next-title").textContent = nxt.title; $("#pl-next").onclick = () => play(nxt.id, queue); }
  $("#pl-error").hidden = true;
  destroy();
  const box = $("#pl-video");
  if (v.platform === "youtube" || ytId(v)) {
    box.innerHTML = `<div id="pl-yt"></div>`;
    const YT = await loadYT();
    if (current !== v) return;
    yt = new YT.Player("pl-yt", {
      videoId: ytId(v), width: "100%", height: "100%",
      playerVars: { autoplay: 1, start, rel: 0, modestbranding: 1, playsinline: 1, controls: 0, fs: 0, iv_load_policy: 3, disablekb: 1, origin: location.origin },
      events: {
        onReady: (e) => { e.target.playVideo(); },
        onStateChange: (e) => { playing = e.data === 1; syncBtn(); wake(); if (e.data === 0) ended(); },
        onError: () => { $("#pl-error").hidden = false; },
      },
    });
  } else {
    box.innerHTML = `<video id="pl-html" playsinline autoplay src="${esc(v.video_url)}"></video>`;
    vid = $("#pl-html");
    vid.onloadedmetadata = () => { if (start) vid.currentTime = start; };
    vid.onplay = () => { playing = true; syncBtn(); wake(); }; vid.onpause = () => { playing = false; syncBtn(); wake(); };
    vid.onended = ended; vid.onerror = () => ($("#pl-error").hidden = false);
  }
  clearInterval(pollT); pollT = setInterval(poll, 1000);
}

function nextOf(v) { const i = queue.findIndex((x) => x.id === v.id); return i >= 0 ? queue[i + 1] : queue[0] !== v ? queue[0] : null; }
function t() { try { return yt ? yt.getCurrentTime() : vid ? vid.currentTime : 0; } catch { return 0; } }
function d() { try { return yt ? yt.getDuration() : vid ? vid.duration : 0; } catch { return 0; } }
let tick = 0;
function poll() {
  const ct = t(), dd = d() || current?.duration_secs || 0;
  $("#pl-cur").textContent = dur(ct) || "0:00"; $("#pl-dur").textContent = dur(dd);
  $("#pl-fill").style.width = dd ? `${(ct / dd) * 100}%` : "0";
  $("#pl-prayer").textContent = hooks.nextPrayerLabel();
  if (playing && current && ++tick % 5 === 0) saveProgress(ct, dd);
}
function saveProgress(ct, dd) {
  if (!current || ct < 5) return;
  progress[current.id] = { t: ct, d: dd, at: Date.now() };
  const keys = Object.keys(progress);
  if (keys.length > 200) keys.sort((a, b) => progress[a].at - progress[b].at).slice(0, 50).forEach((k) => delete progress[k]);
  localStorage.setItem("siqa.progress", JSON.stringify(progress));
}
function ended() { saveProgress(d(), d()); const n = current && nextOf(current); if (n) play(n.id, queue); else back(); }
function syncBtn() {
  $("#pl-toggle").innerHTML = playing
    ? `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>`;
  $("#pl-toggle").setAttribute("aria-label", playing ? "Pause" : "Play");
}
function destroy() {
  clearInterval(pollT);
  try { yt && yt.destroy(); } catch {}
  if (vid) { vid.pause(); vid.removeAttribute("src"); vid.load(); }
  yt = null; vid = null; playing = false; $("#pl-video").innerHTML = "";
}
function stopPlayer() { if (current) saveProgress(t(), d()); destroy(); }
export function back() { stopPlayer(); hooks.show(lastScreen === "player" ? "gems" : lastScreen); if (lastScreen === "gems") renderBrowse(); }

export function pause() { const was = playing; try { yt ? yt.pauseVideo() : vid && vid.pause(); } catch {} if (current) saveProgress(t(), d()); return was; }
export function resume() { try { yt ? yt.playVideo() : vid && vid.play(); } catch {} }
export const isPlaying = () => playing;
export const pauseLabel = () => dur(t());

let calmT = null;
function wake() {
  const el = $("#screen-player"); el.classList.remove("calm");
  clearTimeout(calmT); calmT = setTimeout(() => { if (playing) el.classList.add("calm"); }, 4000);
}
export async function init(h) {
  hooks = { ...hooks, ...h };
  $("#pl-tap").onclick = () => { const el = $("#screen-player"); if (el.classList.contains("calm")) wake(); else if (playing) { el.classList.add("calm"); } else wake(); };
  $("#screen-player").addEventListener("pointerdown", (e) => { if (e.target.id !== "pl-tap") wake(); }, true);
  $("#pl-back").onclick = back;
  $("#pl-toggle").onclick = () => (playing ? pause() : resume());
  $("#pl-rw").onclick = () => seek(t() - 15);
  $("#pl-ff").onclick = () => seek(t() + 15);
  $("#pl-track").onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * d()); };
  const speeds = [1, 1.25, 1.5, 0.75]; let si = 0;
  $("#pl-speed").onclick = () => { si = (si + 1) % speeds.length; try { yt ? yt.setPlaybackRate(speeds[si]) : vid && (vid.playbackRate = speeds[si]); } catch {} $("#pl-speed").textContent = `Speed ${speeds[si]}×`; };
  $("#pl-err-site").onclick = () => { stopPlayer(); hooks.openSite(); };
  await load();
  renderBrowse();
}
function seek(s) { s = Math.max(0, Math.min(d() || s, s)); try { yt ? yt.seekTo(s, true) : vid && (vid.currentTime = s); } catch {} poll(); }

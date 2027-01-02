/* Trip — PWA traveling: countdown, cuaca per kota, centang lokasi, rekap + peta.
   Semua data tersimpan di iPhone (localStorage). Cuaca dari Open-Meteo (gratis, tanpa API key). */
'use strict';

// ---------- Data ----------
const KEY = 'trip-app-v1';
const uid = () => Math.random().toString(36).slice(2, 10);
const SEED = () => ({ trips: [], extra: [], quote: 0, seenMilestones: {} });
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || SEED(); } catch { S = SEED(); }
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
save();

// ---------- Tampilan ----------
// Semua huruf bawaan iPhone, jadi tetap ada saat offline.
const FONTS = [
  ['bulat', 'Bulat', 'ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'],
  ['standar', 'Standar iPhone', '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'],
  ['avenir', 'Avenir', '"Avenir Next", Avenir, "Segoe UI", sans-serif'],
  ['helvetica', 'Helvetica', '"Helvetica Neue", Helvetica, Arial, sans-serif'],
  ['serif', 'New York', 'ui-serif, "New York", Georgia, serif'],
  ['georgia', 'Georgia', 'Georgia, "Times New Roman", serif'],
  ['ketik', 'Mesin ketik', '"American Typewriter", "Courier New", monospace'],
  ['santai', 'Santai', '"Chalkboard SE", "Comic Sans MS", cursive'],
];
const VERSION = 28; // samakan dengan sw.js
const DEFAULT_UI = { head: 100, body: 100, font: 'bulat', paper: '#f6efdd', ink: '#9a4a2f', style: 'jurnal', title: 'tangan' };
const uiOf = () => ({ ...DEFAULT_UI, ...(S.ui || {}) });
const PAPERS = [['#f6efdd', 'Krem'], ['#111010', 'Hitam'], ['#ffffff', 'Putih'], ['#e8eef2', 'Biru muda'], ['#f8e9ea', 'Merah muda']];
const INKS = [['#9a4a2f', 'Cokelat bata'], ['#1f4e79', 'Biru'], ['#5b3f8c', 'Ungu'], ['#b0305c', 'Merah muda'], ['#0e4d57', 'Hijau laut'], ['#3f6b3a', 'Hijau daun'], ['#3a3a3a', 'Arang']];
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * k).toString(16).padStart(2, '0')).join('');
function applyUi() {
  const u = uiOf(), root = document.documentElement, r = root.style, hex = /^#[0-9a-f]{6}$/i;
  const bg = hex.test(u.paper) ? u.paper : DEFAULT_UI.paper, ink = hex.test(u.ink) ? u.ink : DEFAULT_UI.ink;
  const [x, y, z] = rgb(bg), dark = (0.2126 * x + 0.7152 * y + 0.0722 * z) / 255 < 0.5;
  const font = (FONTS.find(f => f[0] === u.font) || FONTS[0])[2], hand = u.title !== 'biasa';
  r.setProperty('--fh', u.head / 100); r.setProperty('--fb', u.body / 100); r.setProperty('--font', font);
  r.setProperty('--hand', hand ? 'Tangan, "Bradley Hand", cursive' : font); r.setProperty('--hs', hand ? 1 : 0.76);
  root.classList.toggle('polos', u.style === 'polos');
  const vars = dark
    ? { bg, card: mix(bg, '#ffffff', 0.06), field: mix(bg, '#ffffff', 0.11), line: mix(bg, '#ffffff', 0.2), rule: mix(bg, '#ffffff', 0.1), margin: '#6e3b36', ink: '#f1eadb', muted: '#aaa393', brand: ink, check: mix(ink, '#ffffff', 0.5) }
    : { bg, card: mix(bg, '#ffffff', 0.65), field: '#fffdf8', line: mix(bg, '#000000', 0.15), rule: mix(bg, '#000000', 0.09), margin: '#e29a92', ink: '#2b2a27', muted: '#6f685a', brand: ink, check: ink };
  Object.entries(vars).forEach(([k, v]) => r.setProperty('--' + k, v));
  r.colorScheme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg);
}
applyUi();

// ---------- Dates ----------
const DAY = 86400000;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today0 = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / DAY);
const fmt = (s, o = { day: 'numeric', month: 'short' }) => parse(s).toLocaleDateString('id-ID', o);
const range = (a, b) => fmt(a) + ' – ' + fmt(b, { day: 'numeric', month: 'short', year: 'numeric' });
const startMs = t => { const d = parse(t.start); if (t.time) { const [h, m] = t.time.split(':').map(Number); d.setHours(h, m); } return d.getTime(); };
const phaseOf = t => { const td = iso(today0()); return td < t.start ? 'before' : td > t.end ? 'after' : 'during'; };
const upcoming = () => S.trips.filter(t => phaseOf(t) !== 'after').sort((a, b) => a.start.localeCompare(b.start));
const finished = () => S.trips.filter(t => phaseOf(t) === 'after').sort((a, b) => b.start.localeCompare(a.start));

// ---------- Weather ----------
const WX_KEY = 'trip-wx-v1';
let WX; try { WX = JSON.parse(localStorage.getItem(WX_KEY)) || {}; } catch { WX = {}; }
const saveWx = () => { try { localStorage.setItem(WX_KEY, JSON.stringify(WX)); } catch { WX = {}; } };
const kindOf = c => c == null ? 'cloud' : c <= 1 ? 'clear' : c === 2 ? 'partly' : c === 3 ? 'cloud' : c <= 48 ? 'fog' : c <= 57 ? 'drizzle' : c <= 67 || (c >= 80 && c <= 82) ? 'rain' : c <= 77 || c === 85 || c === 86 ? 'snow' : 'storm';
const WORD = { clear: 'Cerah', partly: 'Cerah berawan', cloud: 'Berawan', fog: 'Berkabut', drizzle: 'Gerimis', rain: 'Hujan', snow: 'Salju', storm: 'Badai petir' };
const k2 = (lat, lon) => lat.toFixed(2) + ',' + lon.toFixed(2);

async function forecast(lat, lon) {
  const key = 'f' + k2(lat, lon), c = WX[key];
  if (c && Date.now() - c.at < 3600e3) return c.data;
  const u = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
    '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16';
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    WX[key] = { at: Date.now(), data: j }; saveWx(); return j;
  } catch (e) { return c ? c.data : null; }
}
// "Cuaca biasanya": rata-rata 5 tahun terakhir untuk rentang tanggal yang sama.
async function climate(lat, lon, from, to) {
  const key = 'c' + k2(lat, lon) + from.slice(5) + to.slice(5), c = WX[key];
  if (c) return c.data;
  const y0 = new Date().getFullYear(), his = [], los = [], wet = [];
  const span = Math.min(daysBetween(from, to), 14);
  await Promise.all([1, 2, 3, 4, 5].map(async back => {
    const a = parse(from); a.setFullYear(a.getFullYear() - back - (a.getFullYear() > y0 ? 1 : 0));
    const b = new Date(a.getTime() + span * DAY);
    const u = 'https://archive-api.open-meteo.com/v1/archive?latitude=' + lat + '&longitude=' + lon + '&start_date=' + iso(a) + '&end_date=' + iso(b) +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto';
    try {
      const j = await (await fetch(u, { signal: AbortSignal.timeout(10000) })).json();
      (j.daily?.temperature_2m_max || []).forEach((v, i) => { if (v != null) { his.push(v); los.push(j.daily.temperature_2m_min[i]); wet.push(j.daily.precipitation_sum[i] > 1 ? 1 : 0); } });
    } catch (e) { /* lewati tahun ini */ }
  }));
  if (!his.length) return null;
  const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
  const data = { hi: avg(his), lo: avg(los), rain: Math.round(avg(wet) * 100) };
  WX[key] = { at: Date.now(), data }; saveWx(); return data;
}
// Cuaca untuk satu tanggal: ramalan (<=16 hari) atau null.
function dayWx(f, date) {
  if (!f || !f.daily) return null;
  const i = f.daily.time.indexOf(date); if (i < 0) return null;
  return { kind: kindOf(f.daily.weather_code[i]), hi: f.daily.temperature_2m_max[i], lo: f.daily.temperature_2m_min[i], pop: f.daily.precipitation_probability_max?.[i], rough: i > 10 };
}

// ---------- Icons ----------
const ICON = {
  clear: '<g stroke="#F59F00" stroke-width="2" stroke-linecap="round"><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></g><circle cx="12" cy="12" r="5" fill="#FFC53D"/>',
  partly: '<circle cx="9" cy="8" r="4.5" fill="#FFC53D"/><path d="M8 20a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 18 11.5a4.25 4.25 0 0 1-.5 8.5H8z" fill="#F1F3F5" stroke="#8A96A3" stroke-width="1.2"/>',
  cloud: '<path d="M7 19a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4.75 4.75 0 0 1-.5 9.5H7z" fill="#E9EDF2" stroke="#8A96A3" stroke-width="1.2"/>',
  fog: '<path d="M7 13a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 4.5a4.25 4.25 0 0 1-.5 8.5H7z" fill="#E9EDF2" stroke="#8A96A3" stroke-width="1.2"/><path d="M4 17h14M6 20.5h14" stroke="#8A96A3" stroke-width="2" stroke-linecap="round"/>',
  drizzle: '<path d="M7 15a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 6.5a4.25 4.25 0 0 1-.5 8.5H7z" fill="#D0EBFF" stroke="#4D7FB0" stroke-width="1.2"/><path d="M8 18l-.5 1.5M12 19l-.5 1.5M16 18l-.5 1.5" stroke="#339AF0" stroke-width="2" stroke-linecap="round"/>',
  rain: '<path d="M7 15a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 6.5a4.25 4.25 0 0 1-.5 8.5H7z" fill="#CFE3F7" stroke="#4D7FB0" stroke-width="1.2"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3" stroke="#339AF0" stroke-width="2" stroke-linecap="round"/>',
  snow: '<path d="M7 15a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 6.5a4.25 4.25 0 0 1-.5 8.5H7z" fill="#F1F3F5" stroke="#8A96A3" stroke-width="1.2"/><g fill="#74C0FC"><circle cx="8" cy="19" r="1.3"/><circle cx="12" cy="21" r="1.3"/><circle cx="16" cy="19" r="1.3"/></g>',
  storm: '<path d="M7 15a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 6.5a4.25 4.25 0 0 1-.5 8.5H7z" fill="#9AA5B1" stroke="currentColor" stroke-width="1.2"/><path d="M13 14l-4 5h3l-1 4 4-5.5h-3l1-3.5z" fill="#FAB005"/>',
};
const wxIcon = (k, cls = 'wx') => '<svg class="' + cls + '" viewBox="0 0 24 24" role="img" aria-label="' + (WORD[k] || '') + '">' + (ICON[k] || ICON.cloud) + '</svg>';
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const SPARK = '<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" style="flex:none"><path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7z" fill="#F59F00"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" fill="#FAB005"/></svg>';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const deg = v => v == null ? '–' : Math.round(v) + '°';

// ---------- Kalimat penyemangat ----------
// {kota} diisi kota yang sedang atau akan dikunjungi.
const FUN = [
  'Koper boleh penuh, hati harus lebih penuh.',
  'Foto blur pun jadi kenangan. Jepret saja dulu!',
  'Yang paling lama di kamar mandi, kebagian dorong koper!',
  'Misi keluarga: cari satu makanan yang belum pernah dicoba.',
  'Nyasar sedikit tidak apa-apa, asal nyasarnya bareng.',
  'Jangan lupa foto lengkap, termasuk yang biasanya memotret.',
  'Satu keluarga, satu petualangan, seribu camilan.',
  'Kaki pegal itu tanda liburannya berhasil.',
  'Cuti sudah disetujui. Rasa bersalah tidak perlu dibawa.',
  'Tantangan: satu jam tanpa HP, semua saling cerita.',
  'Nanti yang diingat bukan jadwalnya, tapi tawanya.',
  'Cari oleh-oleh paling unik di {kota}. Yang paling aneh menang!',
  'Siapa paling jago menyebut {kota} dengan logat setempat?',
  'Tebak-tebakan: apa makanan paling terkenal di {kota}?',
  'Belajar bilang terima kasih dalam bahasa setempat, yuk.',
  'Dingin? Obatnya pelukan, lalu minuman hangat.',
  'Hujan bukan masalah. Itu alasan untuk mampir jajan.',
  'Semua boleh pilih satu tempat. Adil, dan semua senang.',
  'Camilan di tas adalah kunci perdamaian keluarga.',
  'Bangun lebih pagi, dapat pemandangan tanpa antre.',
  'Koper berangkat rapi, pulang pasrah. Itu wajar.',
  'Kalau ada yang ngambek, segera tawarkan jajan.',
  'Pulang bawa cerita, bukan cuma magnet kulkas.',
  'Lomba tiap malam: foto paling lucu hari itu jadi juara.',
  'Rencana boleh berubah, senyumnya jangan.',
  'Hitung anggota keluarga dulu, baru hitung koper.',
  'Kerjaan bisa menunggu. Momen ini tidak.',
  'Bergaya konyol di depan kamera hukumnya wajib.',
  'Rebutan kursi dekat jendela? Suit dulu!',
  'Suatu hari kita akan bilang: ingat tidak, waktu di {kota}?',
];
function quotes() {
  const out = [];
  upcoming().forEach(t => {
    const n = daysBetween(iso(today0()), t.start), first = t.legs[0]?.city || t.name, ph = phaseOf(t);
    if (ph === 'during') {
      const d = daysBetween(t.start, iso(today0())) + 1, leg = legToday(t);
      out.push('Hari ' + d + ' di ' + (leg?.city || t.name) + '. Nikmati setiap momennya!');
      out.push('Sudah centang tempat hari ini? Satu ketukan, kenangan tersimpan.');
    } else if (n === 0) out.push('Hari ini berangkat ke ' + first + '! Selamat liburan!');
    else if (n === 1) out.push('Besok berangkat! Cek paspor, tiket, dan charger.');
    else if (n <= 7) { out.push(n + ' hari lagi ke ' + first + '! Waktunya cicil packing.'); out.push('Cuti sudah di tangan, tinggal hitung hari. Semangat!'); }
    else if (n <= 30) { out.push(t.name + ' ' + n + ' hari lagi. Mulai susun itinerary, yuk.'); out.push('Bayangkan jalan-jalan di ' + first + ' sebentar lagi.'); }
    else out.push(t.name + ' masih ' + n + ' hari. Mulai nabung buat jajan, yuk.');
  });
  const t0 = upcoming()[0], kota = t0 && ((legToday(t0) || t0.legs[0])?.city || t0.name);
  if (kota) out.push(...FUN.map(q => q.replace('{kota}', kota)));
  if (!out.length) out.push('Belum ada Trip berikutnya. Ke mana kita pergi selanjutnya?');
  return out;
}
const legToday = t => { const td = iso(today0()); return t.legs.find(l => td >= l.from && td < l.to) || (td === t.end ? t.legs.at(-1) : null); };
function tipFor(w, city) {
  if (!w) return null;
  if (w.lo != null && w.lo <= 3) return city + ' bisa ' + deg(w.lo) + 'C. Bawa jaket tebal!';
  if (w.kind === 'rain' || w.kind === 'storm' || w.kind === 'drizzle' || (w.pop ?? w.rain) >= 60) return 'Peluang hujan tinggi. Selipkan payung lipat!';
  if (w.hi >= 31) return 'Panas! Jangan lupa sunscreen dan topi.';
  if (w.kind === 'clear') return 'Cerah, pas buat foto-foto!';
  return null;
}

// ---------- Render helpers ----------
const $app = document.getElementById('app');
let timer = null, roller = null;
const set = html => { $app.innerHTML = html; window.scrollTo(0, 0); };
function tabs(name) { document.body.dataset.page = name; navbar(name); }
function parts(ms) { let s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400); s -= d * 86400; const h = Math.floor(s / 3600); s -= h * 3600; const m = Math.floor(s / 60); return [d, h, m, s - m * 60]; }
const p2 = n => String(n).padStart(2, '0');
function tick() {
  document.querySelectorAll('[data-count]').forEach(el => {
    const [d, h, m, s] = parts(+el.dataset.count - Date.now());
    el.querySelectorAll('b').forEach((b, i) => { b.textContent = p2([d, h, m, s][i]); });
  });
}
function planeSvg(pct) {
  const x = 16 + (284 * pct);
  return '<svg class="path" viewBox="0 0 318 26" preserveAspectRatio="none" role="img" aria-label="Penantian ' + Math.round(pct * 100) + ' persen selesai">' +
    '<circle cx="8" cy="13" r="5" style="fill:var(--check)"/><path d="M16 13H300" style="stroke:var(--line)" stroke-width="2" stroke-dasharray="5 5"/><path d="M16 13H' + x + '" style="stroke:var(--check)" stroke-width="2.5"/>' +
    '<path transform="translate(' + (x - 252) + ' 0)" d="M248 13l-9-7h4l8 5.5h9a2 2 0 0 1 0 3h-9l-8 5.5h-4z" style="fill:var(--ink)"/>' +
    '<path d="M306 4v18" style="stroke:var(--ink)" stroke-width="2"/><path d="M306 4h10l-3 4 3 4h-10z" fill="#FF8787"/></svg>';
}
function confetti() {
  const box = document.createElement('div'); box.className = 'confetti';
  const cols = ['#FFD43B', '#FF8787', '#96F2D7', '#74C0FC', '#B197FC'];
  for (let i = 0; i < 60; i++) { const e = document.createElement('i'); e.style.left = Math.random() * 100 + 'vw'; e.style.background = cols[i % 5]; e.style.animationDelay = Math.random() * 0.8 + 's'; box.appendChild(e); }
  document.body.appendChild(box); setTimeout(() => box.remove(), 3500);
}
function milestone(t) {
  const n = daysBetween(iso(today0()), t.start), marks = [30, 7, 1, 0];
  if (!marks.includes(n)) return;
  const key = t.id + ':' + n; if (S.seenMilestones[key]) return;
  S.seenMilestones[key] = 1; save(); setTimeout(confetti, 300);
}

// ---------- Screens ----------
async function home() {
  tabs('trip');
  const list = upcoming().slice(0, 2), qs = quotes(), qi = (S.quote || 0) % qs.length;
  const now = new Date();
  // Daftar bernomor seperti buku jurnal; dua trip terdekat membawa hitung mundur dan cuaca.
  let no = 0;
  const entry = x => `<a class="g2" href="#/trip/${x.id}"><span class="no">${++no}.</span><span><b class="tn">${esc(x.name)}</b><small>${range(x.start, x.end)}${x.legs.length ? ' · ' + x.legs.length + ' kota' : ''}</small></span></a>` + (list.includes(x) ? tripCard(x) : '');
  const group = (label, trips) => trips.length ? `<h3 class="g1">${label}</h3>` + trips.map(entry).join('') : '';
  set(`
  <div class="between" style="align-items:center"><p class="small muted">${now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}</p><div class="row"><a class="iconbtn" href="#/tampilan" aria-label="Pengaturan tampilan"><b aria-hidden="true" style="font-size:17px">Aa</b></a><a class="iconbtn" href="#/edit/new" aria-label="Tambah Trip"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></a></div></div>
  <h1 class="home">My Trips</h1>
  <div class="journal">
    ${group('Sedang berjalan', upcoming().filter(x => phaseOf(x) === 'during'))}
    ${group('Akan datang', upcoming().filter(x => phaseOf(x) !== 'during'))}
    ${upcoming().length ? '' : `<h3 class="g1">Belum ada rencana Trip</h3><p class="muted small g1">${finished().length ? 'Trip lama tetap bisa dibuka di bawah.' : 'Tambahkan Trip pertama dan mulai hitung mundur.'}</p>`}
    <a class="g2 newtrip" href="#/edit/new"><span class="no">+</span><span><b class="tn">Trip baru</b></span></a>
    ${group('Sudah selesai', finished())}
    <h3 class="g1">My Notes</h3>
    <a class="g2" href="#/notes"><span class="no">✎</span><span><b class="tn">${notesOf().length ? notesOf().length + ' note' : 'Tulis note pertama'}</b></span></a>
    <button class="quote" id="q">${SPARK}<div><b>${esc(qs[qi])}</b><span>${qi + 1}/${qs.length}</span></div></button>
    <a class="btn ghost" href="#/rekap">Rekap &amp; cadangan data</a>
  </div>`);
  // Kalimat berganti sendiri tiap 7 detik; ketuk untuk langsung ke berikutnya.
  const q = document.getElementById('q');
  const roll = () => { S.quote = ((S.quote || 0) + 1) % qs.length; save(); q.querySelector('b').textContent = qs[S.quote]; q.querySelector('span').textContent = (S.quote + 1) + '/' + qs.length; q.firstElementChild.nextElementSibling.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350 }); };
  clearInterval(roller); roller = setInterval(roll, 7000);
  q.onclick = () => { roll(); clearInterval(roller); roller = setInterval(roll, 7000); };
  list.forEach(milestone);
  lazyPhotos($app);
  tick(); clearInterval(timer); timer = setInterval(tick, 1000);
  // Cuaca untuk kartu
  for (const t of list) {
    const leg = legToday(t) || t.legs[0], el = document.getElementById('wx-' + t.id);
    if (!leg || !el) continue;
    const date = phaseOf(t) === 'during' ? iso(today0()) : leg.from;
    const f = await forecast(leg.lat, leg.lon), w = dayWx(f, date);
    if (phaseOf(t) === 'during' && f?.current) {
      const k = kindOf(f.current.weather_code);
      el.innerHTML = wxIcon(k) + `<div class="grow"><p style="font-weight:600">${WORD[k]}</p><p class="small muted">${w ? 'Hari ini ' + deg(w.hi) + '/' + deg(w.lo) + (w.pop != null ? ' · hujan ' + w.pop + '%' : '') : ''}</p></div><b class="big">${deg(f.current.temperature_2m)}</b>`;
      continue;
    }
    if (w) el.innerHTML = wxIcon(w.kind) + `<div class="grow"><p style="font-weight:600">${esc(leg.city)} ${fmt(date)} · ${deg(w.hi)}/${deg(w.lo)}</p><p class="small muted">${WORD[w.kind]}${w.pop != null ? ' · hujan ' + w.pop + '%' : ''}. ${esc(tipFor(w, leg.city) || 'Siap-siap liburan!')}</p></div>`;
    else {
      const c = await climate(leg.lat, leg.lon, leg.from, leg.to);
      el.innerHTML = c ? wxIcon(c.rain >= 50 ? 'rain' : 'partly') + `<div class="grow"><p style="font-weight:600">${esc(leg.city)} · biasanya ${deg(c.hi)}/${deg(c.lo)}</p><p class="small muted">Rata-rata 5 tahun, hari hujan ${c.rain}%. ${esc(tipFor(c, leg.city) || '')}</p></div>`
        : `<p class="small muted">Cuaca belum tersedia (offline?).</p>`;
    }
  }
}
// Waktu pindah dari satu kota: jam pesawat atau kereta hari itu kalau dicatat, kalau tidak awal harinya.
function leaveMs(t, date) {
  const ms = (t.moves || []).filter(m => m.depDate === date).map(depMs);
  return ms.length ? Math.min(...ms) : parse(date).getTime();
}
const countTiles = (ms, cls = '') => `<div class="tiles${cls}" data-count="${ms}">${['hari', 'jam', 'menit', 'detik'].map(l => `<div class="tile"><b>00</b><span>${l}</span></div>`).join('')}</div>`;
function duringBody(t) {
  const home = leaveMs(t, t.end), leg = legToday(t), i = t.legs.indexOf(leg), next = t.legs[i + 1], now = Date.now();
  const out = leg ? leaveMs(t, leg.to) : 0;
  // Hari pindah dihitung untuk kota berikutnya; di kota terakhir hari pulang ikut dihitung.
  const cityDay = leg ? daysBetween(leg.from, iso(today0())) + 1 : 0, cityDays = leg ? daysBetween(leg.from, leg.to) + (next ? 0 : 1) : 0;
  return `<p class="jh">Hari ke-${daysBetween(t.start, iso(today0())) + 1} dari ${daysBetween(t.start, t.end) + 1} hari, ${home > now ? 'pulang dalam…' : 'hari terakhir'}</p>${home > now ? countTiles(home) : ''}
    ${leg ? `<div class="wave"></div><div class="between citynow"><p>Sekarang di <b>${esc(leg.city)}</b></p><span class="stamp">hari ${cityDay}/${Math.max(cityDay, cityDays)}</span></div>
      <div class="wxbox" id="wx-${t.id}"><p class="small muted">Memuat cuaca…</p></div>
      ${out > now ? `<p class="jh">${next ? 'Lanjut ke ' + esc(next.city) + ' dalam…' : 'Sisa waktu di ' + esc(leg.city)}</p>${countTiles(out, ' mini')}` : ''}` : ''}`;
}
function tripCard(t) {
  const ph = phaseOf(t), today = iso(today0()), n = daysBetween(today, t.start), leg = legToday(t), cover = coverId(t);
  const created = t.created || t.start, total = Math.max(1, (startMs(t) - parse(created).getTime()) / DAY + 30);
  const cap = ph === 'during' ? (leg ? leg.city + ', ' : '') + 'hari ke-' + (daysBetween(t.start, today) + 1) : n <= 0 ? 'Hari H!' : 'H-' + n;
  const pol = cover ? `<a class="pol" href="#/trip/${t.id}"><img data-lazy="${esc(cover)}" alt="Foto sampul ${esc(t.name)}"><span class="cap">${esc(cap)}</span></a>` : '';
  const body = ph === 'during' ? duringBody(t)
    : `<p class="jh">${n <= 1 ? (n === 1 ? 'Besok berangkat!' : 'Hari berangkat!') : 'Berangkat dalam…'}</p>${countTiles(startMs(t))}${planeSvg(Math.min(0.97, Math.max(0.03, 1 - n / total)))}<div class="wxbox" id="wx-${t.id}"><p class="small muted">Memuat cuaca…</p></div>`;
  return `<div class="jentry">${pol}<div class="jcard">${body}</div></div>`;
}

async function planView(id) {
  tabs('rencana');
  const t = S.trips.find(x => x.id === id); if (!t) return go('#/');
  const ph = phaseOf(t), n = daysBetween(iso(today0()), t.start);
  set(`
  <div class="between" style="align-items:center"><a class="iconbtn" href="#/trip/${t.id}" aria-label="Kembali">${BACK}</a><a class="btn ghost" href="#/edit/${t.id}">Edit</a></div>
  <h1 style="margin-top:14px">${esc(t.name)}</h1>
  <p class="muted" style="margin-top:4px">${range(t.start, t.end)} · ${daysBetween(t.start, t.end) + 1} hari${ph === 'before' ? ` · <b style="color:var(--accent)">${n} hari lagi</b>` : ''}</p>
  <div class="stack" style="margin-top:16px">
    <a class="btn ghost" href="#/checklist/${t.id}">Checklist barang · ${packOf(t).items.filter(i => i.done).length}/${packOf(t).items.length} siap</a>
    ${movesCard(t)}
    ${t.legs.map((l, i) => legCard(t, l, i)).join('') || '<div class="card muted">Belum ada kota. Tap Edit untuk menambah.</div>'}
    <p class="note">Kotak garis putus = ramalan 11–16 hari, akurasi rendah. Lebih dari 16 hari: rata-rata 5 tahun terakhir.</p>
  </div>`);
  bindChecks(t, () => planView(id));
  bindMoves(t, () => { const y = window.scrollY; planView(id); window.scrollTo(0, y); });
  document.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => placeSheet(t, b.dataset.edit, () => planView(id)));
  document.querySelectorAll('[data-addplace]').forEach(b => b.onclick = () => {
    const name = prompt('Nama tempat (misalnya: Danau Erhai)'); if (!name) return;
    const l = t.legs.find(x => x.id === b.dataset.addplace); l.places.push({ id: uid(), name: name.trim(), done: false }); save(); planView(id);
  });
  for (const l of t.legs) {
    const el = document.getElementById('days-' + l.id); if (!el) continue;
    const f = await forecast(l.lat, l.lon), cells = [];
    for (let d = parse(l.from); iso(d) <= l.to && cells.length < 14; d = new Date(d.getTime() + DAY)) { const w = dayWx(f, iso(d)); if (w) cells.push([iso(d), w]); }
    if (cells.length) el.innerHTML = '<div class="days">' + cells.map(([d, w]) => `<div class="day${w.rough ? ' rough' : ''}"><span class="muted">${fmt(d, { weekday: 'short', day: 'numeric' })}</span>${wxIcon(w.kind, 'wx s')}<b>${deg(w.hi)} <span class="muted" style="font-weight:500">${deg(w.lo)}</span></b>${w.pop != null ? `<span style="color:var(--check);font-weight:600">${w.pop}%</span>` : ''}</div>`).join('') + '</div>';
    else { const c = await climate(l.lat, l.lon, l.from, l.to); el.innerHTML = c ? `<div class="row">${wxIcon(c.rain >= 50 ? 'rain' : 'partly', 'wx s')}<p class="small"><b>Biasanya ${deg(c.hi)}/${deg(c.lo)}</b> · hari hujan ${c.rain}% <span class="muted">(rata-rata 5 tahun)</span></p></div>` : '<p class="small muted">Cuaca belum tersedia.</p>'; }
  }
}
function legCard(t, l, i) {
  return `<div class="card leg">
    <div class="row"><span class="num">${i + 1}</span><div class="grow"><h3>${esc(l.city)}</h3><p class="small muted">${fmt(l.from, { weekday: 'short', day: 'numeric', month: 'short' })} – ${fmt(l.to, { weekday: 'short', day: 'numeric', month: 'short' })} · ${daysBetween(l.from, l.to)} malam</p></div>
    <button class="check${l.done ? ' on' : ''}" data-leg="${l.id}" aria-label="${l.done ? 'Sudah' : 'Tandai'} ${esc(l.city)} dikunjungi">${l.done ? CHECK : ''}</button></div>
    <div id="days-${l.id}"><p class="small muted">Memuat cuaca…</p></div>
    <div>${l.places.map(p => `<div class="place${p.done ? ' done' : ''}"><button type="button" class="pedit" data-edit="${p.id}" aria-label="Ubah ${esc(p.name)}">${esc(p.name)}${p.done && p.doneAt ? `<small>${stamp(p.doneAt, p.zone)}</small>` : ''}</button><button class="check sm${p.done ? ' on' : ''}" data-place="${p.id}" data-of="${l.id}" aria-label="${p.done ? 'Sudah' : 'Tandai'} ${esc(p.name)}">${p.done ? CHECK : ''}</button></div>`).join('')}
    <div class="place"><button class="btn ghost" style="padding:0;min-height:40px" data-addplace="${l.id}">+ Tambah tempat</button></div></div>
  </div>`;
}
// Centang: simpan waktu dan, kalau diizinkan, lokasi GPS saat itu untuk pin peta.
function bindChecks(t, rerender) {
  const here = () => new Promise(res => { if (!navigator.geolocation) return res(null); navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lon: p.coords.longitude }), () => res(null), { timeout: 6000, maximumAge: 300000 }); });
  document.querySelectorAll('[data-leg]').forEach(b => b.onclick = () => { const l = t.legs.find(x => x.id === b.dataset.leg); l.done = !l.done; l.doneAt = l.done ? Date.now() : null; save(); if (l.done) confetti(); rerender(); });
  document.querySelectorAll('[data-place]').forEach(b => b.onclick = async () => {
    const l = t.legs.find(x => x.id === b.dataset.of), p = l.places.find(x => x.id === b.dataset.place);
    p.done = !p.done; p.doneAt = p.done ? Date.now() : null; p.zone = zoneNow();
    if (p.done && phaseOf(t) === 'during') { const g = await here(); if (g) { p.lat = g.lat; p.lon = g.lon; } }
    save(); rerender();
  });
}

// Ubah nama, hari, jam, atau hapus satu tempat. Catatan GPS yang terhubung ikut disesuaikan.
function placeSheet(t, pid, redraw) {
  const l = t.legs.find(y => y.places.some(q => q.id === pid)); if (!l) return;
  const p = l.places.find(q => q.id === pid), zone = p.zone || zoneNow();
  const wall = p.done && p.doneAt ? new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(p.doneAt).split(' ') : ['', ''];
  const linked = logsOf(t).filter(x => x.place === p.id).sort((a, b) => b.at - a.at);
  const d = sheet(`
    <div><label for="pn">Nama tempat</label><input id="pn" maxlength="120" autocomplete="off" value="${esc(p.name)}"></div>
    <div class="two"><div><label for="pd">Tanggal</label><input id="pd" type="date" value="${wall[0]}"></div><div><label for="pj">Jam</label><input id="pj" type="time" value="${wall[1]}"></div></div>
    <p class="note">Isi tanggal dan jam kalau tempat ini sudah dikunjungi.</p>
    <button type="button" class="btn danger" data-rm>Hapus tempat</button>`, box => {
    const v = i => box.querySelector('#' + i).value.trim(), name = v('pn'), day = v('pd'), time = v('pj');
    if (!name) { box.querySelector('#pn').focus(); return false; }
    if (!day !== !time) { box.querySelector(day ? '#pj' : '#pd').focus(); return false; }
    p.name = name; linked.forEach(x => x.name = name);
    if (day !== wall[0] || time !== wall[1]) {
      const at = day ? zoned(day, time, zone) : null;
      Object.assign(p, { done: !!day, doneAt: at, zone });
      if (at && linked[0]) linked[0].at = at;
    }
    save(); redraw();
  }, 'Ubah tempat');
  d.querySelector('[data-rm]').onclick = () => {
    if (!confirm('Hapus ' + p.name + '?' + (linked.length ? ' Catatannya di menu Catat ikut terhapus.' : ''))) return;
    l.places = l.places.filter(q => q.id !== p.id); dropPhotos(linked); t.logs = logsOf(t).filter(x => x.place !== p.id); save(); d.close(); redraw();
  };
}

function editView(id) {
  tabs('trip');
  const isNew = id === 'new', t = isNew ? { id: uid(), name: '', start: iso(new Date(Date.now() + 30 * DAY)), end: iso(new Date(Date.now() + 35 * DAY)), time: '', legs: [], created: iso(today0()) } : JSON.parse(JSON.stringify(S.trips.find(x => x.id === id)));
  const draw = () => {
    set(`
    <div class="between" style="align-items:center"><a class="iconbtn" href="${isNew ? '#/' : '#/trip/' + t.id}" aria-label="Batal"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></a><button class="btn" id="save">Simpan</button></div>
    <h1 style="margin-top:14px">${isNew ? 'Trip baru' : 'Edit trip'}</h1>
    <div class="stack" style="margin-top:16px">
      <div class="card stack">
        <div><label for="nm">Nama Trip</label><input id="nm" value="${esc(t.name)}" placeholder="Contoh: Jepang musim semi"></div>
        <div class="two"><div><label for="st">Berangkat</label><input id="st" type="date" value="${t.start}"></div><div><label for="en">Pulang</label><input id="en" type="date" value="${t.end}"></div></div>
        <div><label for="tm">Jam berangkat (opsional, untuk countdown)</label><input id="tm" type="time" value="${t.time || ''}"></div>
      </div>
      <h3>Kota</h3>
      ${t.legs.map((l, i) => `<div class="card stack"><div class="between"><b class="grow">${i + 1}. ${esc(l.city)}</b><button type="button" class="btn ghost" style="min-height:32px;padding:0 12px;margin-right:8px" data-ren="${l.id}" aria-label="Edit nama ${esc(l.city)}">Edit</button><button class="btn danger" style="min-height:32px;padding:0 10px" data-del="${l.id}">Hapus</button></div>
        <div class="two"><div><label>Masuk</label><input type="date" data-from="${l.id}" value="${l.from}"></div><div><label>Keluar</label><input type="date" data-to="${l.id}" value="${l.to}"></div></div></div>`).join('')}
      <div class="card"><label for="cs">Tambah kota</label><input id="cs" placeholder="Ketik nama kota, misalnya Kyoto" autocomplete="off"><div class="results" id="res"></div></div>
      ${isNew ? '' : '<button class="btn danger" id="deltrip">Hapus Trip ini</button>'}
    </div>`);
    const sync = () => {
      t.name = document.getElementById('nm').value.trim(); t.start = document.getElementById('st').value; t.end = document.getElementById('en').value; t.time = document.getElementById('tm').value;
      document.querySelectorAll('[data-from]').forEach(e => { t.legs.find(l => l.id === e.dataset.from).from = e.value; });
      document.querySelectorAll('[data-to]').forEach(e => { t.legs.find(l => l.id === e.dataset.to).to = e.value; });
    };
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { sync(); t.legs = t.legs.filter(l => l.id !== b.dataset.del); draw(); });
    // Ganti nama saja: titik peta, cuaca, tanggal, dan isi kota tetap.
    document.querySelectorAll('[data-ren]').forEach(b => b.onclick = () => { sync(); const l = t.legs.find(y => y.id === b.dataset.ren), name = (prompt('Nama kota', l.city) || '').trim(); if (name) { l.city = name.slice(0, 80); draw(); } });
    let q; document.getElementById('cs').oninput = e => { clearTimeout(q); const v = e.target.value.trim(); if (v.length < 2) return; q = setTimeout(async () => {
      try {
        const j = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=6&language=id&name=' + encodeURIComponent(v))).json();
        const box = document.getElementById('res');
        box.innerHTML = (j.results || []).map((r, i) => `<button data-r="${i}">${esc(r.name)}<span class="muted small"> · ${esc([r.admin1, r.country].filter(Boolean).join(', '))}</span></button>`).join('') || '<p class="small muted">Tidak ketemu. Coba ejaan lain atau nama dalam bahasa Inggris.</p>';
        box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
          sync(); const r = j.results[+b.dataset.r], prev = t.legs.at(-1);
          const from = prev ? prev.to : t.start; const to = t.end > from ? t.end : from;
          t.legs.push({ id: uid(), city: r.name, country: r.country || '', lat: +r.latitude.toFixed(3), lon: +r.longitude.toFixed(3), from, to, done: false, places: [] }); draw();
        });
      } catch { document.getElementById('res').innerHTML = '<p class="small muted">Pencarian butuh internet.</p>'; }
    }, 350); };
    document.getElementById('save').onclick = () => {
      sync();
      if (!t.name) return alert('Isi nama Trip dulu.');
      if (!t.start || !t.end || t.end < t.start) return alert('Tanggal pulang harus setelah tanggal berangkat.');
      const bad = t.legs.find(l => !l.from || !l.to || l.to < l.from || l.from < t.start || l.to > t.end);
      if (bad) return alert('Tanggal ' + bad.city + ' harus di dalam rentang Trip dan tanggal keluar setelah tanggal masuk.');
      t.legs.sort((a, b) => a.from.localeCompare(b.from));
      // Kota yang diganti namanya: ikut ganti di data transportasi.
      const i = S.trips.findIndex(x => x.id === t.id);
      (S.trips[i]?.legs || []).forEach(o => { const l = t.legs.find(y => y.id === o.id); if (!l || l.city === o.city || t.legs.some(y => y.city === o.city)) return; (t.moves || []).forEach(m => { if (m.from === o.city) m.from = l.city; if (m.to === o.city) m.to = l.city; }); });
      if (i < 0) S.trips.push(t); else S.trips[i] = t;
      save(); go('#/trip/' + t.id);
    };
    const del = document.getElementById('deltrip');
    if (del) del.onclick = () => { if (confirm('Hapus Trip ' + t.name + '? Data centang ikut hilang.')) { const old = S.trips.find(x => x.id === t.id) || {}; dropPhotos([...allLogs(old), { photos: old.coverOwn ? [old.cover] : [] }]); S.trips = S.trips.filter(x => x.id !== t.id); save(); go('#/'); } };
  };
  draw();
}

async function weatherView() {
  tabs('cuaca');
  const seen = new Set(), rows = [];
  upcoming().forEach(t => t.legs.forEach(l => { const k = k2(l.lat, l.lon); if (!seen.has(k)) { seen.add(k); rows.push({ group: t.name, ...l }); } }));
  S.extra.forEach(c => { const k = k2(c.lat, c.lon); if (!seen.has(k)) { seen.add(k); rows.push({ group: 'Kota lain', ...c, extra: true }); } });
  const groups = [...new Set(rows.map(r => r.group))];
  set(`
  <a class="iconbtn" href="#/" aria-label="Kembali">${BACK}</a><div style="margin-top:12px"><p class="small muted" style="font-weight:600">Cuaca sekarang</p><h1>Cuaca</h1></div>
  <div class="stack" style="margin-top:16px">
    ${groups.map(g => `<div><p class="small muted" style="font-weight:700;margin-bottom:8px">${esc(g)}</p><div class="list">${rows.filter(r => r.group === g).map(r => `<div class="row" id="cw-${k2(r.lat, r.lon).replace(/[.,-]/g, '_')}"><span class="wx"></span><div class="grow"><b>${esc(r.city || r.name)}</b><p class="small muted">Memuat…</p></div>${r.extra ? `<button class="btn ghost" style="min-height:32px;padding:0 8px" data-rm="${k2(r.lat, r.lon)}" aria-label="Hapus ${esc(r.city || r.name)}">×</button>` : ''}</div>`).join('')}</div></div>`).join('') || '<div class="card muted">Belum ada kota.</div>'}
    <div class="card"><label for="cs">Tambah kota lain</label><input id="cs" placeholder="Misalnya Jakarta" autocomplete="off"><div class="results" id="res"></div></div>
    <p class="note">Maksimal 10 kota tambahan. Data dari Open-Meteo, diperbarui tiap 1 jam.</p>
  </div>`);
  document.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { S.extra = S.extra.filter(c => k2(c.lat, c.lon) !== b.dataset.rm); save(); weatherView(); });
  let q; document.getElementById('cs').oninput = e => { clearTimeout(q); const v = e.target.value.trim(); if (v.length < 2) return; q = setTimeout(async () => {
    try {
      const j = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=6&language=id&name=' + encodeURIComponent(v))).json(), box = document.getElementById('res');
      box.innerHTML = (j.results || []).map((r, i) => `<button data-r="${i}">${esc(r.name)}<span class="muted small"> · ${esc([r.admin1, r.country].filter(Boolean).join(', '))}</span></button>`).join('');
      box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { if (S.extra.length >= 10) return alert('Maksimal 10 kota tambahan.'); const r = j.results[+b.dataset.r]; S.extra.push({ name: r.name, lat: +r.latitude.toFixed(3), lon: +r.longitude.toFixed(3) }); save(); weatherView(); });
    } catch { }
  }, 350); };
  await Promise.all(rows.map(async r => {
    const el = document.getElementById('cw-' + k2(r.lat, r.lon).replace(/[.,-]/g, '_')); const f = await forecast(r.lat, r.lon); if (!el) return;
    if (!f || !f.current) { el.querySelector('p').textContent = 'Belum tersedia (offline?)'; return; }
    const k = kindOf(f.current.weather_code);
    el.querySelector('.wx').outerHTML = wxIcon(k);
    el.querySelector('p').textContent = WORD[k] + ' · ' + deg(f.daily.temperature_2m_max[0]) + ' / ' + deg(f.daily.temperature_2m_min[0]);
    el.insertAdjacentHTML('beforeend', `<span class="big">${deg(f.current.temperature_2m)}</span>`);
  }));
}

let map;
function recapList() {
  tabs('rekap');
  const done = finished(), now = upcoming().filter(t => phaseOf(t) === 'during');
  const all = [...now, ...done];
  set(`
  <a class="iconbtn" href="#/" aria-label="Kembali">${BACK}</a>
  <h1 style="margin-top:12px">Rekap</h1>
  <div class="stack" style="margin-top:16px">
    ${all.length ? `<div class="list">${all.map(t => { const s = stats(t); return `<a href="#/rekap/${t.id}" class="row" style="text-decoration:none;color:inherit"><div class="grow"><b>${esc(t.name)}</b><p class="small muted">${range(t.start, t.end)} · ${s.cities}/${t.legs.length} kota · ${s.places} tempat</p></div><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></a>`; }).join('')}</div>`
      : `<div class="card empty"><h3>Rekap muncul saat Trip berjalan</h3><p class="muted small" style="margin-top:6px">Centang kota dan tempat selama Trip, nanti semuanya terkumpul di sini lengkap dengan peta.</p></div>`}
    <div class="card stack"><h3>Cadangan data</h3><p class="small muted">Data hanya tersimpan di iPhone ini. Simpan cadangan sebelum ganti HP atau hapus Safari.</p>
      <div class="two"><button class="btn ghost" id="exp">Simpan cadangan</button><label class="btn ghost" style="margin:0;color:var(--ink);font-size:calc(15px * var(--fb))">Pulihkan<input type="file" id="imp" accept="application/json" style="display:none"></label></div></div>
  </div>`);
  document.getElementById('exp').onclick = exportData;
  document.getElementById('imp').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(j.trips)) throw 0; if (confirm('Ganti semua data dengan cadangan ini?')) { for (const [i, d] of Object.entries(j.photos || {})) await putPhoto(i, d); delete j.photos; S = { ...SEED(), ...j }; save(); applyUi(); go('#/'); } } catch { alert('File cadangan tidak valid.'); } };
}
async function exportData() {
    const photos = {};
    for (const i of new Set([...notesOf().flatMap(x => x.photos || []), ...S.trips.flatMap(t => [...allLogs(t).flatMap(x => x.photos || []), ...(t.coverOwn ? [t.cover] : [])])])) { const d = await getPhoto(i).catch(() => null); if (d) photos[i] = d; }
    const name = 'trip-cadangan-' + iso(today0()) + '.json', file = new File([JSON.stringify({ ...S, photos }, null, 1)], name, { type: 'application/json' });
    // Unduhan sering tidak jalan dari ikon Home Screen iPhone, jadi pakai menu Bagikan.
    if (navigator.standalone && navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => {});
    const l = document.createElement('a'); l.href = URL.createObjectURL(file); l.download = name; l.click();
  }
function stats(t) {
  const cities = t.legs.filter(l => l.done).length, places = t.legs.reduce((s, l) => s + l.places.filter(p => p.done).length, 0), plan = t.legs.reduce((s, l) => s + l.places.length, 0);
  return { cities, places, plan, days: daysBetween(t.start, t.end) + 1 };
}
function recap(id) {
  tabs('rekap');
  const t = S.trips.find(x => x.id === id); if (!t) return go('#/rekap');
  const s = stats(t), pins = [];
  // Catatan tanpa kota tidak punya entri di daftar tempat, jadi ditampilkan terpisah.
  const inPlace = new Set(t.legs.flatMap(l => l.places.map(p => p.id))), loose = logsOf(t).filter(x => !inPlace.has(x.place)).sort((a, b) => a.at - b.at);
  loose.forEach(x => { if (x.lat != null) pins.push({ lat: x.lat, lon: x.lon, name: x.name }); });
  const item = (attr, name, sub, logs) => `<button type="button" class="row logrow" ${attr}><span class="grow"><b>${esc(name)}</b><span class="small muted">${sub}</span>${extras(logs)}</span><span class="small muted">Buka</span></button>`;
  t.legs.forEach(l => { if (l.done) pins.push({ lat: l.lat, lon: l.lon, name: l.city, big: true }); l.places.forEach(p => { if (p.done) pins.push({ lat: p.lat ?? l.lat, lon: p.lon ?? l.lon, name: p.name + ' · ' + l.city }); }); });
  set(`
  <div class="between" style="align-items:center"><a class="iconbtn" href="#/trip/${t.id}" aria-label="Kembali">${BACK}</a></div>
  <p class="eyebrow muted" style="margin-top:14px">Rekap${phaseOf(t) === 'after' ? ' · selesai' : ' · berjalan'}</p><h1>${esc(t.name)}</h1><p class="muted">${range(t.start, t.end)}</p>
  <div class="stack" style="margin-top:14px">
    <div id="map" role="img" aria-label="Peta ${pins.length} titik yang dikunjungi"></div>
    <div class="stats"><div><b>${s.days}</b><span class="small muted">hari</span></div><div><b>${s.cities}<span class="muted" style="font-size:calc(16px * var(--fh))">/${t.legs.length}</span></b><span class="small muted">kota</span></div><div><b>${s.places}${s.plan ? `<span class="muted" style="font-size:calc(16px * var(--fh))">/${s.plan}</span>` : ''}</b><span class="small muted">tempat dicentang</span></div></div>
    <div class="list">${t.legs.map(l => `<div class="row"><span class="check sm${l.done ? ' on' : ''}" aria-hidden="true">${l.done ? CHECK : ''}</span><b class="grow">${esc(l.city)}</b><span class="small muted">${fmt(l.from)}–${fmt(l.to)} · ${l.places.filter(p => p.done).length}/${l.places.length} tempat</span></div>`).join('')}</div>
    ${t.legs.filter(l => l.places.length).map(l => `<div><p class="small muted" style="font-weight:700;margin-bottom:8px">Tempat di ${esc(legName(t, l))}</p><div class="list">${[...l.places].sort((a, b) => (a.done ? a.doneAt : Infinity) - (b.done ? b.doneAt : Infinity)).map(p => item(`data-edit="${p.id}"`, p.name, p.done && p.doneAt ? stamp(p.doneAt, p.zone) : 'Belum dikunjungi', logsOf(t).filter(x => x.place === p.id))).join('')}</div></div>`).join('')}
    ${loose.length ? `<div><p class="small muted" style="font-weight:700;margin-bottom:8px">Tanpa kota</p><div class="list">${loose.map(x => item(`data-log="${x.id}"`, x.name, stamp(x.at, x.zone), [x])).join('')}</div></div>` : ''}
    ${pins.length ? '' : '<p class="note">Peta akan terisi pin setelah kota atau tempat dicentang.</p>'}
  </div>`);
  showPhotos(document.querySelector('main'));
  const redraw = () => { const y = window.scrollY; recap(id); window.scrollTo(0, y); };
  document.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => placeSheet(t, b.dataset.edit, redraw));
  document.querySelectorAll('[data-log]').forEach(b => b.onclick = () => readLog(t, logsOf(t).find(x => x.id === b.dataset.log), redraw));
  if (window.L) {
    if (map) { map.remove(); map = null; }
    const pts = pins.length ? pins : t.legs.map(l => ({ lat: l.lat, lon: l.lon, name: l.city, ghost: true }));
    map = L.map('map', { zoomControl: false, attributionControl: true });
    const china = useAmap(pts), pos = (lat, lon) => toMap(china, lat, lon);
    baseMap(map, china);
    const ll = pts.map(p => pos(p.lat, p.lon));
    const way = logsOf(t).filter(x => x.lat != null).sort((a, b) => a.at - b.at).map(x => pos(x.lat, x.lon));
    if (t.legs.length > 1) L.polyline(t.legs.map(l => pos(l.lat, l.lon)), { color: '#B8400C', weight: 3, dashArray: '6 8', opacity: way.length > 1 ? 0.45 : 1 }).addTo(map);
    if (way.length > 1) L.polyline(way, { color: '#0B7285', weight: 4 }).addTo(map); // rute dari tempat yang dicatat, urut waktu
    pts.forEach(p => L.circleMarker(pos(p.lat, p.lon), { radius: p.big ? 10 : 7, color: '#fff', weight: 3, fillColor: p.ghost ? '#ADB5BD' : p.big ? '#B8400C' : '#0B7285', fillOpacity: 1 }).bindTooltip(esc(p.name)).addTo(map));
    if (ll.length === 1) map.setView(ll[0], 11); else if (ll.length) map.fitBounds(ll, { padding: [30, 30] }); else map.setView([0, 110], 3);
  } else document.getElementById('map').innerHTML = '<p class="small muted" style="padding:16px">Peta butuh internet.</p>';
}

// ---------- Checklist barang ----------
// Tersimpan per trip di t.pack. legs dan dates kosong = berlaku untuk seluruh kota dan tanggal.
const PACK_START = [['Obat', []], ['Gadget charge', ['charger head', 'usb cable', 'usb A cable', 'cable jam tangan']], ['Gadget foto', ['HDD']]];
const newItem = (typeId, name) => ({ id: uid(), typeId, name, note: '', legs: [], dates: [], done: false, doneAt: null, undoneAt: null });
function packOf(t) {
  if (!t.pack) {
    t.pack = { types: [], items: [] };
    PACK_START.forEach(([name, items]) => { const id = uid(); t.pack.types.push({ id, name }); items.forEach(n => t.pack.items.push(newItem(id, n))); });
    save();
  }
  return t.pack;
}
const tripDates = t => { const out = []; for (let d = parse(t.start); iso(d) <= t.end && out.length < 120; d.setDate(d.getDate() + 1)) out.push(iso(d)); return out; };
const legName = (t, l) => l.city + (t.legs.filter(x => x.city === l.city).length > 1 ? ' (' + fmt(l.from) + ' – ' + fmt(l.to) + ')' : '');
// Tag ke kota yang sudah dihapus atau tanggal di luar trip diabaikan.
const tagsOf = (t, it) => ({ legs: t.legs.filter(l => it.legs.includes(l.id)), dates: it.dates.filter(d => d >= t.start && d <= t.end).sort() });
function tagText(t, it) { const g = tagsOf(t, it); return g.legs.length || g.dates.length ? [...g.legs.map(l => legName(t, l)), ...g.dates.map(d => fmt(d))].join(', ') : 'Semua kota dan tanggal'; }
function packMatch(t, it, f) {
  const g = tagsOf(t, it); if (!f || (!g.legs.length && !g.dates.length)) return true;
  const v = f.slice(2), inLeg = (l, d) => d >= l.from && d <= l.to;
  if (f[0] === 'k') { const l = t.legs.find(x => x.id === v); return !l || g.legs.includes(l) || g.dates.some(d => inLeg(l, d)); }
  return g.dates.includes(v) || g.legs.some(l => inLeg(l, v));
}
const stamp = (ms, zone) => new Date(ms).toLocaleString('id-ID', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const packUi = { filter: {}, drafts: {} };
const DOTS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>';

function packView(id) {
  tabs('checklist');
  const trips = [...upcoming(), ...finished()], t = trips.find(x => x.id === id) || trips[0];
  if (!t) return set('<h1>Checklist</h1><div class="card empty" style="margin-top:16px"><h3>Belum ada Trip</h3><p class="muted small" style="margin:6px 0 14px">Checklist mengikuti kota dan tanggal trip.</p><a class="btn" href="#/edit/new">+ Tambah Trip</a></div>');
  const pack = packOf(t), dates = tripDates(t);
  let f = packUi.filter[t.id] || '';
  if (f && !(f[0] === 'k' ? t.legs.some(l => l.id === f.slice(2)) : dates.includes(f.slice(2)))) f = '';
  const draw = focusId => {
    const y = window.scrollY, shown = pack.items.filter(i => packMatch(t, i, f)), done = shown.filter(i => i.done).length;
    const opt = (v, label) => `<option value="${esc(v)}"${v === f ? ' selected' : ''}>${esc(label)}</option>`;
    set(`
    <a class="iconbtn" href="#/trip/${t.id}" aria-label="Kembali">${BACK}</a><p class="small muted" style="font-weight:600;margin-top:12px">${esc(t.name)}</p><h1>Checklist</h1>
    <div class="stack" style="margin-top:14px">
      ${trips.length > 1 ? `<div><label for="ptrip">Trip</label><select id="ptrip">${trips.map(x => `<option value="${esc(x.id)}"${x === t ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : ''}
      <div class="card packsum"><p><b class="big">${done}/${shown.length}</b> <span class="muted">barang siap</span></p><div class="bar"><i style="width:${shown.length ? done / shown.length * 100 : 0}%"></i></div></div>
      <div><label for="pfil">Tampilkan barang untuk</label><select id="pfil">${opt('', 'Semua kota dan tanggal')}
        ${t.legs.length ? `<optgroup label="Kota">${t.legs.map(l => opt('k:' + l.id, legName(t, l))).join('')}</optgroup>` : ''}
        <optgroup label="Tanggal">${dates.map(d => opt('d:' + d, fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }))).join('')}</optgroup></select></div>
      ${pack.types.map(ty => { const its = shown.filter(i => i.typeId === ty.id); return `<section class="card pack">
        <div class="between" style="align-items:center"><h3 class="grow">${esc(ty.name)}</h3><span class="small muted">${its.filter(i => i.done).length}/${its.length}</span><button class="more" data-ptype="${ty.id}" aria-label="Ubah tipe ${esc(ty.name)}">${DOTS}</button></div>
        ${its.map(i => `<div class="item${i.done ? ' done' : ''}">
          <button class="tick" role="checkbox" aria-checked="${i.done}" data-pdone="${i.id}" aria-label="${esc(i.name)}"><span class="check sm${i.done ? ' on' : ''}">${i.done ? CHECK : ''}</span></button>
          <span class="nm">${esc(i.name)}</span>
          <textarea rows="1" maxlength="500" data-pnote="${i.id}" placeholder="Keterangan" aria-label="Keterangan ${esc(i.name)}">${esc(i.note)}</textarea>
          <button class="more" data-pedit="${i.id}" aria-label="Ubah ${esc(i.name)}">${DOTS}</button>
          <div class="meta"><button data-pedit="${i.id}" aria-label="Ubah tag ${esc(i.name)}">${esc(tagText(t, i))}</button>${i.done && i.doneAt ? `<span>Dicentang ${stamp(i.doneAt)}</span>` : !i.done && i.undoneAt ? `<span>Centang dihapus ${stamp(i.undoneAt)}</span>` : ''}</div>
        </div>`).join('')}
        <form class="padd" data-padd="${ty.id}"><input id="add-${ty.id}" maxlength="120" autocomplete="off" placeholder="Barang baru" aria-label="Tambah barang ke ${esc(ty.name)}" value="${esc(packUi.drafts[ty.id] || '')}"><button class="btn">+ Tambah</button></form>
      </section>`; }).join('')}
      <button class="btn line" id="ptnew">+ Tipe barang</button>
    </div>`);
    window.scrollTo(0, y);
    const all = (s, fn) => $app.querySelectorAll(s).forEach(fn), item = i => pack.items.find(x => x.id === i);
    const sel = document.getElementById('ptrip'); if (sel) sel.onchange = () => go('#/checklist/' + sel.value);
    document.getElementById('pfil').onchange = e => { f = packUi.filter[t.id] = e.target.value; draw(); };
    all('[data-pdone]', b => b.onclick = () => { const i = item(b.dataset.pdone); i.done = !i.done; i[i.done ? 'doneAt' : 'undoneAt'] = Date.now(); save(); draw(); });
    const fit = n => { n.style.height = 'auto'; n.style.height = n.scrollHeight + 2 + 'px'; };
    all('[data-pnote]', n => { fit(n); n.oninput = () => { item(n.dataset.pnote).note = n.value; save(); fit(n); }; });
    all('[data-pedit]', b => b.onclick = () => packItemSheet(t, item(b.dataset.pedit), draw));
    all('[data-ptype]', b => b.onclick = () => packTypeSheet(t, pack.types.find(x => x.id === b.dataset.ptype), draw));
    all('[data-padd]', fm => {
      const id = fm.dataset.padd, inp = fm.querySelector('input'); inp.oninput = () => { packUi.drafts[id] = inp.value; };
      fm.onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if (!v) return inp.focus(); pack.items.push(newItem(id, v)); delete packUi.drafts[id]; save(); draw('add-' + id); };
    });
    document.getElementById('ptnew').onclick = () => packTypeSheet(t, null, draw);
    if (focusId) document.getElementById(focusId)?.focus();
  };
  draw();
}
function sheet(html, onSave, full) { // dialog dengan Batal dan Simpan; full = layar penuh dengan judul di atas
  const d = document.createElement('dialog'); d.className = full ? 'sheet full' : 'sheet';
  d.innerHTML = full
    ? `<form><header><button type="button" class="eclose" data-x aria-label="Batal">×</button><b>${esc(full)}</b><button class="esave">Simpan</button></header><div class="ebody stack">${html}</div></form>`
    : `<form class="stack">${html}<div class="two"><button type="button" class="btn cancel" data-x>Batal</button><button class="btn">Simpan</button></div></form>`;
  document.body.appendChild(d); d.onclose = () => d.remove();
  let dirty = false; const close = () => { if (!full || !dirty || confirm('Buang perubahan yang belum disimpan?')) d.close(); };
  d.addEventListener('input', () => { dirty = true; }); d.addEventListener('change', () => { dirty = true; });
  d.addEventListener('click', e => { if (e.target.closest('[data-del], [data-cover]')) dirty = true; }, true);
  if (full) d.addEventListener('cancel', e => { if (e.target !== d) return; e.preventDefault(); close(); }); // batal pilih foto juga memicu 'cancel'
  d.querySelector('[data-x]').onclick = close;
  d.querySelector('form').onsubmit = e => { e.preventDefault(); if (onSave(d) !== false) d.close(); };
  d.showModal(); d.scrollTop = 0; return d;
}
function packItemSheet(t, it, draw) {
  const pack = t.pack, g = tagsOf(t, it); let legs = g.legs.map(l => l.id), dates = [...g.dates];
  const chip = (k, v, a, b) => `<button type="button" data-${k}="${esc(v)}">${esc(a)}<small>${esc(b)}</small></button>`;
  const d = sheet(`<h2>Ubah barang</h2>
    <div><label for="pn">Nama</label><input id="pn" maxlength="120" autocomplete="off" value="${esc(it.name)}"></div>
    <div><label for="pt">Tipe barang</label><select id="pt">${pack.types.map(x => `<option value="${x.id}"${x.id === it.typeId ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
    <div><label>Dibawa untuk</label><div class="chips"><button type="button" data-all>Semua kota dan tanggal</button></div></div>
    ${t.legs.length ? `<div><label>Kota</label><div class="chips">${t.legs.map(l => chip('l', l.id, l.city, fmt(l.from) + ' – ' + fmt(l.to))).join('')}</div></div>` : ''}
    <div><label>Tanggal</label><div class="chips">${tripDates(t).map(x => chip('d', x, fmt(x), fmt(x, { weekday: 'short' }))).join('')}</div></div>
    <button type="button" class="btn danger" data-rm>Hapus barang</button>`, box => {
    const name = box.querySelector('#pn').value.trim(); if (!name) return false;
    Object.assign(it, { name, typeId: box.querySelector('#pt').value, legs, dates }); save(); draw();
  });
  const mark = () => { const on = (b, v) => b.setAttribute('aria-pressed', v); on(d.querySelector('[data-all]'), !legs.length && !dates.length); d.querySelectorAll('[data-l]').forEach(b => on(b, legs.includes(b.dataset.l))); d.querySelectorAll('[data-d]').forEach(b => on(b, dates.includes(b.dataset.d))); };
  const flip = (a, v) => a.includes(v) ? a.filter(x => x !== v) : [...a, v];
  d.querySelector('[data-all]').onclick = () => { legs = []; dates = []; mark(); };
  d.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { legs = flip(legs, b.dataset.l); mark(); });
  d.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { dates = flip(dates, b.dataset.d); mark(); });
  d.querySelector('[data-rm]').onclick = () => { if (confirm('Hapus ' + it.name + '?')) { pack.items = pack.items.filter(x => x !== it); save(); d.close(); draw(); } };
  mark();
}
function packTypeSheet(t, ty, draw) {
  const pack = t.pack, d = sheet(`<h2>${ty ? 'Ubah tipe barang' : 'Tipe barang baru'}</h2><div><label for="pn">Nama</label><input id="pn" maxlength="60" autocomplete="off" placeholder="Contoh: Pakaian" value="${esc(ty?.name || '')}"></div>${ty ? '<button type="button" class="btn danger" data-rm>Hapus tipe</button>' : ''}`, box => {
    const name = box.querySelector('#pn').value.trim(); if (!name) return false;
    if (ty) ty.name = name; else pack.types.push({ id: uid(), name }); save(); draw();
  });
  if (ty) d.querySelector('[data-rm]').onclick = () => { const n = pack.items.filter(i => i.typeId === ty.id).length; if (confirm('Hapus tipe ' + ty.name + '?' + (n ? ' ' + n + ' barang di dalamnya ikut terhapus.' : ''))) { pack.types = pack.types.filter(x => x !== ty); pack.items = pack.items.filter(i => i.typeId !== ty.id); save(); d.close(); draw(); } };
}

// ---------- Tampilan tulisan ----------
function looksView() {
  tabs('tampilan');
  const u = uiOf(), row = (k, label) => `<div class="sizer"><b>${label}</b><button data-k="${k}" data-by="-10" aria-label="Kecilkan ${label}"${u[k] <= 80 ? ' disabled' : ''}>A−</button><output>${u[k]}%</output><button data-k="${k}" data-by="10" aria-label="Besarkan ${label}"${u[k] >= 150 ? ' disabled' : ''}>A+</button></div>`;
  const pick = (key, items) => `<div class="seg">${items.map(([v, l]) => `<button data-set="${key}" data-v="${v}" aria-pressed="${u[key] === v}">${l}</button>`).join('')}</div>`;
  const dots = (key, items) => `<div class="dots">${items.map(([v, l]) => `<button data-set="${key}" data-v="${v}" aria-pressed="${u[key] === v}" aria-label="${l}" title="${l}" style="background:${v}"></button>`).join('')}<label class="more-color" aria-label="Warna lain">+<input type="color" data-color="${key}" value="${esc(u[key])}"></label></div>`;
  const y = window.scrollY;
  set(`
  <a class="back" href="#/">‹ Kembali</a>
  <h1>Pengaturan</h1>
  <div class="stack" style="margin-top:14px">
    <h3>Gaya</h3>${pick('style', [['jurnal', 'Buku jurnal'], ['polos', 'Kertas polos']])}
    <h3>Warna kertas</h3>${dots('paper', PAPERS)}
    <h3>Warna tinta angka &amp; tombol</h3>${dots('ink', INKS)}
    <h3>Ukuran tulisan</h3><div class="card stack">${row('head', 'Judul')}${row('body', 'Isi teks')}</div>
    <h3>Huruf judul &amp; cerita</h3>${pick('title', [['tangan', 'Tulisan tangan'], ['biasa', 'Huruf biasa']])}
    <h3>Huruf keterangan</h3><div class="fonts">${FONTS.map(f => `<button data-set="font" data-v="${f[0]}" aria-pressed="${f[0] === u.font}" style='font-family:${f[2]}'>${f[1]}</button>`).join('')}</div>
    <button class="btn ghost" id="uireset">Kembalikan ke awal</button>
    <p class="small muted" style="text-align:center">Versi app ${VERSION}</p>
  </div>`);
  window.scrollTo(0, y);
  const put = x => { S.ui = { ...uiOf(), ...x }; save(); applyUi(); looksView(); };
  $app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => put({ [b.dataset.k]: Math.min(150, Math.max(80, u[b.dataset.k] + +b.dataset.by)) }));
  $app.querySelectorAll('[data-set]').forEach(b => b.onclick = () => put({ [b.dataset.set]: b.dataset.v }));
  $app.querySelectorAll('[data-color]').forEach(i => i.onchange = () => put({ [i.dataset.color]: i.value }));
  document.getElementById('uireset').onclick = () => put(DEFAULT_UI);
}

// ---------- Pesawat dan kereta ----------
// Tersimpan per trip di t.moves. Jam ditulis menurut jam setempat; zona waktu menentukan saat pengingat.
const KINDS = { plane: 'Pesawat', train: 'Kereta' };
const MOVE_ICON = {
  plane: '<svg viewBox="0 0 24 24" role="img" aria-label="Pesawat"><path d="M10.5 13.5L3 11l1.5-1.5 7 .5L16 5.500c1-1 2.500-1.500 3.500-1s0 2.500-1 3.500L14 12.500l.5 7L13 21l-2.500-7.500zM10.500 13.500L6.500 17.500M4 16.500l3.500 3.500"/></svg>',
  train: '<svg viewBox="0 0 24 24" role="img" aria-label="Kereta"><rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 14.500h.01M15 14.500h.01M8 17l-2 4M16 17l2 4"/></svg>',
};
const HERE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
const ZONES = [['Asia/Jakarta', 'WIB (Jakarta, Batam)'], ['Asia/Makassar', 'WITA (Bali, Makassar)'], ['Asia/Jayapura', 'WIT (Jayapura)'], ['Asia/Shanghai', 'Tiongkok'], ['Asia/Hong_Kong', 'Hong Kong'], ['Asia/Taipei', 'Taiwan'], ['Asia/Singapore', 'Singapura'], ['Asia/Kuala_Lumpur', 'Malaysia'], ['Asia/Bangkok', 'Thailand'], ['Asia/Ho_Chi_Minh', 'Vietnam'], ['Asia/Tokyo', 'Jepang'], ['Asia/Seoul', 'Korea Selatan'], ['Asia/Kolkata', 'India'], ['Asia/Dubai', 'Dubai'], ['Europe/Istanbul', 'Turki'], ['Europe/London', 'Inggris'], ['Europe/Paris', 'Eropa Tengah'], ['Australia/Sydney', 'Sydney']];
const zoneName = z => (ZONES.find(x => x[0] === z) || [z, z.split('/').pop().replace(/_/g, ' ')])[1].replace(/ \(.*/, '');
const legZone = l => (l && WX['f' + k2(l.lat, l.lon)]?.data?.timezone) || (l && /tiongkok|china/i.test(l.country || '') ? 'Asia/Shanghai' : HERE);
const movesOf = t => t.moves || (t.moves = []);
// Jam setempat di suatu zona menjadi waktu mutlak (ms).
function zoned(date, time, zone) {
  const [y, m, d] = date.split('-').map(Number), [h, mi] = time.split(':').map(Number), want = Date.UTC(y, m - 1, d, h, mi);
  const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const seen = ms => { const o = {}; f.formatToParts(ms).forEach(x => { o[x.type] = +x.value; }); return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute); };
  let ms = want; for (let i = 0; i < 2; i++) ms += want - seen(ms);
  return ms;
}
const depMs = m => zoned(m.depDate, m.depTime, m.depZone), arrMs = m => m.arrTime ? zoned(m.arrDate, m.arrTime, m.arrZone) : null;
const lead = min => !min ? 'Tanpa pengingat' : (min % 1440 === 0 ? min / 1440 + ' hari' : min % 60 === 0 ? min / 60 + ' jam' : min + ' menit') + ' sebelumnya';
const hm = s => s.replace(':', '.');
const moveTitle = m => KINDS[m.kind] + (m.no ? ' ' + m.no : '') + ': ' + m.from + ' → ' + m.to;
const moveSig = m => [m.kind, m.no, m.from, m.to, m.depDate, m.depTime, m.depZone, m.arrDate, m.arrTime, m.arrZone, m.remind, m.note].join('|');
const longDay = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' });
function movesCard(t) {
  const ms = [...movesOf(t)].sort((a, b) => depMs(a) - depMs(b)), now = Date.now(), next = ms.filter(m => depMs(m) > now);
  return `<div class="card"><div class="between" style="align-items:center"><h3>Pesawat &amp; kereta</h3><button class="btn ghost" style="padding:0" id="mvadd">+ Tambah</button></div>
    ${ms.map(m => { const past = depMs(m) <= now, sent = m.calSig === moveSig(m); return `<div class="move">${MOVE_ICON[m.kind]}<div class="grow">
      <p><b>${esc(m.from)} → ${esc(m.to)}</b>${m.no ? ' · ' + esc(m.no) : ''}</p>
      <p class="small">Berangkat ${longDay(m.depDate)}, ${hm(m.depTime)} <span class="muted">${esc(zoneName(m.depZone))}</span></p>
      ${m.arrTime ? `<p class="small">Tiba ${longDay(m.arrDate)}, ${hm(m.arrTime)} <span class="muted">${esc(zoneName(m.arrZone))}</span></p>` : m.arrDate !== m.depDate ? `<p class="small">Tiba ${longDay(m.arrDate)}</p>` : ''}
      ${m.note ? `<p class="small muted">${esc(m.note)}</p>` : ''}
      <p class="small muted">Pengingat: ${lead(m.remind)}</p>
      ${past || !m.remind ? '' : `<button class="link" data-mvcal="${m.id}">${sent ? 'Buka lagi di Kalender' : 'Pasang pengingat di Kalender'}</button>${m.calSig && !sent ? '<p class="small warn">Jadwal berubah. Hapus acara lama di Kalender, lalu pasang lagi.</p>' : ''}`}
    </div><button class="more" data-mvedit="${m.id}" aria-label="Ubah ${esc(moveTitle(m))}">${DOTS}</button></div>`; }).join('') || '<p class="small muted" style="margin-top:4px">Catat jadwal pesawat atau kereta, lalu pasang pengingatnya.</p>'}
    ${next.filter(m => m.remind).length > 1 ? '<button class="btn" id="mvall" style="width:100%;margin-top:6px">Pasang semua pengingat</button>' : ''}</div>`;
}
function bindMoves(t, redraw) {
  const get = id => movesOf(t).find(m => m.id === id);
  document.getElementById('mvadd').onclick = () => moveSheet(t, null, redraw);
  document.querySelectorAll('[data-mvedit]').forEach(b => b.onclick = () => moveSheet(t, get(b.dataset.mvedit), redraw));
  document.querySelectorAll('[data-mvcal]').forEach(b => b.onclick = () => calSheet([get(b.dataset.mvcal)], redraw));
  const all = document.getElementById('mvall'); if (all) all.onclick = () => calSheet(movesOf(t).filter(m => m.remind && depMs(m) > Date.now()), redraw);
}
function moveSheet(t, old, redraw) {
  const n = movesOf(t).length, to = t.legs[n], prev = t.legs[n - 1], day = to ? to.from : t.end;
  const m = old || { id: uid(), kind: 'plane', no: '', from: prev?.city || '', to: to?.city || '', depDate: day, depTime: '', depZone: prev ? legZone(prev) : HERE, arrDate: day, arrTime: '', arrZone: to ? legZone(to) : HERE, remind: 60, note: '' };
  let kind = m.kind; const unit = m.remind && m.remind % 1440 === 0 ? 1440 : m.remind && m.remind % 60 === 0 ? 60 : m.remind ? 1 : 0;
  const zones = [...new Set([...ZONES.map(z => z[0]), HERE, ...t.legs.map(legZone), m.depZone, m.arrZone])];
  const zsel = (id, v) => `<select id="${id}">${zones.map(z => `<option value="${esc(z)}"${z === v ? ' selected' : ''}>${esc((ZONES.find(x => x[0] === z) || [0, zoneName(z)])[1])}</option>`).join('')}</select>`;
  const side = (k, title, place, date, time, zone, opt) => `<div class="card stack"><h3>${title}</h3><div><label for="${k}p">${k === 'd' ? 'Dari' : 'Ke'}</label><input id="${k}p" list="mvcity" maxlength="80" autocomplete="off" placeholder="Kota, bandara, atau stasiun" value="${esc(place)}"></div>
    <div class="two"><div><label for="${k}d">Tanggal</label><input id="${k}d" type="date" value="${date}"></div><div><label for="${k}t">Jam${opt}</label><input id="${k}t" type="time" value="${time}"></div></div><div><label for="${k}z">Zona waktu</label>${zsel(k + 'z', zone)}</div></div>`;
  const d = sheet(`<h2>${old ? 'Ubah jadwal' : 'Jadwal baru'}</h2>
    <div class="seg">${Object.entries(KINDS).map(([k, v]) => `<button type="button" data-kind="${k}">${v}</button>`).join('')}</div>
    <div><label for="mvno">Nomor (opsional)</label><input id="mvno" maxlength="30" autocomplete="off" placeholder="Contoh: MF 870 atau D8782" value="${esc(m.no)}"></div>
    <datalist id="mvcity">${[...new Set(t.legs.map(l => l.city))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    ${side('d', 'Berangkat', m.from, m.depDate, m.depTime, m.depZone, '')}${side('a', 'Tiba', m.to, m.arrDate, m.arrTime, m.arrZone, ' (opsional)')}
    <div class="card stack"><h3>Pengingat</h3><div class="two"><div><label for="rn">Jumlah</label><input id="rn" type="number" inputmode="numeric" min="1" max="999" value="${unit ? m.remind / unit : 1}"></div><div><label for="ru">Sebelum berangkat</label><select id="ru">${[[1, 'menit'], [60, 'jam'], [1440, 'hari'], [0, 'Tanpa pengingat']].map(([v, l]) => `<option value="${v}"${v === unit ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div></div>
    <div><label for="mvnote">Catatan (opsional)</label><input id="mvnote" maxlength="200" autocomplete="off" placeholder="Terminal, kursi, dan lainnya" value="${esc(m.note)}"></div>
    <p class="small" role="alert" style="color:#A61E1E;font-weight:600" id="mverr"></p>
    ${old ? '<button type="button" class="btn danger" data-rm>Hapus jadwal</button>' : ''}`, box => {
    const v = i => box.querySelector('#' + i).value.trim(), err = s => { box.querySelector('#mverr').textContent = s; return false; };
    const x = { ...m, kind, no: v('mvno'), from: v('dp'), to: v('ap'), depDate: v('dd'), depTime: v('dt'), depZone: v('dz'), arrDate: v('ad') || v('dd'), arrTime: v('at'), arrZone: v('az'), note: v('mvnote') };
    const u = +v('ru'), num = Math.round(+v('rn')); x.remind = u * num;
    if (!x.from || !x.to) return err('Isi kota asal dan tujuan.');
    if (!x.depDate || !x.depTime) return err('Isi tanggal dan jam berangkat.');
    if (u && !(num >= 1 && num <= 999)) return err('Isi jumlah pengingat antara 1 dan 999.');
    if (x.arrTime ? arrMs(x) <= depMs(x) : x.arrDate < x.depDate) return err('Waktu tiba harus setelah berangkat. Cek tanggal dan zona waktunya.');
    if (moveSig(x) !== moveSig(m)) delete x.seen;
    if (old) Object.assign(old, x), x.seen || delete old.seen; else movesOf(t).push(x);
    save(); redraw();
  });
  const mark = () => d.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === kind));
  d.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { kind = b.dataset.kind; mark(); }); mark();
  const dd = d.querySelector('#dd'), ad = d.querySelector('#ad'); dd.onchange = () => { if (!ad.value || ad.value < dd.value) ad.value = dd.value; };
  if (old) d.querySelector('[data-rm]').onclick = () => { if (confirm('Hapus ' + moveTitle(old) + '?' + (old.calSig ? ' Acara di Kalender perlu dihapus sendiri.' : ''))) { t.moves = t.moves.filter(x => x !== old); save(); d.close(); redraw(); } };
}
// File kalender (.ics) dengan alarm. Kalender iPhone yang membunyikan, jadi app boleh tertutup dan tanpa internet.
function icsOf(list) {
  const z = ms => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, ''), e = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const fold = l => { const out = []; let cur = '', n = 0; for (const ch of l) { const b = new TextEncoder().encode(ch).length; if (n + b > 73) { out.push(cur); cur = ' '; n = 1; } cur += ch; n += b; } return [...out, cur].join('\r\n'); };
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Trip//ID', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  list.forEach(m => {
    const s = depMs(m), a = arrMs(m), desc = ['Berangkat ' + longDay(m.depDate) + ' ' + hm(m.depTime) + ' ' + zoneName(m.depZone), m.arrTime ? 'Tiba ' + longDay(m.arrDate) + ' ' + hm(m.arrTime) + ' ' + zoneName(m.arrZone) : '', m.note].filter(Boolean).join('\n');
    L.push('BEGIN:VEVENT', 'UID:' + m.id + '@trip-app', 'DTSTAMP:' + z(Date.now()), 'DTSTART:' + z(s), 'DTEND:' + z(a || s + 3600e3), 'SUMMARY:' + e(moveTitle(m)), 'LOCATION:' + e(m.from), 'DESCRIPTION:' + e(desc));
    if (m.remind) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(moveTitle(m)), 'TRIGGER:-PT' + m.remind + 'M', 'END:VALARM');
    L.push('END:VEVENT');
  });
  return [...L, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
const calLink = ics => { let b = ''; new TextEncoder().encode(ics).forEach(x => { b += String.fromCharCode(x); }); return new URL('kalender.html', location.href.split('#')[0]).href + '#' + btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
function calSheet(list, redraw) {
  const ics = icsOf(list), link = calLink(ics), file = new File([ics], 'pengingat-trip.ics', { type: 'text/calendar' });
  // Dari ikon Home Screen, Kalender hanya bisa dibuka lewat Safari.
  const href = navigator.standalone ? 'x-safari-' + link : link, canShare = !!navigator.canShare?.({ files: [file] });
  const d = sheet(`<h2>Pasang pengingat</h2><p class="small">${list.map(m => '<b>' + esc(moveTitle(m)) + '</b><br>Alarm ' + lead(m.remind)).join('<br>')}</p>
    <p class="small muted">Alarm dibunyikan Kalender iPhone, jadi tetap berbunyi walau app ini tertutup dan tanpa internet.</p>
    <a class="btn" id="calgo" href="${esc(href)}"${navigator.standalone ? '' : ' target="_blank" rel="noopener"'}>Buka di Safari, lalu tambahkan</a>
    ${canShare ? '<button type="button" class="btn ghost" id="calshare">Cara lain: bagikan file kalender</button>' : ''}
    <p class="small">Setelah acaranya terlihat di Kalender, ketuk Sudah terpasang.</p>`, () => { list.forEach(m => { m.calSig = moveSig(m); }); save(); redraw(); });
  d.querySelector('.two .btn:not(.cancel)').textContent = 'Sudah terpasang'; d.querySelector('.cancel').textContent = 'Tutup';
  const sh = d.querySelector('#calshare'); if (sh) sh.onclick = () => navigator.share({ files: [file] }).catch(() => {});
}
// Saat app terbuka, tampilkan juga pengingat di layar.
function remindCheck() {
  if (document.querySelector('.alertbar')) return;
  const now = Date.now();
  for (const t of S.trips) for (const m of t.moves || []) {
    if (!m.remind || m.seen) continue; const s = depMs(m); if (now < s - m.remind * 60000 || now >= s) continue;
    const el = document.createElement('div'); el.className = 'alertbar'; el.setAttribute('role', 'alert');
    el.innerHTML = `<div class="grow"><b>${esc(moveTitle(m))}</b><p class="small">Berangkat ${longDay(m.depDate)}, ${hm(m.depTime)} ${esc(zoneName(m.depZone))}</p></div><button class="btn">Oke</button>`;
    el.querySelector('button').onclick = () => { m.seen = 1; save(); el.remove(); remindCheck(); };
    document.body.appendChild(el); return;
  }
}

// ---------- Catat tempat ----------
// t.logs: { id, at, zone, name, lat, lon, acc, leg, place }. Tiap catatan terhubung ke satu tempat di daftar kota (l.places).
const logsOf = t => t.logs || (t.logs = []);
const zoneNow = () => Intl.DateTimeFormat().resolvedOptions().timeZone || HERE;
const KIND_WORD = { restaurant: 'Restoran', fast_food: 'Makanan cepat saji', cafe: 'Kafe', hotel: 'Hotel', hostel: 'Penginapan', guest_house: 'Penginapan', attraction: 'Tempat wisata', viewpoint: 'Titik pemandangan', museum: 'Museum', park: 'Taman', place_of_worship: 'Tempat ibadah', temple: 'Kuil', station: 'Stasiun', aerodrome: 'Bandara', bus_stop: 'Halte', bus_station: 'Terminal bus', supermarket: 'Supermarket', mall: 'Mal', marketplace: 'Pasar', hospital: 'Rumah sakit', pharmacy: 'Apotek', bank: 'Bank', toilets: 'Toilet', peak: 'Puncak', water: 'Danau' };
const KEY_WORD = { shop: 'Toko', tourism: 'Wisata', historic: 'Bersejarah', railway: 'Kereta', highway: 'Jalan', building: 'Bangunan', place: 'Wilayah' };
function metres(a, b, c, d) { const r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r; return Math.round(Math.hypot(x, y) * 6371000); }
const far = m => m < 1000 ? m + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
// Di China dipakai gambar peta Amap (tanpa kunci, jalur tidak resmi). Di luar China OpenStreetMap.
const inChina = (lat, lon) => lat != null && gcj02(lat, lon)[0] !== lat;
// Peta Amap digeser (GCJ-02): toMap untuk menggambar, fromMap untuk membaca titik dari peta.
const toMap = (china, lat, lon) => china ? gcj02(lat, lon) : [lat, lon];
function fromMap(china, lat, lon) {
  if (!china) return [lat, lon];
  let a = lat, b = lon;
  for (let i = 0; i < 3; i++) { const [y, x] = gcj02(a, b); a += lat - y; b += lon - x; }
  return [a, b];
}
// Pilihan gambar peta: otomatis (Amap di China), atau dipaksa salah satu.
const useAmap = pts => S.peta === 'amap' || (S.peta !== 'osm' && pts.some(p => inChina(p.lat, p.lon)));
function baseMap(m, china) {
  if (china) return void L.tileLayer('https://wprd0{s}.is.autonavi.com/appmaptile?x={x}&y={y}&z={z}&lang=en&size=1&scl=1&style=7', { subdomains: '1234', maxZoom: 19, maxNativeZoom: 18, attribution: '© Amap' }).addTo(m);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
}
// Ambil GPS beberapa detik dan pakai yang paling akurat.
function locate(onStep) {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej({ code: 0 });
    let best = null, end; const stop = e => { navigator.geolocation.clearWatch(w); clearTimeout(end); best ? res(best) : rej(e || { code: 3 }); };
    const w = navigator.geolocation.watchPosition(p => { const c = p.coords; if (!best || c.accuracy < best.acc) { if (!best) { clearTimeout(end); end = setTimeout(stop, 7000); } best = { lat: c.latitude, lon: c.longitude, acc: Math.round(c.accuracy) }; onStep(best.acc); } if (best.acc <= 15) stop(); }, e => { if (e.code === 1 || !best) stop(e); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    end = setTimeout(stop, 21000);
  });
}
// Tempat di sekitar titik (data OpenStreetMap lewat Photon), terdekat dulu; jalan dan wilayah di belakang.
async function nearby(lat, lon) {
  const r = await fetch('https://photon.komoot.io/reverse?limit=15&radius=0.5&lang=en&lat=' + lat.toFixed(6) + '&lon=' + lon.toFixed(6), { signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(r.status);
  const seen = new Set(), low = x => ['highway', 'place', 'boundary'].includes(x.key) ? 1 : 0;
  return ((await r.json()).features || []).map(f => { const q = f.properties || {}, [x, y] = f.geometry.coordinates; return { name: q.name, key: q.osm_key, word: KIND_WORD[q.osm_value] || KEY_WORD[q.osm_key] || '', lat: y, lon: x, m: metres(lat, lon, y, x) }; })
    .filter(x => x.name && !seen.has(x.name) && seen.add(x.name)).sort((a, b) => low(a) - low(b) || a.m - b.m).slice(0, 8);
}
// Nama wilayah saja, untuk cadangan. Layanan ini hanya boleh dipakai untuk posisi perangkat saat ini.
async function area(lat, lon) {
  const j = await (await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=id&latitude=' + lat + '&longitude=' + lon, { signal: AbortSignal.timeout(9000) })).json();
  return j.locality || j.city || '';
}
// Peta di China daratan memakai GCJ-02 (digeser dari GPS). Rumus konversi yang umum dipakai; di luar China dibiarkan.
function gcj02(lat, lon) {
  const hkmo = lat > 22.1 && lat < 22.56 && lon > 113.52 && lon < 114.45;
  if (hkmo || lon < 73.66 || lon > 135.05 || lat < 18 || lat > 53.55) return [lat, lon];
  const P = Math.PI, a = 6378245, ee = 0.00669342162296594323, x = lon - 105, y = lat - 35, s = v => Math.sin(v * P);
  const c = (20 * s(6 * x) + 20 * s(2 * x)) * 2 / 3;
  let dy = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x)) + c + (20 * s(y) + 40 * s(y / 3)) * 2 / 3 + (160 * s(y / 12) + 320 * s(y / 30)) * 2 / 3;
  let dx = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x)) + c + (20 * s(x) + 40 * s(x / 3)) * 2 / 3 + (150 * s(x / 12) + 300 * s(x / 30)) * 2 / 3;
  const r = lat / 180 * P, m = 1 - ee * Math.sin(r) ** 2, q = Math.sqrt(m);
  dy = dy * 180 / (a * (1 - ee) / (m * q) * P); dx = dx * 180 / (a / q * Math.cos(r) * P);
  return [lat + dy, lon + dx];
}
function mapLinks(lat, lon, name) {
  const [y, x] = gcj02(lat, lon), n = encodeURIComponent(name || 'Tempat saya');
  return ['https://maps.apple.com/?ll=' + y.toFixed(6) + ',' + x.toFixed(6) + '&q=' + n,
    'https://www.google.com/maps/search/?api=1&query=' + y.toFixed(6) + '%2C' + x.toFixed(6),
    'https://uri.amap.com/marker?position=' + lon.toFixed(6) + ',' + lat.toFixed(6) + '&name=' + n + '&coordinate=wgs84&callnative=1'];
}
const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.200-7-11a7 7 0 0 1 14 0c0 4.800-7 11-7 11z"/><circle cx="12" cy="10" r="2.500"/></svg>';

// Teks "Bagikan" dari Amap: baris pertama = nama tempat, plus satu link. Link pendek tidak bisa dibaca titiknya dari app.
function parseShare(raw) {
  const s = String(raw || ''), link = (s.match(/https?:\/\/[^\s"'<>]+/) || [''])[0];
  const name = s.replace(/https?:\/\/[^\s"'<>]+/g, '\n').split(/\r?\n/).map(x => x.trim()).find(Boolean) || '';
  return { name: name.slice(0, 120), link };
}
// Tombol "Tempel dari Amap", tempel langsung di kolom nama, dan keterangan link yang tersimpan.
function shareField(d, { button, input, status, link, change }) {
  let cur = link || '';
  const show = () => { const s = d.querySelector(status); s.innerHTML = cur ? `<a href="${esc(cur)}" target="_blank" rel="noopener">Link Amap tersimpan ↗</a> <button type="button" class="link" data-unlink>Hapus link</button>` : ''; const u = s.querySelector('[data-unlink]'); if (u) u.onclick = () => { cur = ''; show(); change(); }; };
  const use = raw => {
    const got = parseShare(raw), el = d.querySelector(input);
    if (!got.name && !got.link) return false;
    if (got.name) el.value = got.name;
    if (got.link) cur = got.link;
    el.dispatchEvent(new Event('input', { bubbles: true })); show(); change(); return true;
  };
  d.querySelector(input).addEventListener('paste', ev => { const raw = ev.clipboardData?.getData('text') || ''; if (/https?:\/\//.test(raw)) { ev.preventDefault(); use(raw); } });
  d.querySelector(button).onclick = async () => {
    let raw = '';
    try { raw = await navigator.clipboard.readText(); } catch {}
    if (raw.trim()) return void use(raw);
    const p = document.createElement('dialog'); p.className = 'sheet full';
    p.innerHTML = `<header><button type="button" class="eclose" data-x aria-label="Batal">×</button><b>Tempel dari Amap</b><button type="button" class="esave" data-ok>Pakai</button></header><div class="ebody stack"><textarea rows="8" aria-label="Teks dari Amap" placeholder="Tekan lama di sini, lalu pilih Tempel"></textarea></div>`;
    document.body.appendChild(p); p.onclose = () => p.remove();
    p.querySelector('[data-x]').onclick = () => p.close();
    p.querySelector('[data-ok]').onclick = () => { use(p.querySelector('textarea').value); p.close(); };
    p.showModal();
  };
  show();
  return () => cur;
}
// Pilih titik di peta: geser peta sampai pin tepat, tanpa perlu berada di sana.
function pickPoint(start, done) {
  if (!window.L) return alert('Peta butuh internet.');
  const d = document.createElement('dialog'); d.className = 'sheet full';
  d.innerHTML = `<header><button type="button" class="eclose" data-x aria-label="Batal">×</button><b>Pilih di peta</b><button type="button" class="esave" data-ok>Pakai</button></header>
    <div class="ebody stack"><p class="small muted">Geser dan perbesar peta sampai pin tepat di tempatnya.</p><div class="pinmap pick"><div class="pkmap"></div><span class="pin">${PIN}</span></div></div>`;
  document.body.appendChild(d); d.showModal();
  const china = useAmap([start]), m = L.map(d.querySelector('.pkmap'), { zoomControl: true, attributionControl: true }).setView(toMap(china, start.lat, start.lon), start.zoom || 16);
  baseMap(m, china); setTimeout(() => m._container?.isConnected && m.invalidateSize(), 50);
  d.onclose = () => { m.remove(); d.remove(); };
  d.querySelector('[data-x]').onclick = () => d.close();
  d.querySelector('[data-ok]').onclick = () => { const c = m.getCenter(); const [lat, lon] = fromMap(china, c.lat, c.lng); d.close(); done(lat, lon); };
}

const newLog = extra => ({ id: uid(), at: Date.now(), zone: zoneNow(), name: '', lat: null, lon: null, acc: null, place: '', ...extra });
const catatManual = (t, redraw) => logSheet(t, newLog({ leg: (legToday(t) || t.legs[0])?.id || '' }), true, redraw);
let locating = false;
async function catatHere(t, redraw) {
  if (locating) return;
  locating = true;
  const from = location.hash, at = Date.now(), toast = document.createElement('div');
  toast.className = 'toast'; toast.setAttribute('role', 'status'); toast.textContent = 'Mencari posisi…'; document.body.appendChild(toast);
  let g = null, why = '';
  try { g = await locate(acc => { toast.textContent = 'Akurasi sementara ±' + acc + ' m…'; }); }
  catch (e) { why = e.code === 1 ? 'Izin lokasi belum aktif. Buka Pengaturan iPhone → Privasi & Keamanan → Layanan Lokasi → Situs Web Safari, pilih "Saat Digunakan".' : 'Posisi belum didapat. Coba di tempat terbuka.'; }
  toast.remove(); locating = false;
  if (location.hash !== from) return;
  const near = g && [...t.legs].sort((a, b) => metres(g.lat, g.lon, a.lat, a.lon) - metres(g.lat, g.lon, b.lat, b.lon))[0];
  logSheet(t, newLog({ at, lat: g?.lat ?? null, lon: g?.lon ?? null, acc: g?.acc ?? null, leg: (legToday(t) || near || t.legs[0])?.id || '' }), true, redraw, why);
}
function logSheet(t, x, isNew, redraw, why = '') {
  const old = { ...x }; let { lat, lon, acc } = x, typed = !isNew, picked = false, run = 0, view = null, china = false, wait;
  const wall = new Intl.DateTimeFormat('sv-SE', { timeZone: x.zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(x.at).split(' ');
  const d = sheet(`
    <div class="ephotos"><div class="thumbs edit" id="lgph"></div><label class="eadd"><b>+</b>Foto<input type="file" id="lgfile" accept="image/*" multiple hidden></label></div>
    ${why ? `<p class="small" style="color:#A61E1E;font-weight:600">${esc(why)} Anda tetap bisa menulis nama tempatnya.</p>` : ''}
    <div><label for="lgn">Nama tempat</label><input id="lgn" maxlength="120" autocomplete="off" placeholder="Tulis nama tempat" value="${esc(x.name)}"></div>
    <button type="button" class="btn ghost" id="lgpaste">⧉ Tempel dari Amap</button><p class="small muted" id="lglink" role="status"></p>
    ${lat == null ? '<button type="button" class="btn ghost" id="lgaddpin">+ Pasang pin di peta</button>' : ''}<div id="lgmapbox"${lat == null ? ' hidden' : ''}><div class="pinmap"><div id="lgmap"></div><span class="pin">${PIN}</span></div><p class="note" id="lgacc"></p>
    <div><label for="lgsrc">Gambar peta di app</label><select id="lgsrc"><option value="auto">Otomatis (Amap di China)</option><option value="amap">Amap</option><option value="osm">OpenStreetMap</option></select></div>
    <label style="margin:0">Buka titik ini di</label>
    <div class="three"><a class="btn ghost" id="lggoogle" target="_blank" rel="noopener">Google ↗</a><a class="btn ghost" id="lgapple" target="_blank" rel="noopener">Apple ↗</a><a class="btn ghost" id="lgamap" target="_blank" rel="noopener">Amap ↗</a></div>
    <div><div class="between" style="align-items:center"><label style="margin:0">Tempat di sekitar pin</label><button type="button" class="btn ghost" style="padding:0 12px" id="lgfind">Cari lagi</button></div><div class="results" id="lgres" role="status"></div></div></div>
    <div><label for="lgk">Keterangan</label><textarea id="lgk" rows="3" maxlength="1000" placeholder="Tempat apa ini?">${esc(x.desc || '')}</textarea></div>
    <div class="two"><div><label for="lgd">Tanggal</label><input id="lgd" type="date" value="${wall[0]}"></div><div><label for="lgt">Jam</label><input id="lgt" type="time" value="${wall[1]}"></div></div>
    <div><label for="lgl">Kota</label><select id="lgl">${t.legs.map(l => `<option value="${l.id}"${l.id === x.leg ? ' selected' : ''}>${esc(legName(t, l))}</option>`).join('')}<option value=""${t.legs.some(l => l.id === x.leg) ? '' : ' selected'}>Tanpa kota</option></select></div>
    <div id="lgpbox"><label for="lgp">Masukkan ke daftar tempat</label><select id="lgp"></select></div>
    ${isNew ? '' : '<button type="button" class="btn ghost" data-note>Pindahkan ke Notes</button><button type="button" class="btn danger" data-rm>Hapus catatan</button>'}`, box => {
    const v = i => box.querySelector('#' + i).value.trim(), name = v('lgn'); if (!name) { box.querySelector('#lgn').focus(); return false; }
    if (!v('lgd') || !v('lgt')) return false;
    const same = v('lgd') === wall[0] && v('lgt') === wall[1], leg = t.legs.find(l => l.id === v('lgl')), want = leg ? v('lgp') : '';
    if (pics.busy()) { alert('Foto masih diproses. Tunggu sebentar.'); return false; }
    detach(t, old, want);
    Object.assign(x, { desc: v('lgk'), photos: pics.commit(redraw) });
    Object.assign(x, { link: share(), name, lat, lon, acc, at: same ? x.at : zoned(v('lgd'), v('lgt'), x.zone), leg: leg?.id || '', place: '' });
    if (leg) {
      let q = leg.places.find(y => y.id === want);
      if (!q) { q = { id: uid(), name, made: x.id }; leg.places.push(q); }
      if (q.made === x.id) q.name = name;
      Object.assign(q, { done: true, doneAt: x.at, zone: x.zone }); if (lat != null) Object.assign(q, { lat, lon });
      x.place = q.id;
    }
    if (isNew) logsOf(t).push(x); save(); redraw();
  }, isNew ? 'Catat tempat' : 'Ubah catatan');
  const $s = s => d.querySelector(s), nameIn = $s('#lgn');
  const pics = photoPicker(d, x.photos, '#lgph', '#lgfile');
  const share = shareField(d, { button: '#lgpaste', input: '#lgn', status: '#lglink', link: x.link, change: () => {} });
  nameIn.oninput = () => { typed = !!nameIn.value.trim(); };
  const places = () => { const l = t.legs.find(y => y.id === $s('#lgl').value); $s('#lgpbox').hidden = !l; $s('#lgp').innerHTML = `<option value="">+ Tempat baru dengan nama di atas</option>` + (l ? l.places.map(q => `<option value="${q.id}"${q.id === x.place ? ' selected' : ''}>${esc(q.name)}${q.done ? ' ✓' : ''}</option>`).join('') : ''); };
  places(); $s('#lgl').onchange = places;
  $s('#lgp').onchange = e => { const q = t.legs.flatMap(l => l.places).find(y => y.id === e.target.value); if (q) { nameIn.value = q.name; typed = true; } };
  if (!isNew) $s('[data-note]').onclick = () => {
    if (pics.busy()) return alert('Foto masih diproses. Tunggu sebentar.');
    if (!confirm('Pindahkan ke Notes? Titik peta dan tanggalnya tidak ditampilkan lagi.')) return;
    const desc = $s('#lgk').value.trim();
    const e = { id: uid(), made: x.at, date: dayKey(x.at, x.zone), time: '', zone: x.zone, title: nameIn.value.trim() || x.name, text: desc, tags: hashIn(desc), photos: pics.commit(redraw), place: '', lat: null, lon: null, link: x.link };
    detach(t, old, ''); t.logs = t.logs.filter(y => y !== x); diaryOf(t).push(e); save(); d.close(); redraw();
    diarySheet(t, e, redraw); // langsung bisa diberi hashtag
  };
  if (!isNew) $s('[data-rm]').onclick = () => { if (confirm('Hapus catatan ' + x.name + '?')) { detach(t, x, ''); t.logs = t.logs.filter(y => y !== x); dropPhotos([old]); save(); d.close(); redraw(); } };
  const accText = () => { $s('#lgacc').textContent = picked ? 'Pin sudah digeser. Geser peta lagi kalau belum tepat.' : (acc == null ? '' : 'Akurasi GPS ±' + acc + ' m. ') + 'Geser peta sampai pin tepat di tempatnya.'; };
  const startMap = () => {
  $s('#lgmapbox').hidden = false;
  accText();
  // Tautan dibuat saat diketuk/disentuh supaya mengikuti pin dan nama terbaru.
  const links = () => { const [ap, go_, am] = mapLinks(lat, lon, nameIn.value.trim()); $s('#lggoogle').href = go_; $s('#lgapple').href = ap; $s('#lgamap').href = am; };
  links(); ['#lgapple', '#lggoogle', '#lgamap'].forEach(s => ['pointerdown', 'click'].forEach(ev => $s(s).addEventListener(ev, links)));
  const find = async first => {
    const me = ++run, res = $s('#lgres'); res.innerHTML = '<p class="small muted">Mencari nama tempat…</p>';
    const [a, b] = await Promise.allSettled([nearby(lat, lon), first ? area(lat, lon) : Promise.reject()]);
    if (me !== run || !d.isConnected) return;
    const got = a.value || [], zone = b.value || '';
    if (!typed) nameIn.value = got[0] && got[0].m <= Math.max(150, acc || 0) ? got[0].name : zone;
    res.innerHTML = got.map((c, i) => `<button type="button" data-c="${i}">${esc(c.name)}<span class="muted small"> · ${c.word ? c.word + ' · ' : ''}${far(c.m)}</span></button>`).join('') + (zone ? `<button type="button" data-z>${esc(zone)}<span class="muted small"> · Wilayah</span></button>` : '')
      || `<p class="small muted">${a.status === 'rejected' ? 'Nama tempat belum bisa diambil (internet?). Posisi tetap tersimpan. Tulis namanya sendiri, atau buka catatan ini nanti dan ketuk Cari lagi.' : 'Tidak ada tempat bernama di dekat sini. Tulis namanya sendiri.'}</p>`;
    res.querySelectorAll('[data-c]').forEach(k => k.onclick = () => { const c = got[+k.dataset.c]; nameIn.value = c.name; typed = true; lat = c.lat; lon = c.lon; picked = true; accText(); view?.setView(toMap(china, lat, lon), view.getZoom()); });
    const z = res.querySelector('[data-z]'); if (z) z.onclick = () => { nameIn.value = zone; typed = true; };
  };
  $s('#lgfind').onclick = () => find(false);
  if (window.L) {
    china = useAmap([{ lat, lon }]);
    view = L.map('lgmap', { zoomControl: true, attributionControl: true }).setView(toMap(china, lat, lon), 17); baseMap(view, china); setTimeout(() => view?.invalidateSize(), 50);
    const bindDrag = () => view.on('dragend', () => { const c = view.getCenter(); [lat, lon] = fromMap(china, c.lat, c.lng); picked = true; accText(); clearTimeout(wait); wait = setTimeout(() => find(false), 700); });
    bindDrag();
    // Ganti gambar peta: bangun ulang peta di titik yang sama.
    $s('#lgsrc').value = S.peta || 'auto';
    $s('#lgsrc').onchange = e => {
      S.peta = e.target.value; save(); china = useAmap([{ lat, lon }]); view.remove();
      view = L.map('lgmap', { zoomControl: true, attributionControl: true }).setView(toMap(china, lat, lon), 17); baseMap(view, china); bindDrag();
    };
    d.addEventListener('close', () => { clearTimeout(wait); view.remove(); view = null; });
  }
  if (isNew && acc != null) find(true); else $s('#lgres').innerHTML = '<p class="small muted">Ketuk Cari lagi untuk melihat nama tempat di sekitar pin.</p>';
  };
  if (lat != null) return startMap();
  $s('#lgaddpin').onclick = e => {
    const l = t.legs.find(y => y.id === $s('#lgl').value) || legToday(t) || t.legs[0];
    if (!l) return alert('Tambahkan kota di Trip dulu.');
    lat = l.lat; lon = l.lon; picked = true; e.target.remove(); startMap();
  };
}
// Lepas catatan dari tempat lama. Tempat yang dibuat oleh catatan ini ikut dihapus.
function detach(t, x, keep) {
  if (!x.place || x.place === keep) return;
  const l = t.legs.find(y => y.places.some(q => q.id === x.place)); if (!l) return;
  const q = l.places.find(y => y.id === x.place), other = logsOf(t).some(y => y.id !== x.id && y.place === q.id);
  if (other) return;
  if (q.made === x.id) l.places = l.places.filter(y => y !== q); else Object.assign(q, { done: false, doneAt: null });
}

// ---------- Foto ----------
// Foto disimpan di IndexedDB (localStorage terlalu kecil). Di data trip hanya nomor fotonya (x.photos).
let photoDb;
const openPhotos = () => photoDb || (photoDb = new Promise((res, rej) => { const q = indexedDB.open('trip-foto', 1); q.onupgradeneeded = () => q.result.createObjectStore('foto'); q.onsuccess = () => res(q.result); q.onerror = () => { photoDb = null; rej(q.error); }; }));
async function photoTx(mode, run) {
  const db = await openPhotos();
  return new Promise((res, rej) => { const tx = db.transaction('foto', mode), q = run(tx.objectStore('foto')); tx.oncomplete = () => res(q?.result); tx.onerror = tx.onabort = () => rej(tx.error); });
}
const getPhoto = id => photoTx('readonly', s => s.get(id));
const putPhoto = (id, data) => photoTx('readwrite', s => s.put(data, id));
const dropPhotos = logs => { const ids = logs.flatMap(x => x.photos || []); if (ids.length) photoTx('readwrite', s => { ids.forEach(i => s.delete(i)); }).catch(() => {}); };
// Perkecil ke sisi terpanjang 1600 px supaya hemat tempat.
function shrink(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.8)); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('foto')); };
    img.src = url;
  });
}
// Isi semua <img data-photo> di dalam root.
const showPhotos = root => root.querySelectorAll('img[data-photo]').forEach(i => getPhoto(i.dataset.photo).then(d => { if (d) i.src = d; else i.remove(); }).catch(() => i.remove()));
const extras = logs => { const desc = logs.map(x => x.desc).filter(Boolean).join(' · '), ids = logs.flatMap(x => x.photos || []);
  return (desc ? `<span class="small ldesc">${esc(desc)}</span>` : '') + (ids.length ? `<span class="thumbs">${ids.map(i => `<img data-photo="${esc(i)}" alt="Foto">`).join('')}</span>` : ''); };

// Pilih, pratinjau, dan hapus foto di dalam lembar isian. commit() menyimpan dan mengembalikan daftar nomor foto.
function photoPicker(d, old = [], boxSel, fileSel) {
  let photos = old.map(id => ({ id })), busy = false;
  const box = d.querySelector(boxSel);
  const draw = () => {
    box.innerHTML = photos.map((p, i) => `<span><img ${p.data ? `src="${p.data}"` : `data-photo="${esc(p.id)}"`} alt="Foto ${i + 1}"><button type="button" data-del="${i}" aria-label="Hapus foto ${i + 1}">×</button>${i ? `<button type="button" class="setcover" data-cover="${i}">Jadikan sampul</button>` : '<em class="iscover">✓ Sampul</em>'}</span>`).join('');
    showPhotos(box);
    box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { photos.splice(+b.dataset.del, 1); draw(); });
    // Sampul = foto pertama.
    box.querySelectorAll('[data-cover]').forEach(b => b.onclick = () => { photos.unshift(...photos.splice(+b.dataset.cover, 1)); draw(); box.parentElement.scrollLeft = 0; });
  };
  draw();
  d.querySelector(fileSel).onchange = async e => {
    const files = [...e.target.files]; e.target.value = ''; busy = true;
    for (const f of files) { try { photos.push({ id: uid() + uid(), data: await shrink(f) }); draw(); } catch { alert('Foto ' + f.name + ' tidak bisa dibuka.'); } }
    busy = false; navigator.storage?.persist?.();
  };
  return {
    busy: () => busy,
    commit(after) {
      const kept = photos.map(p => p.id);
      dropPhotos([{ photos: old.filter(i => !kept.includes(i)) }]);
      photos.filter(p => p.data).forEach(p => putPhoto(p.id, p.data).catch(() => alert('Foto gagal disimpan. Ruang HP mungkin penuh.')).then(after));
      return kept;
    },
  };
}

// ---------- Diary ----------
const diaryOf = t => t.diary || (t.diary = []);
const allLogs = t => [...(t.logs || []), ...(t.diary || [])]; // semua yang punya foto
// Note = tulisan tanpa lokasi. Di dalam Trip ditaruh paling bawah timeline; tanpa Trip masuk My Notes (S.notes).
const notesOf = () => S.notes || (S.notes = []);
const isNote = e => !e.place && e.lat == null;
const tagsIn = s => [...new Set((s.match(/[\p{L}\p{N}_]+/gu) || []).map(x => x.toLowerCase()))];
const dropEntry = (t, e) => { if (t) t.diary = diaryOf(t).filter(x => x !== e); else S.notes = notesOf().filter(x => x !== e); };
function diarySheet(t, entry, redraw) {
  const nowTime = new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  const e = entry || { id: uid(), made: Date.now(), date: iso(today0()), time: nowTime, zone: zoneNow(), title: '', text: '', tags: [], photos: [] };
  let lat = e.lat ?? null, lon = e.lon ?? null, dirty = false;
  const trips = [...upcoming(), ...finished()];
  const d = document.createElement('dialog'); d.className = 'editor';
  d.innerHTML = `<form>
    <header><button type="button" class="eclose" aria-label="Batal">×</button><b>${entry ? 'Ubah tulisan' : 'Tulisan baru'}</b><button class="esave">Simpan</button></header>
    <div class="ebody">
      <div class="ephotos"><div class="thumbs edit" id="dph"></div><label class="eadd"><b>+</b>Foto<input type="file" id="dfile" accept="image/*" multiple hidden></label></div>
      <input id="dj" class="etitle" maxlength="120" autocomplete="off" placeholder="Judul" aria-label="Judul" value="${esc(e.title)}">
      <textarea id="di" class="etext" rows="6" maxlength="10000" placeholder="Ceritakan perjalananmu…" aria-label="Cerita">${esc(e.text)}</textarea>
      <div class="erows">
        <div class="erow"><i>▦</i><input id="dd" type="date" value="${e.date}" aria-label="Tanggal"><input id="dtm" type="time" value="${e.time || ''}" aria-label="Jam"></div>
        <div class="erow"><i>⌖</i><input id="dpl" maxlength="120" autocomplete="off" placeholder="Lokasi" aria-label="Lokasi" value="${esc(e.place || '')}"><button type="button" id="dgps">Posisi saya</button></div>
        <div class="pills"><button type="button" id="dpaste">⧉ Tempel dari Amap</button><button type="button" id="dpick">⌖ Pilih di peta</button></div>
        <p class="small muted" id="dlink" role="status"></p><p class="small muted" id="dpin" role="status"></p>
        <div class="erow"><i>#</i><input id="dh" autocomplete="off" autocapitalize="none" placeholder="kuliner anak belanja" aria-label="Hashtag" value="${esc(e.tags.map(g => '#' + g).join(' '))}"></div>
        <div class="erow"><i>▤</i><select id="dt" aria-label="Trip">${trips.map(x => `<option value="${esc(x.id)}"${x.id === t?.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}<option value=""${t ? '' : ' selected'}>Tanpa Trip (My Notes)</option></select></div>
        <p class="small muted" id="dnote"></p>
      </div>
      ${entry && !isNote(entry) ? '<button type="button" class="btn ghost" data-note>Pindahkan ke Notes</button>' : ''}
      ${entry ? '<button type="button" class="btn danger" data-rm>Hapus tulisan</button>' : ''}
    </div></form>`;
  document.body.appendChild(d); d.onclose = () => d.remove();
  const $s = s => d.querySelector(s), v = i => $s('#' + i).value.trim(), text = $s('#di');
  const pics = photoPicker(d, e.photos, '#dph', '#dfile');
  const fit = () => { text.style.height = 'auto'; text.style.height = text.scrollHeight + 4 + 'px'; };
  const noteText = () => { $s('#dnote').textContent = v('dpl') || lat != null ? '' : 'Tanpa lokasi: disimpan sebagai Note, tanggal tidak ditampilkan.'; };
  const pinText = () => { noteText(); $s('#dpin').innerHTML = lat == null ? '' : 'Titik peta tersimpan. <button type="button" class="link" id="dunpin">Hapus titik</button>'; const u = $s('#dunpin'); if (u) u.onclick = () => { lat = lon = null; dirty = true; pinText(); }; };
  d.querySelector('form').addEventListener('input', () => { dirty = true; noteText(); });
  $s('#dfile').addEventListener('change', () => { dirty = true; });
  $s('#dph').addEventListener('click', ev => { if (ev.target.closest('[data-del]')) dirty = true; }, true);
  text.addEventListener('input', fit);
  const share = shareField(d, { button: '#dpaste', input: '#dpl', status: '#dlink', link: e.link, change: () => { dirty = true; } });
  $s('#dpick').onclick = () => {
    const to = trips.find(x => x.id === v('dt')) || currentTrip(), day = v('dd') || e.date;
    const leg = to && (to.legs.find(l => day >= l.from && day < l.to) || legToday(to) || to.legs[0]);
    if (lat == null && !leg) return alert('Tambahkan kota di Trip dulu.');
    pickPoint(lat != null ? { lat, lon } : { lat: leg.lat, lon: leg.lon, zoom: 13 }, (a, b) => { lat = a; lon = b; dirty = true; pinText(); });
  };
  $s('#dgps').onclick = async ev => {
    const b = ev.currentTarget; b.disabled = true; b.textContent = 'Mencari…';
    try {
      const g = await locate(() => {}); lat = g.lat; lon = g.lon; dirty = true; pinText();
      if (!v('dpl')) { const near = await nearby(lat, lon).catch(() => []); if (!v('dpl') && near[0]) $s('#dpl').value = near[0].name; noteText(); }
    } catch { $s('#dpin').textContent = 'Posisi belum didapat. Cek izin lokasi, atau tulis nama tempatnya.'; }
    b.disabled = false; b.textContent = 'Posisi saya';
  };
  const close = () => { if (!dirty || confirm('Buang tulisan yang belum disimpan?')) d.close(); };
  $s('.eclose').onclick = close;
  d.addEventListener('cancel', ev => { if (ev.target !== d) return; ev.preventDefault(); close(); }); // batal pilih foto juga memicu 'cancel'
  d.querySelector('form').onsubmit = ev => {
    ev.preventDefault();
    if (pics.busy()) return alert('Foto masih diproses. Tunggu sebentar.');
    if (!v('dj') && !v('di') && !v('dpl') && !$s('#dph').children.length) return $s('#dj').focus();
    const to = trips.find(x => x.id === v('dt'));
    Object.assign(e, { title: v('dj') || (v('di') ? '' : v('dpl')), date: v('dd') || e.date, time: v('dtm'), zone: e.zone || zoneNow(), place: v('dpl'), link: share(), lat, lon, text: v('di'), tags: [...new Set([...tagsIn(v('dh')), ...hashIn(v('di'))])], photos: pics.commit(redraw) });
    // Tulisan bisa dipindah antar Trip atau ke My Notes.
    const dest = to ? diaryOf(to) : notesOf();
    if (!dest.includes(e)) { if (entry) dropEntry(t, e); dest.push(e); }
    save(); d.close(); redraw();
  };
  const toNote = $s('[data-note]');
  if (toNote) toNote.onclick = () => {
    if (!confirm('Pindahkan ke Notes? Lokasi dan tanggalnya tidak ditampilkan lagi.')) return;
    $s('#dpl').value = ''; lat = lon = null; dirty = true; pinText(); toNote.remove(); $s('#dh').focus();
    $s('#dnote').textContent = 'Akan masuk Notes. Tambahkan hashtag bila perlu, lalu ketuk Simpan.';
  };
  if (entry) $s('[data-rm]').onclick = () => { if (!confirm('Hapus tulisan ' + (e.title || 'ini') + '?')) return; dropEntry(t, e); dropPhotos([e]); save(); d.close(); redraw(); };
  d.showModal(); pinText(); fit();
  // Seperti Journi: tulisan baru mulai dari memilih foto. Kalau dibatalkan, langsung menulis.
  if (!entry) $s('#dfile').click();
}

// ---------- Lihat foto penuh ----------
// Cubit untuk memperbesar, geser untuk berpindah bagian, ketuk dua kali untuk perbesar/kembali.
function viewPhotos(srcs, at) {
  const d = document.createElement('dialog'); d.className = 'viewer';
  d.innerHTML = `<img alt="Foto ukuran penuh" draggable="false"><button type="button" class="vclose" aria-label="Tutup">×</button>${srcs.length > 1 ? '<button type="button" class="vprev" aria-label="Foto sebelumnya">‹</button><button type="button" class="vnext" aria-label="Foto berikutnya">›</button>' : ''}`;
  document.body.appendChild(d); d.onclose = () => d.remove();
  const img = d.querySelector('img'), pts = new Map(); let k = 1, x = 0, y = 0, tap = 0, moved = 0;
  const paint = () => { if (k <= 1) { k = 1; x = y = 0; } const mx = innerWidth * (k - 1) / 2, my = innerHeight * (k - 1) / 2; x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); img.style.transform = `translate(${x}px,${y}px) scale(${k})`; };
  const show = i => { at = (i + srcs.length) % srcs.length; img.src = srcs[at]; k = 1; paint(); };
  // Perbesar dengan titik (px, py) di layar tetap di bawah jari.
  const zoom = (to, px, py) => { to = Math.max(1, Math.min(6, to)); const cx = px - innerWidth / 2, cy = py - innerHeight / 2; x = cx - (cx - x) * to / k; y = cy - (cy - y) * to / k; k = to; paint(); };
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  img.onpointerdown = e => { img.setPointerCapture(e.pointerId); if (!pts.size) moved = 0; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  img.onpointermove = e => {
    const p = pts.get(e.pointerId); if (!p) return;
    const before = pts.size === 2 && two(), dx = e.clientX - p.x, dy = e.clientY - p.y;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved += Math.abs(dx) + Math.abs(dy);
    if (before) { const now = two(); x += now.x - before.x; y += now.y - before.y; zoom(k * now.d / (before.d || 1), now.x, now.y); moved += 99; }
    else if (pts.size === 1 && k > 1) { x += dx; y += dy; paint(); }
  };
  img.onpointerup = img.onpointercancel = e => {
    pts.delete(e.pointerId);
    if (pts.size || moved > 10 || e.type === 'pointercancel') return;
    if (Date.now() - tap < 300) { zoom(k > 1 ? 1 : 3, e.clientX, e.clientY); tap = 0; } else tap = Date.now();
  };
  d.querySelector('.vclose').onclick = () => d.close();
  if (srcs.length > 1) { d.querySelector('.vprev').onclick = () => show(at - 1); d.querySelector('.vnext').onclick = () => show(at + 1); }
  show(at); d.showModal();
}
// Ketuk foto kecil di mana saja untuk membukanya, tanpa ikut membuka catatannya.
document.addEventListener('click', e => {
  const i = e.target.closest?.('.thumbs img'); if (!i || !i.src) return;
  e.preventDefault(); e.stopPropagation();
  const all = [...i.closest('.thumbs').querySelectorAll('img')].filter(n => n.src);
  viewPhotos(all.map(n => n.src), all.indexOf(i));
}, true);

// ---------- Menu baca ----------
function readSheet({ title, meta, text, tags = [], photos = [], point, link, onEdit }) {
  const d = document.createElement('dialog'); d.className = 'sheet full read';
  d.innerHTML = `<header><button type="button" class="eclose" data-x aria-label="Tutup">×</button><b></b><button type="button" class="esave" data-edit-this>Edit</button></header>
    <div class="ebody stack">${photos.length ? `<div class="thumbs gallery">${photos.map((i, n) => `<img data-photo="${esc(i)}" alt="${n ? 'Foto' : 'Foto sampul'}">`).join('')}</div>` : ''}
    <p class="small muted">${esc(meta)}</p><h2>${esc(title)}</h2>
    ${text ? `<p class="rtext">${esc(text)}</p>` : ''}${tags.length ? `<p class="small dtags">${tags.map(g => '#' + esc(g)).join(' ')}</p>` : ''}
    ${link ? `<a class="btn ghost" href="${esc(link)}" target="_blank" rel="noopener">Buka link Amap ↗</a>` : ''}
    ${point ? `<div class="mapwrap"><div class="minimap" id="rmap"></div><a class="maplink" href="${mapLinks(point.lat, point.lon, title)[inChina(point.lat, point.lon) ? 2 : 0]}" target="_blank" rel="noopener" aria-label="Buka peta ${esc(title)}"><span>Buka di ${inChina(point.lat, point.lon) ? 'Amap' : 'Apple Maps'} ↗</span></a></div><div class="three">${mapLinks(point.lat, point.lon, title).map((u, i) => `<a class="btn ghost" href="${u}" target="_blank" rel="noopener">${['Apple', 'Google', 'Amap'][i]} ↗</a>`).join('')}</div>` : ''}</div>`;
  document.body.appendChild(d); d.onclose = () => d.remove();
  d.querySelector('[data-x]').onclick = () => d.close();
  d.querySelector('[data-edit-this]').onclick = () => { d.close(); onEdit(); };
  d.showModal(); d.scrollTop = 0; showPhotos(d);
  if (!point) return;
  const box = d.querySelector('#rmap');
  if (!window.L) return void (box.innerHTML = '<p class="small muted" style="padding:16px">Peta butuh internet.</p>');
  // Peta diam (tidak bisa digeser) supaya menu baca tetap mudah di-scroll.
  const china = useAmap([point]), at = toMap(china, point.lat, point.lon);
  const m = L.map(box, { zoomControl: false, dragging: false, touchZoom: false, doubleClickZoom: false, scrollWheelZoom: false, boxZoom: false, keyboard: false, tap: false }).setView(at, 16);
  baseMap(m, china);
  L.circleMarker(at, { radius: 9, color: '#fff', weight: 3, fillColor: '#B8400C', fillOpacity: 1, interactive: false }).addTo(m);
  setTimeout(() => m._container?.isConnected && m.invalidateSize(), 50);
  d.addEventListener('close', () => m.remove());
}
const readLog = (t, x, redraw) => { const l = t.legs.find(y => y.id === x.leg); readSheet({ title: x.name, meta: stamp(x.at, x.zone) + ' · ' + (l ? l.city : 'Tanpa kota'), text: x.desc, photos: x.photos, link: x.link, point: x.lat == null ? null : { lat: x.lat, lon: x.lon }, onEdit: () => logSheet(t, x, false, redraw) }); };
const readDiary = (t, e, redraw) => readSheet({ title: e.title || 'Tanpa judul', meta: isNote(e) ? (t ? 'Notes · ' + t.name : 'My Notes') : fmt(e.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (e.time ? ', ' + hm(e.time) : '') + ' · ' + (e.place || t?.name || 'My Notes'), link: e.link, point: e.lat == null ? null : { lat: e.lat, lon: e.lon }, text: e.text, tags: e.tags, photos: e.photos, onEdit: () => diarySheet(t, e, redraw) });

// ---------- Momen: catatan tempat, diary, dan tempat yang dicentang ----------
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
const DOTS_BTN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" style="stroke-width:3.5"/></svg>';
const FIND = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/></svg>';
const dayKey = (ms, zone) => new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
const hashIn = s => tagsIn((String(s).match(/#[\p{L}\p{N}_]+/gu) || []).join(' '));
function momentsOf(t) {
  const city = id => t.legs.find(l => l.id === id)?.city || '', logs = t.logs || [], linked = new Set(logs.map(x => x.place));
  return [
    ...logs.map(x => ({ kind: 'log', id: x.id, x, date: dayKey(x.at, x.zone), at: x.at, zone: x.zone, title: x.name, text: x.desc || '', tags: hashIn(x.desc || ''), photos: x.photos || [], where: city(x.leg), lat: x.lat, lon: x.lon })),
    ...(t.diary || []).map(e => ({ kind: 'diary', id: e.id, x: e, date: e.date, at: e.time ? zoned(e.date, e.time, e.zone) : e.made, timed: !!e.time && !isNote(e), zone: e.zone, title: e.title || 'Tanpa judul', text: e.text, tags: e.tags, photos: e.photos || [], note: isNote(e), where: isNote(e) ? '' : e.place || 'Diary', lat: e.lat ?? null, lon: e.lon ?? null })),
    ...t.legs.flatMap(l => l.places.filter(p => p.done && !linked.has(p.id)).map(p => ({ kind: 'place', id: p.id, date: p.doneAt ? dayKey(p.doneAt, p.zone || zoneNow()) : l.from, at: p.doneAt || 0, zone: p.zone, title: p.name, text: '', tags: [], photos: [], where: l.city, lat: p.lat ?? l.lat, lon: p.lon ?? l.lon }))),
  ].sort((a, b) => !!a.note - !!b.note || (a.note ? a.x.made - b.x.made : a.date.localeCompare(b.date) || a.at - b.at));
}
const openMoment = (t, m, redraw) => m.kind === 'log' ? readLog(t, m.x, redraw) : m.kind === 'diary' ? readDiary(t, m.x, redraw) : placeSheet(t, m.id, redraw);
const hourOf = m => m.at && (m.kind !== 'diary' || m.timed) ? new Date(m.at).toLocaleTimeString('id-ID', { timeZone: m.zone, hour: '2-digit', minute: '2-digit' }) : '';
function partOfDay(m) {
  const h = hourOf(m); if (!h) return '';
  const n = +h.slice(0, 2); return n < 4 ? ' malam' : n < 11 ? ' pagi' : n < 15 ? ' siang' : n < 19 ? ' sore' : ' malam';
}
const dayTitle = m => fmt(m.date, { weekday: 'long' }) + partOfDay(m) + ', ' + fmt(m.date);

// Foto dimuat saat hampir terlihat, supaya memori HP tidak penuh.
const seePhoto = window.IntersectionObserver && new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { seePhoto.unobserve(e.target); loadPhoto(e.target); } }), { rootMargin: '700px' });
const loadPhoto = i => getPhoto(i.dataset.lazy).then(d => { if (d) i.src = d; }).catch(() => {});
function lazyPhotos(root) { seePhoto?.disconnect(); root.querySelectorAll('img[data-lazy]').forEach(i => seePhoto ? seePhoto.observe(i) : loadPhoto(i)); }
const coverId = t => { const all = momentsOf(t).flatMap(m => m.photos); return t.cover && (t.coverOwn || all.includes(t.cover)) ? t.cover : all[0]; };
const coverImg = t => { const id = coverId(t); return id ? `<img data-lazy="${esc(id)}" alt="">` : '<span class="nophoto"></span>'; };

// ---------- Menu bawah, menu titik tiga, tombol + ----------
const currentTrip = () => {
  const id = location.hash.split('/')[2], up = upcoming();
  return S.trips.find(x => x.id === id) || up.find(x => phaseOf(x) === 'during') || up[0] || finished()[0];
};
function navbar(page) {
  const nav = document.getElementById('navbar'), t = currentTrip(), on = { sampul: 'trip', peta: 'peta' }[page];
  nav.innerHTML = `<div class="segnav">${[['trip', 'Timeline'], ['peta', 'Peta']].map(([k, v]) => `<a href="${t ? '#/' + k + '/' + t.id : '#/edit/new'}"${k === on ? ' class="on" aria-current="page"' : ''}>${v}</a>`).join('')}<button type="button" class="go">⌖ Catat tempat sekarang</button></div><button type="button" class="fab" aria-label="Semua menu">+</button>`;
  // Di halaman ubah trip, pindah halaman membuang isian yang belum disimpan.
  const leave = () => page !== 'edit' && !location.hash.startsWith('#/edit') || confirm('Perubahan Trip belum disimpan. Tinggalkan halaman ini?');
  nav.querySelectorAll('a').forEach(l => l.onclick = e => { if (!leave()) e.preventDefault(); });
  nav.querySelector('.go').onclick = () => {
    if (!leave()) return;
    const now = currentTrip();
    if (!now) return go('#/edit/new');
    catatHere(now, redrawPage);
  };
  nav.querySelector('.fab').onclick = () => { if (leave()) allMenu(currentTrip()); };
}
function menu(title, items) {
  const d = document.createElement('dialog'); d.className = 'sheet menu';
  d.innerHTML = `<div class="stack"><h2>${esc(title)}</h2><div class="menugrid">${items.map((x, i) => `<button type="button" class="btn ghost" data-i="${i}">${esc(x[0])}</button>`).join('')}</div><button type="button" class="btn cancel" data-x>Batal</button></div>`;
  document.body.appendChild(d); d.onclose = () => d.remove();
  d.querySelector('[data-x]').onclick = () => d.close();
  d.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { d.close(); items[+b.dataset.i][1](); });
  d.showModal();
}
// Satu daftar untuk tombol + dan tombol titik tiga: semua menu ada di sini.
function allMenu(t) {
  const trip = t ? [['✎ Tulis diary', () => diarySheet(t, null, redrawPage)], ['Catat tanpa GPS', () => catatManual(t, redrawPage)], ['Cari', () => go('#/cari/' + t.id)], ['Rekap Trip', () => go('#/rekap/' + t.id)], ['Rencana & jadwal', () => go('#/rencana/' + t.id)], ['Checklist barang', () => go('#/checklist/' + t.id)], ['Ganti sampul', () => coverSheet(t)], ['Edit Trip', () => go('#/edit/' + t.id)], ['Export Trip', () => exportSheet(t)]] : [];
  menu(t ? t.name : 'Menu', [...trip, ['My Notes', () => go('#/notes')], ['Cuaca', () => go('#/cuaca')], ['Semua Trip', () => go('#/')], ['Trip baru', () => go('#/edit/new')], ['Rekap semua & pulihkan', () => go('#/rekap')], ['Simpan cadangan', exportData], ['Pengaturan', () => go('#/tampilan')]]);
}
const tripMenu = allMenu;
function redrawPage() { const y = window.scrollY; route(); window.scrollTo(0, y); }

// ---------- Sampul + timeline ----------
function mosaic(m) {
  const p = m.photos; if (!p.length) return '';
  const cell = (id, cls, extra = '') => `<span class="ph${cls}"><img data-lazy="${esc(id)}" alt="Foto">${extra}</span>`;
  const more = p.length > 3 ? `<span class="pmore">+${p.length - 3}</span>` : '';
  if (p.length === 1) return `<div class="mos">${cell(p[0], ' wide')}</div>`;
  return `<div class="mos">${cell(p[0], p.length > 2 ? ' wide' : '')}${cell(p[1], '')}${p.length > 2 ? cell(p[2], '', more) : ''}</div>`;
}
const dayOf = m => m.note ? 'notes' : m.date;
// Nomor 1, 2, 3 mulai lagi tiap tanggal. Momen yang digeser (t.sub) jadi A, B, C di bawah nomor di atasnya.
function outline(t, ms) {
  let last = '', no = 0, abc = 0;
  return ms.map(m => {
    if (dayOf(m) !== last) { last = dayOf(m); no = 0; }
    const sub = !!t.sub?.[m.id] && no > 0, first = !sub && no === 0;
    if (sub) abc++; else { no++; abc = 0; }
    return { sub, first, label: sub ? String.fromCharCode(65 + (abc - 1) % 26) : no };
  });
}
const dayHead = (t, m) => m.note ? '<div class="dayhead"><h2>Notes</h2></div>' : `<div class="dayhead"><h2>${fmt(m.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2><p class="small muted">${m.date < t.start ? 'Sebelum berangkat' : 'Hari ' + (daysBetween(t.start, m.date) + 1) + (m.where && m.kind !== 'diary' ? ' di ' + esc(m.where) : '')}</p></div>`;
function tripView(id) {
  tabs('sampul');
  const t = S.trips.find(x => x.id === id); if (!t) return go('#/');
  const ms = momentsOf(t), ph = phaseOf(t), n = daysBetween(iso(today0()), t.start), cover = coverId(t);
  const marks = outline(t, ms);
  let last = '';
  const moment = (m, i) => {
    const day = dayOf(m) !== last ? (last = dayOf(m), dayHead(t, m)) : '', { sub, first, label } = marks[i];
    const move = first ? '' : `<button type="button" class="indent" data-sub="${esc(m.id)}" aria-label="${sub ? 'Kembalikan jadi nomor' : 'Geser jadi A, B, C'}">${sub ? '←' : '→'}</button>`;
    return `${day}<article class="moment${sub ? ' sub' : ''}" data-m="${i}" tabindex="0" role="button"><span class="lbl">${label}.</span><div class="mbody"><div class="mtext"><h3>${esc(m.title)}</h3>${m.text ? `<p class="clamp">${esc(m.text)}</p>` : ''}${m.tags.length ? `<p class="dtags">${m.tags.map(g => '#' + esc(g)).join(' ')}</p>` : ''}<p class="small muted">${[hourOf(m), m.where].filter(Boolean).map(esc).join(' · ')}</p></div>${mosaic(m)}</div>${move}</article>`;
  };
  const tools = `<a class="sq" href="#/cari/${t.id}" aria-label="Cari">${FIND}</a><button type="button" class="sq" data-more aria-label="Menu Trip">${DOTS_BTN}</button>`;
  set(`
  <div class="tophead"><a class="sq" href="#/" aria-label="Semua Trip">${BACK}</a><b>${esc(t.name)}</b><span class="row">${tools}</span></div>
  <div class="between" style="align-items:center"><a class="back" href="#/">‹ My Trips</a><span class="row">${tools}</span></div>
  <h1>${esc(t.name)}</h1>
  <p class="muted small">${range(t.start, t.end)} · ${t.legs.length} kota · ${ms.length} momen${ph === 'before' ? ' · ' + n + ' hari lagi' : ''}</p>
  <div class="pol cover">${cover ? `<img data-lazy="${esc(cover)}" alt="Foto sampul">` : '<span class="nophoto"></span>'}<button type="button" class="ganti" id="chcover">Ganti sampul</button><span class="cap">${esc(t.name)}</span></div>
  <div class="pills"><button type="button" class="main" id="nd">✎ Tulis diary</button><button type="button" class="main" id="jpeg">⇪ Export Trip</button><a href="#/checklist/${t.id}">Checklist</a><a href="#/cuaca">Cuaca</a><a href="#/rencana/${t.id}">Rencana</a><a href="#/rekap/${t.id}">Rekap</a><button type="button" id="backup">Simpan cadangan</button></div>
  <section class="timeline">${ms.map(moment).join('') || '<div class="dayhead"><h2>Belum ada momen</h2><p class="muted small">Catat tempat lewat tombol di bawah, atau ketuk Tulis diary.</p></div>'}</section>`);
  lazyPhotos($app);
  $app.querySelectorAll('[data-more]').forEach(b => b.onclick = () => tripMenu(t));
  document.getElementById('backup').onclick = exportData;
  document.getElementById('jpeg').onclick = () => exportSheet(t);
  document.getElementById('nd').onclick = () => diarySheet(t, null, redrawPage);
  document.getElementById('chcover').onclick = () => coverSheet(t);
  $app.querySelectorAll('[data-m]').forEach(el => {
    el.onclick = () => openMoment(t, ms[+el.dataset.m], redrawPage);
    el.onkeydown = e => { if (e.key === 'Enter' && e.target === el) el.click(); };
  });
  $app.querySelectorAll('[data-sub]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    const id = b.dataset.sub; t.sub = t.sub || {};
    if (b.closest('.moment').classList.contains('sub')) delete t.sub[id]; else t.sub[id] = 1;
    save(); redrawPage();
  });
  onScroll();
}
// Pilih sampul trip: dari foto momen, atau foto lain dari galeri.
function coverSheet(t) {
  const ids = [...new Set(momentsOf(t).flatMap(m => m.photos))], current = coverId(t);
  const d = document.createElement('dialog'); d.className = 'sheet full';
  d.innerHTML = `<header><button type="button" class="eclose" data-x aria-label="Tutup">×</button><b>Ganti sampul</b><span style="width:44px"></span></header>
    <div class="ebody stack"><label class="btn">Pilih dari galeri<input type="file" accept="image/*" id="cvfile" hidden></label>
    ${ids.length ? `<p class="small muted">Atau ketuk salah satu foto Trip ini.</p><div class="covergrid">${ids.map(i => `<button type="button" data-c="${esc(i)}" aria-pressed="${i === current}" aria-label="Jadikan sampul"><img data-photo="${esc(i)}" alt=""></button>`).join('')}</div>` : ''}
    ${t.cover ? '<button type="button" class="btn ghost" data-auto>Kembali ke otomatis (foto pertama)</button>' : ''}</div>`;
  document.body.appendChild(d); d.onclose = () => d.remove();
  const use = (id, own) => {
    if (t.coverOwn && t.cover && t.cover !== id) dropPhotos([{ photos: [t.cover] }]);
    if (id) Object.assign(t, { cover: id, coverOwn: own }); else { delete t.cover; delete t.coverOwn; }
    save(); d.close(); redrawPage();
  };
  d.querySelector('[data-x]').onclick = () => d.close();
  d.querySelectorAll('[data-c]').forEach(b => b.onclick = () => use(b.dataset.c, false));
  const auto = d.querySelector('[data-auto]'); if (auto) auto.onclick = () => use(null);
  d.querySelector('#cvfile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const id = uid() + uid(); await putPhoto(id, await shrink(f)); use(id, true); } catch { alert('Foto tidak bisa disimpan.'); }
  };
  showPhotos(d); d.showModal();
}
const onScroll = () => { const h = document.querySelector('.tophead'); if (h) h.classList.toggle('show', window.scrollY > 320); };
window.addEventListener('scroll', onScroll, { passive: true });

// ---------- Peta layar penuh ----------
const mapAt = {};
function mapView(id) {
  tabs('peta');
  const t = S.trips.find(x => x.id === id); if (!t) return go('#/');
  const ms = momentsOf(t).filter(m => m.lat != null);
  set(`<div id="bigmap" aria-label="Peta Trip"></div>
  <div class="over fixed"><a class="sq" href="#/trip/${t.id}" aria-label="Kembali">${BACK}</a><button type="button" class="sq" data-more aria-label="Menu Trip">${DOTS_BTN}</button></div>
  <div class="mapcard" id="mcard"></div>`);
  $app.querySelector('[data-more]').onclick = () => tripMenu(t);
  const card = document.getElementById('mcard');
  if (map) { map.remove(); map = null; }
  if (!window.L) { card.textContent = 'Peta butuh internet.'; return; }
  const pts = ms.length ? ms : t.legs.map(l => ({ lat: l.lat, lon: l.lon, title: l.city, ghost: true }));
  map = L.map('bigmap', { zoomControl: false, attributionControl: true });
  const china = useAmap(pts), pos = p => toMap(china, p.lat, p.lon), colors = ['#7a3fa0', '#d81b72', '#1d8bd1', '#e8871e', '#1f7a54'];
  baseMap(map, china);
  if (ms.length > 1) L.polyline(ms.map(pos), { color: uiOf().ink, weight: 3, dashArray: '4 8' }).addTo(map);
  let at = Math.min(mapAt[t.id] ?? ms.length - 1, ms.length - 1);
  const show = (i, move) => {
    at = mapAt[t.id] = (i + ms.length) % ms.length;
    const m = ms[at];
    card.innerHTML = `<button type="button" class="arrow" data-step="-1" aria-label="Momen sebelumnya">‹</button><button type="button" class="mcbody"><span class="small muted">${fmt(m.date, { day: 'numeric', month: 'long', year: 'numeric' })} · ${at + 1}/${ms.length}</span><b>${esc(m.title)}</b></button>${m.photos.length ? `<img data-lazy="${esc(m.photos[0])}" alt="">` : ''}<button type="button" class="arrow" data-step="1" aria-label="Momen berikutnya">›</button>`;
    lazyPhotos(card);
    card.querySelectorAll('[data-step]').forEach(b => b.onclick = () => show(at + +b.dataset.step, true));
    card.querySelector('.mcbody').onclick = () => openMoment(t, m, redrawPage);
    if (move) map.panTo(pos(m));
  };
  pts.forEach((p, i) => L.marker(pos(p), { title: p.title, icon: L.divIcon({ className: '', iconSize: [34, 42], iconAnchor: [17, 40], html: `<span class="mpin" style="background:${p.ghost ? '#8a959b' : colors[i % 5]}"><i>${i + 1}</i></span>` }) }).addTo(map).on('click', () => { if (!p.ghost) show(i); }));
  if (pts.length === 1) map.setView(pos(pts[0]), 14); else if (pts.length) map.fitBounds(pts.map(pos), { paddingTopLeft: [40, 80], paddingBottomRight: [40, 220], maxZoom: 16 }); else map.setView([25, 102], 5);
  if (ms.length) show(at); else card.textContent = 'Belum ada momen yang punya titik lokasi.';
}

// ---------- My Notes: tulisan tanpa lokasi dan tanpa Trip ----------
let noteQ = '', noteAll = false, noteSort = 'new';
function notesView() {
  tabs('notes');
  const own = momentsOf({ legs: [], diary: notesOf() }).map(m => ({ m, t: null }));
  const rows = [...own, ...(noteAll ? S.trips.flatMap(t => momentsOf(t).filter(m => m.note).map(m => ({ m, t }))) : [])];
  const tags = [...new Set(rows.flatMap(r => r.m.tags))].sort();
  set(`
  <a class="iconbtn" href="#/" aria-label="Kembali">${BACK}</a>
  <h1 style="margin-top:12px">My Notes</h1>
  <div class="pills"><button type="button" class="main" id="nn">✎ Note baru</button></div>
  <div class="stack findbox">
    <input id="nq" type="search" placeholder="Cari isi atau #hashtag" aria-label="Cari note" value="${esc(noteQ)}">
    <div class="chips">${tags.map(g => `<button type="button" data-g="${esc(g)}" aria-pressed="${noteQ === '#' + g}">#${esc(g)}</button>`).join('')}</div>
    <div class="chips"><button type="button" data-all="0" aria-pressed="${!noteAll}">Tanpa Trip</button><button type="button" data-all="1" aria-pressed="${noteAll}">Semua note</button></div>
    <select id="ns" aria-label="Urutkan"><option value="new">Terbaru dulu</option><option value="old">Terlama dulu</option><option value="az">Judul A–Z</option><option value="tag">Hashtag A–Z</option></select>
  </div>
  <section class="timeline" id="nlist"></section>`);
  const box = document.getElementById('nlist');
  const list = () => {
    const words = noteQ.toLowerCase().split(/\s+/).filter(Boolean), key = r => r.m.tags.slice().sort()[0] || '\uffff';
    const got = rows.filter(({ m, t }) => words.every(w => w[0] === '#' ? m.tags.some(g => g.startsWith(w.slice(1))) : [m.title, m.text, t?.name || '', ...m.tags].join(' ').toLowerCase().includes(w)))
      .sort((a, b) => noteSort === 'az' ? a.m.title.localeCompare(b.m.title) : noteSort === 'tag' ? key(a).localeCompare(key(b)) : (noteSort === 'old' ? 1 : -1) * (a.m.x.made - b.m.x.made));
    box.innerHTML = got.map(({ m, t }, i) => `<article class="moment" data-m="${i}" tabindex="0" role="button"><span class="lbl">${i + 1}.</span><div class="mbody"><div class="mtext"><h3>${esc(m.title)}</h3>${m.text ? `<p class="clamp">${esc(m.text)}</p>` : ''}${m.tags.length ? `<p class="dtags">${m.tags.map(g => '#' + esc(g)).join(' ')}</p>` : ''}<p class="small muted">${[t?.name, m.where].filter(Boolean).map(esc).join(' · ')}</p></div>${mosaic(m)}</div></article>`).join('') || `<div class="dayhead"><p class="muted small">${rows.length ? 'Tidak ada yang cocok.' : 'Belum ada note.'}</p></div>`;
    lazyPhotos(box);
    box.querySelectorAll('[data-m]').forEach(el => {
      el.onclick = () => { const r = got[+el.dataset.m]; readDiary(r.t, r.m.x, redrawPage); };
      el.onkeydown = e => { if (e.key === 'Enter') el.click(); };
    });
  };
  document.getElementById('nn').onclick = () => diarySheet(null, null, redrawPage);
  document.getElementById('nq').oninput = e => { noteQ = e.target.value; list(); };
  document.getElementById('ns').value = noteSort;
  document.getElementById('ns').onchange = e => { noteSort = e.target.value; list(); };
  $app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { noteQ = noteQ === '#' + b.dataset.g ? '' : '#' + b.dataset.g; redrawPage(); });
  $app.querySelectorAll('[data-all]').forEach(b => b.onclick = () => { noteAll = b.dataset.all === '1'; redrawPage(); });
  list();
}

// ---------- Cari ----------
let findQ = '', findAll = false;
function findView(id) {
  tabs('cari');
  const t = S.trips.find(x => x.id === id); if (!t) return go('#/');
  const rows = (findAll ? [...S.trips, { name: 'My Notes', legs: [], diary: notesOf() }] : [t]).flatMap(tr => momentsOf(tr).map(m => ({ t: tr, m }))).reverse();
  const tags = [...new Set(rows.flatMap(r => r.m.tags))].sort();
  set(`
  <div class="tophead show"><a class="sq" href="#/trip/${t.id}" aria-label="Kembali">${BACK}</a><b>Cari</b><span style="width:40px"></span></div>
  <div class="stack findbox">
    <input id="dq" type="search" placeholder="Cari judul, isi, atau #hashtag" aria-label="Cari" value="${esc(findQ)}">
    <div class="chips">${tags.map(g => `<button type="button" data-g="${esc(g)}" aria-pressed="${findQ === '#' + g}">#${esc(g)}</button>`).join('')}</div>
    <div class="chips"><button type="button" data-all="0" aria-pressed="${!findAll}">Trip ini</button><button type="button" data-all="1" aria-pressed="${findAll}">Semua Trip</button></div>
    <div id="dlist"></div>
  </div>`);
  const box = document.getElementById('dlist');
  const list = () => {
    const words = findQ.toLowerCase().split(/\s+/).filter(Boolean);
    const got = rows.filter(({ t, m }) => words.every(w => w[0] === '#' ? m.tags.some(g => g.startsWith(w.slice(1))) : [m.title, m.text, m.where, t.name, ...m.tags].join(' ').toLowerCase().includes(w)));
    box.innerHTML = got.map(({ t, m }, i) => `<button type="button" class="res" data-r="${i}">${m.photos.length ? `<img data-lazy="${esc(m.photos[0])}" alt="">` : ''}<span><span class="small muted">${m.note ? 'Note' : fmt(m.date) + ' · ' + esc(m.where || 'Tempat')}${findAll || !t.id ? ' · ' + esc(t.name) : ''}</span><b>${esc(m.title)}</b>${m.text ? `<span class="small clamp">${esc(m.text)}</span>` : ''}${m.tags.length ? `<span class="small dtags">${m.tags.map(g => '#' + esc(g)).join(' ')}</span>` : ''}</span></button>`).join('') || `<p class="note">${rows.length ? 'Tidak ada yang cocok.' : 'Belum ada momen.'}</p>`;
    lazyPhotos(box);
    box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const r = got[+b.dataset.r]; openMoment(r.t.id ? r.t : null, r.m, redrawPage); });
  };
  document.getElementById('dq').oninput = e => { findQ = e.target.value; list(); };
  $app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { findQ = findQ === '#' + b.dataset.g ? '' : '#' + b.dataset.g; redrawPage(); });
  $app.querySelectorAll('[data-all]').forEach(b => b.onclick = () => { findAll = b.dataset.all === '1'; redrawPage(); });
  list();
}

// ---------- Router ----------
const go = h => { location.hash = h; };
function route() {
  clearInterval(timer); clearInterval(roller);
  const [, a, b] = location.hash.replace(/^#/, '').split('/');
  if (a === 'trip' && b) return tripView(b);
  if (a === 'peta' && b) return mapView(b);
  if (a === 'cari' && b) return findView(b);
  if (a === 'rencana' && b) return planView(b);
  if (a === 'edit' && b) return editView(b);
  if (a === 'tampilan') return looksView();
  if (a === 'notes') return notesView();
  if (a === 'checklist') return packView(b);
  if (a === 'cuaca') return weatherView();
  if (a === 'rekap' && b) return recap(b);
  if (a === 'rekap') return recapList();
  return home();
}
window.addEventListener('hashchange', () => { document.querySelectorAll('dialog.sheet, dialog.viewer').forEach(d => d.close()); if (map) { map.remove(); map = null; } route(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (!location.hash.startsWith('#/edit')) redrawPage(); remindCheck(); } });
route();
remindCheck(); setInterval(remindCheck, 20000);
if ('serviceWorker' in navigator) {
  // Versi baru langsung dipakai, asal tidak ada isian yang sedang terbuka.
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !document.querySelector('dialog[open]') && !location.hash.startsWith('#/edit')) location.reload(); had = true; });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
}

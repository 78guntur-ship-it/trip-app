/* Export JPEG: menyusun halaman jurnal seukuran layar iPhone, lalu menggambarnya sendiri ke kanvas
   berdasarkan tata letak asli dari browser. Tanpa pustaka luar dan bisa offline. */
'use strict';

function exportSheet(t) {
  const days = [...new Set(momentsOf(t).map(m => m.date))];
  menu('Export JPEG', [['Semua hari', () => exportRun(t, null)], ...days.map(d => [fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }), () => exportRun(t, d)])]);
}

// Susunan yang sama dengan timeline, tanpa tombol. Cerita ditulis penuh dan semua foto ikut.
function exportDom(t, only) {
  const ms = momentsOf(t), marks = outline(t, ms), cover = coverId(t);
  const pics = ids => {
    let out = '';
    for (let i = 0; i < ids.length; i += 3) {
      const g = ids.slice(i, i + 3);
      out += `<div class="mos">${g.map((id, k) => `<span class="ph${g.length === 1 || (g.length === 3 && k === 0) ? ' wide' : ''}"><img data-x="${esc(id)}" alt=""></span>`).join('')}</div>`;
    }
    return out;
  };
  let last = '', html = `<div data-block="page"><h1>${esc(t.name)}</h1><p class="muted small">${range(t.start, t.end)} · ${t.legs.length} kota · ${ms.length} momen</p>${cover ? `<div class="pol cover"><img data-x="${esc(cover)}" alt=""><span class="cap">${esc(t.name)}</span></div>` : ''}</div>`;
  ms.forEach((m, i) => {
    if (only && m.date !== only) return;
    const first = m.date !== last; last = m.date;
    const head = first ? dayHead(t, m) : '';
    const tags = m.tags.length ? `<p class="dtags">${m.tags.map(g => '#' + esc(g)).join(' ')}</p>` : '';
    html += `<div data-block="${first ? 'page' : 'flow'}">${head}<article class="moment${marks[i].sub ? ' sub' : ''}"><span class="lbl">${marks[i].label}.</span><div class="mbody"><div class="mtext"><h3>${esc(m.title)}</h3>${m.text ? `<p class="xtext">${esc(m.text)}</p>` : ''}${tags}<p class="small muted">${[hourOf(m), m.where].filter(Boolean).map(esc).join(' · ')}</p></div>${pics(m.photos)}</div></article></div>`;
  });
  const box = document.createElement('main');
  box.className = 'xp'; box.innerHTML = html;
  return box;
}

const imgReady = (img, src) => new Promise(ok => { img.onload = img.onerror = () => ok(); img.src = src; });

// Baca tata letak: setiap foto, bingkai, dan baris tulisan menjadi satu perintah gambar.
function exportOps(box) {
  const base = box.getBoundingClientRect(), ops = [], mc = document.createElement('canvas').getContext('2d');
  const rel = r => ({ x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height });
  let tilt = 0;
  const walk = (node, rot) => {
    if (node.nodeType === 3) return textOps(node, rot);
    if (node.nodeType !== 1) return;
    const cs = getComputedStyle(node), r = rel(node.getBoundingClientRect());
    if (node.matches('.pol, .mos')) {
      tilt++;
      rot = { cx: r.x + r.w / 2, cy: r.y + r.h / 2, a: (node.matches('.pol') ? -1.4 : tilt % 2 ? .9 : -.9) * Math.PI / 180 };
      // Bingkai foto dan isinya tidak boleh terbelah antar halaman.
      ops.push({ kind: 'frame', ...r, rot, y0: r.y - 14, y1: r.y + r.h + 8, atom: true });
    } else if (node.tagName === 'IMG') {
      if (node.naturalWidth) ops.push({ kind: 'img', img: node, ...r, rot, y0: r.y, y1: r.y + r.h, atom: true });
      return;
    }
    node.childNodes.forEach(c => walk(c, rot));
    if (node.matches('.pol, .mos')) ops.push({ kind: 'tape', x: r.x + r.w / 2 - 43, y: r.y - 11, w: 86, h: 22, rot, y0: r.y - 14, y1: r.y + 14 });
  };
  const textOps = (node, rot) => {
    const s = node.textContent; if (!s.trim()) return;
    const cs = getComputedStyle(node.parentElement), font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    mc.font = font;
    const m = mc.measureText('Hg'), asc = m.fontBoundingBoxAscent || parseFloat(cs.fontSize) * .8, desc = m.fontBoundingBoxDescent || parseFloat(cs.fontSize) * .2;
    const range = document.createRange(), color = cs.color;
    let line = null, i = 0;
    const flush = () => { if (line && line.text.trim()) ops.push({ kind: 'text', text: line.text, x: line.x, y: line.top + (line.h - asc - desc) / 2 + asc, w: line.right - line.x, font, color, rot, y0: line.top + line.h * .18, y1: line.top + line.h * .82, atom: true }); line = null; };
    for (const ch of s) {
      range.setStart(node, i); range.setEnd(node, i += ch.length);
      if (ch === '\n') { flush(); continue; }
      const q = range.getClientRects()[0]; if (!q || !q.width) { if (line) line.text += ch; continue; }
      const c = rel(q);
      if (line && (Math.abs(c.y - line.top) > c.h / 2 || c.x < line.right - c.w - 2)) flush();
      if (!line) line = { text: '', x: c.x, top: c.y, h: c.h, right: c.x };
      line.text += ch; line.right = Math.max(line.right, c.x + c.w);
    }
    flush();
  };
  walk(box, null);
  return ops;
}

// Tentukan potongan halaman. Tanggal baru selalu halaman baru; selebihnya potong di sela baris atau foto.
function exportPages(box, ops, avail) {
  const top = box.getBoundingClientRect().top, blocks = [...box.querySelectorAll('[data-block]')].map(el => { const r = el.getBoundingClientRect(); return { y0: r.top - top, y1: r.bottom - top, page: el.dataset.block === 'page' }; });
  const sections = [];
  blocks.forEach(b => { if (b.page || !sections.length) sections.push([b]); else sections.at(-1).push(b); });
  const pages = [], atoms = ops.filter(o => o.atom);
  for (const sec of sections) {
    let start = sec[0].y0 - 14; const end = sec.at(-1).y1 + 8;
    while (end - start > avail) {
      const limit = start + avail;
      const between = sec.map(b => b.y0).filter(y => y <= limit && y > start + avail * .55).at(-1);
      let cut = between ?? limit, hit;
      while ((hit = atoms.find(a => a.y0 < cut && a.y1 > cut && a.y0 > start + 1))) cut = hit.y0 - 1;
      if (cut <= start + 40) cut = limit;
      pages.push([start, cut]); start = cut;
    }
    pages.push([start, end]);
  }
  return pages;
}

function exportDraw(ops, [from, to], W, H, pad, scale) {
  const c = document.createElement('canvas'); c.width = Math.round(W * scale); c.height = Math.round(H * scale);
  const g = c.getContext('2d'), css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim();
  const polos = document.documentElement.classList.contains('polos');
  g.scale(scale, scale);
  g.fillStyle = v('--bg'); g.fillRect(0, 0, W, H);
  if (!polos) {
    g.fillStyle = v('--rule'); for (let y = 31; y < H; y += 32) g.fillRect(0, y, W, 1);
    g.fillStyle = v('--margin'); g.fillRect(33, 0, 1.5, H);
    g.fillStyle = 'rgba(0,0,0,.4)'; for (let y = 60; y < H; y += 104) { g.beginPath(); g.arc(16, y, 7, 0, 7); g.fill(); }
  }
  const shift = pad - from;
  for (const o of ops) {
    if (o.y1 <= from || o.y0 >= to) continue;
    // Baris atau foto hanya digambar di halaman tempat ia mulai, supaya tidak muncul dua kali.
    if (o.atom && o.y0 < from - 1) continue;
    g.save();
    if (!o.atom || o.kind === 'text') { g.beginPath(); g.rect(0, pad - 16, W, to - from + 30); g.clip(); }
    g.translate(0, shift);
    if (o.rot) { g.translate(o.rot.cx, o.rot.cy); g.rotate(o.rot.a); g.translate(-o.rot.cx, -o.rot.cy); }
    if (o.kind === 'frame') { g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 14 * scale; g.shadowOffsetY = 5 * scale; g.fillStyle = '#fff'; g.fillRect(o.x, o.y, o.w, o.h); }
    else if (o.kind === 'tape') { g.fillStyle = 'rgba(232,217,168,.82)'; g.translate(o.x + 43, o.y + 11); g.rotate(2 * Math.PI / 180); g.fillRect(-43, -11, 86, 22); }
    else if (o.kind === 'img') {
      const iw = o.img.naturalWidth, ih = o.img.naturalHeight, k = Math.max(o.w / iw, o.h / ih), sw = o.w / k, sh = o.h / k;
      g.drawImage(o.img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, o.x, o.y, o.w, o.h);
    } else { g.font = o.font; g.fillStyle = o.color; g.textBaseline = 'alphabetic'; g.fillText(o.text, o.x, o.y, o.w + 1); }
    g.restore();
  }
  return c;
}

async function exportRun(t, only) {
  const d = document.createElement('dialog'); d.className = 'sheet full';
  d.innerHTML = `<header><button type="button" class="eclose" aria-label="Tutup">×</button><b>Export JPEG</b><span style="width:44px"></span></header><div class="ebody stack"><p class="muted" data-status>Menyiapkan halaman…</p><div data-out class="stack"></div></div>`;
  document.body.appendChild(d);
  let box, urls = [];
  d.onclose = () => { urls.forEach(u => URL.revokeObjectURL(u)); box?.remove(); d.remove(); };
  d.querySelector('.eclose').onclick = () => d.close();
  d.showModal();
  const status = d.querySelector('[data-status]');
  try {
    const W = Math.min(430, window.innerWidth), ratio = Math.max(screen.height, screen.width) / Math.min(screen.height, screen.width);
    const H = Math.round(W * Math.min(2.2, Math.max(1.6, ratio))), pad = 56, avail = H - pad - 36;
    box = exportDom(t, only); box.style.width = W + 'px'; document.body.appendChild(box);
    await document.fonts.load('700 30px Tangan', 'Trip');
    await Promise.all([...box.querySelectorAll('img[data-x]')].map(async i => { const data = await getPhoto(i.dataset.x).catch(() => null); if (data) await imgReady(i, data); }));
    await document.fonts.ready;
    const ops = exportOps(box), pages = exportPages(box, ops, avail), files = [];
    const slug = t.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'Trip';
    for (let i = 0; i < pages.length; i++) {
      if (!d.open) return;
      status.textContent = `Menggambar halaman ${i + 1} dari ${pages.length}…`;
      const c = exportDraw(ops, pages[i], W, H, pad, 3);
      const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
      c.width = c.height = 0;
      files.push(new File([blob], `${slug}-${String(i + 1).padStart(2, '0')}.jpg`, { type: 'image/jpeg' }));
    }
    box.remove(); box = null;
    urls = files.map(f => URL.createObjectURL(f));
    status.textContent = files.length + ' halaman siap.';
    const share = navigator.canShare?.({ files });
    d.querySelector('[data-out]').innerHTML = (share ? '<button type="button" class="btn" data-share>Simpan ke Foto / Bagikan</button><p class="note">Di menu yang muncul, pilih “Simpan Gambar”.</p>' : '')
      + urls.map((u, i) => `<a href="${u}" download="${esc(files[i].name)}"><img class="xpage" src="${u}" alt="Halaman ${i + 1}"></a>`).join('');
    const b = d.querySelector('[data-share]'); if (b) b.onclick = () => navigator.share({ files }).catch(() => {});
  } catch (e) {
    console.error(e); status.textContent = 'Export gagal: ' + e.message;
  }
}

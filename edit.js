'use strict';
// 整える画面：ロジックのピアノロールのように、音をつかんで動かす・伸ばす・足す・消す・くり返す
const ED = { ph: null, notes: [], sel: new Set(), undo: [], redo: [], grid: 0.5, bars: 8, chordless: false, drag: null, box: null, lo: 48, hi: 72, playing: false, onSave: null };
const edClone = a => a.map(n => ({ ...n }));
function edOpen(ph, onSave) {
  stopAll(); ED.ph = ph; ED.onSave = onSave; ED.bars = Math.min(32, ph.bars || 8); ED.notes = edClone(ph.notes); ED.sel = new Set(); ED.undo = []; ED.redo = [];
  $('#ed').hidden = false; document.body.classList.add('noscroll'); $('#edTitle').textContent = ph.title || ph.memo || '整える'; $('#edBars').value = String(ED.bars);
  if ($('#edBars').value !== String(ED.bars)) { $('#edBars').add(new Option(ED.bars + '小節', ED.bars)); $('#edBars').value = String(ED.bars); }
  edRange(); edDraw();
}
function edClose() { if (T.on && T.mode === 'edit') stopAll(); $('#ed').hidden = true; document.body.classList.remove('noscroll'); ED.ph = null; }
function edRange() { const ps = ED.notes.map(n => n.p); const a = ps.length ? Math.min(...ps) : 60, b = ps.length ? Math.max(...ps) : 67; let lo = a - 4, hi = b + 5; while (hi - lo < 17) { lo--; hi++; } ED.lo = lo; ED.hi = hi; }
function edPush() { ED.undo.push(edClone(ED.notes)); if (ED.undo.length > 100) ED.undo.shift(); ED.redo = []; }
function edStep(from, to) { if (!from.length) return; to.push(edClone(ED.notes)); ED.notes = from.pop(); ED.sel.clear(); edSync(); }
const edTotal = () => ED.bars * 4, edSnap = b => ED.grid ? Math.round(b / ED.grid) * ED.grid : b;
function edSync() { ED.notes.sort((a, b) => a.s - b.s || a.p - b.p); if (T.on && T.mode === 'edit') T.tl.notes = ED.notes; edDraw(); }
const KEYW = 46;
function edGeo() { const cv = $('#edRoll'), w = cv.clientWidth, h = cv.clientHeight, rows = ED.hi - ED.lo + 1; return { cv, w, h, rh: (h - 20) / rows, bw: (w - KEYW) / edTotal(), X: b => KEYW + b * (w - KEYW) / edTotal(), Y: p => 20 + (ED.hi - p) * (h - 20) / rows }; }
function edDraw(ph) {
  if ($('#ed').hidden) return; const G = edGeo(), [g, w, h] = fit(G.cv), key = ED.ph.key && ED.ph.key !== 'none' ? scaleOf(ED.ph.key) : null; g.clearRect(0, 0, w, h);
  for (let p = ED.lo; p <= ED.hi; p++) { const y = G.Y(p); g.fillStyle = isBlack(p) ? '#100d09' : '#1a160f'; g.fillRect(KEYW, y, w, G.rh - 0.5); g.fillStyle = isBlack(p) ? '#1f1c17' : '#e9e2d2'; g.fillRect(0, y, KEYW - 4, G.rh - 1); if (G.rh > 9) { g.fillStyle = isBlack(p) ? '#b9b09a' : '#1a1408'; g.font = Math.min(12, G.rh - 2) + 'px sans-serif'; g.textAlign = 'right'; g.fillText(JA[pc(p)] + (pc(p) === 0 ? (p / 12 - 1) : ''), KEYW - 8, y + G.rh - 3); } }
  const st = ED.grid && ED.grid * G.bw > 6 ? ED.grid : 1; for (let b = 0; b <= edTotal() + 1e-6; b += st) { const bar = Math.abs(b % 4) < 1e-6, bt = Math.abs(b % 1) < 1e-6; g.fillStyle = bar ? 'rgba(240,194,90,.42)' : bt ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.05)'; g.fillRect(G.X(b), bar ? 0 : 20, bar ? 1.4 : 1, h); if (bar && b < edTotal()) { g.fillStyle = '#8d846f'; g.font = '11px sans-serif'; g.textAlign = 'left'; g.fillText(b / 4 + 1, G.X(b) + 4, 13); } }
  if (ED.ph.prog) { let b = 0; g.font = '12px sans-serif'; g.textAlign = 'left'; for (const c of ED.ph.prog) { if (b >= edTotal()) break; g.fillStyle = '#f0c25a'; g.fillText(c.chord, G.X(b) + 20, 13); b += c.bars * 4; } }
  for (const n of ED.notes) { const x = G.X(n.s), y = G.Y(n.p), ww = Math.max(4, n.d * G.bw - 1.5), s = ED.sel.has(n); g.fillStyle = s ? '#fff3cf' : `rgba(240,194,90,${0.45 + 0.55 * (n.v || 90) / 127})`; g.fillRect(x, y + 1, ww, G.rh - 2.5); g.fillStyle = s ? '#e0644f' : 'rgba(20,14,4,.55)'; g.fillRect(x + ww - 3, y + 1, 3, G.rh - 2.5); }
  if (ED.box) { const { x0, y0, x1, y1 } = ED.box; g.strokeStyle = '#7fd3ff'; g.setLineDash([4, 3]); g.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); g.setLineDash([]); }
  if (ph != null && ph >= 0) { g.fillStyle = '#fff'; g.fillRect(G.X(ph % edTotal()), 0, 1.6, h); }
  $('#edInfo').textContent = ED.sel.size ? `${ED.sel.size}音を選択中` : `${ED.notes.length}音`; $('#edUndo').disabled = !ED.undo.length; $('#edRedo').disabled = !ED.redo.length;
}
function edHit(x, y) { const G = edGeo(), tol = 7; for (let i = ED.notes.length - 1; i >= 0; i--) { const n = ED.notes[i], a = G.X(n.s), b = a + Math.max(4, n.d * G.bw), t = G.Y(n.p); if (y >= t - 1 && y <= t + G.rh + 1 && x >= a - 3 && x <= b + 4) return { n, part: b - x < Math.min(tol + 2, (b - a) * 0.38) ? 'end' : x - a < Math.min(tol, (b - a) * 0.22) ? 'start' : 'body' }; } return null; }
function edTone(p, v = 90) { audio(); if (ctx.state !== 'running') ctx.resume(); const h = leadOn(busL, p, v); leadOff(h, ctx.currentTime + 0.22); }
function edInit() {
  const cv = $('#edRoll'), at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let last = [0, 0, 0];
  const beatOf = x => { const G = edGeo(); return (x - KEYW) / G.bw; }, pitchOf = y => { const G = edGeo(); return Math.round(ED.hi - (y - 20 - G.rh / 2) / G.rh); };
  const add = (x, y) => { const s = Math.max(0, Math.floor(beatOf(x) / (ED.grid || 0.25)) * (ED.grid || 0.25)), p = pitchOf(y); if (s >= edTotal() || p < ED.lo || p > ED.hi) return; edPush(); const n = { p, s, d: ED.grid || 0.5, v: 90 }; ED.notes.push(n); ED.sel = new Set([n]); edTone(p); edSync(); };
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); const [x, y] = at(e); try { cv.setPointerCapture(e.pointerId); } catch (q) { }
    if (x < KEYW) { edTone(pitchOf(y)); return; }
    const h = edHit(x, y), now = performance.now(), dbl = now - last[0] < 380 && Math.hypot(x - last[1], y - last[2]) < 14; last = [now, x, y];
    if (h) { if (dbl) { edPush(); ED.notes = ED.notes.filter(n => n !== h.n); ED.sel.clear(); edSync(); return; } if (e.shiftKey) { ED.sel.has(h.n) ? ED.sel.delete(h.n) : ED.sel.add(h.n); edDraw(); return; } if (!ED.sel.has(h.n)) ED.sel = new Set([h.n]); ED.drag = { part: h.part, x, y, base: new Map([...ED.sel].map(n => [n, { ...n }])), ref: { ...h.n }, moved: false, snap: edClone(ED.notes), p: h.n.p }; edTone(h.n.p, h.n.v); edDraw(); }
    else if (dbl) add(x, y); else { ED.box = { x0: x, y0: y, x1: x, y1: y, keep: e.shiftKey ? new Set(ED.sel) : new Set(), touch: e.pointerType === 'touch', t: now }; ED.sel = new Set(ED.box.keep); edDraw(); }
  });
  cv.addEventListener('pointermove', e => {
    const [x, y] = at(e), G = edGeo();
    if (ED.drag) {
      const D = ED.drag; if (!D.moved && Math.hypot(x - D.x, y - D.y) < 3) return; if (!D.moved) { ED.undo.push(D.snap); ED.redo = []; D.moved = true; }
      const db = (x - D.x) / G.bw, q = v => e.altKey ? v : edSnap(v), dp = D.part === 'body' ? Math.round((D.y - y) / G.rh) : 0;
      if (D.part === 'body') { const lo = Math.min(...[...D.base.values()].map(o => o.s)), ds = Math.max(-lo, q(D.ref.s + db) - D.ref.s); for (const [n, o] of D.base) { n.s = Math.min(edTotal() - 0.05, o.s + ds); n.p = Math.max(21, Math.min(108, o.p + dp)); } const np = D.ref.p + dp; if (np !== D.p) { D.p = np; edTone(np); if (np <= ED.lo) ED.lo = np - 1; if (np >= ED.hi) ED.hi = np + 1; } }
      else if (D.part === 'end') { const de = q(D.ref.s + D.ref.d + db) - (D.ref.s + D.ref.d); for (const [n, o] of D.base) n.d = Math.max(0.1, Math.min(edTotal() - o.s, o.d + de)); }
      else { const ds = q(D.ref.s + db) - D.ref.s; for (const [n, o] of D.base) { const s = Math.max(0, Math.min(o.s + o.d - 0.1, o.s + ds)); n.d = o.s + o.d - s; n.s = s; } }
      edDraw();
    } else if (ED.box) { ED.box.x1 = x; ED.box.y1 = y; const [a, b] = [Math.min(ED.box.x0, x), Math.max(ED.box.x0, x)], [c, d] = [Math.min(ED.box.y0, y), Math.max(ED.box.y0, y)]; ED.sel = new Set(ED.box.keep); for (const n of ED.notes) { const X = G.X(n.s), Y = G.Y(n.p); if (X + n.d * G.bw > a && X < b && Y + G.rh > c && Y < d) ED.sel.add(n); } edDraw(); }
    else { const h = edHit(x, y); cv.style.cursor = x < KEYW ? 'pointer' : !h ? 'crosshair' : h.part === 'body' ? 'grab' : 'ew-resize'; }
  });
  const up = e => { if (ED.drag) { ED.drag = null; edSync(); } if (ED.box) { const b = ED.box; ED.box = null; const [x, y] = at(e); if (b.touch && Math.hypot(b.x1 - b.x0, b.y1 - b.y0) < 6 && e.type === 'pointerup' && performance.now() - b.t < 350) add(x, y); else edDraw(); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
  const tgt = () => ED.sel.size ? [...ED.sel] : ED.notes, on = (id, f) => { $(id).onclick = f; };
  on('#edPlay', () => { if (T.on && T.mode === 'edit') { stopAll(); edDraw(); return; } setTempo(ED.ph.bpm || 124); startTransport({ chords: ED.ph.prog ? progToChords(ED.ph.prog).filter(c => c.start < edTotal()) : [], notes: ED.notes, total: null, loop: edTotal(), backing: $('#edBeat').checked, beat: ED.ph.beat || P.beat }, 'edit', false, null); });
  $('#edBeat').onchange = () => { if (T.on && T.mode === 'edit') T.tl.backing = $('#edBeat').checked; };
  on('#edQ', () => { edPush(); const g = ED.grid || 0.25; for (const n of tgt()) { const e = Math.max(g, Math.round((n.s + n.d) / g) * g - Math.round(n.s / g) * g); n.s = Math.max(0, Math.round(n.s / g) * g); n.d = e * 0.96; } const seen = new Set(); ED.notes = ED.notes.filter(n => { const k = n.p + '@' + n.s.toFixed(3); if (n.s >= edTotal() - 1e-6 || seen.has(k)) return false; seen.add(k); return true; }); edSync(); toast('音の頭と長さをそろえました'); });
  on('#edLeg', () => { edPush(); const ss = [...new Set(ED.notes.map(n => n.s))].sort((a, b) => a - b); for (const n of tgt()) { const nx = ss.find(s => s > n.s + 0.05); n.d = (nx ?? edTotal()) - n.s; } edSync(); });
  on('#edSho', () => { edPush(); for (const n of tgt()) n.d = Math.max(0.1, n.d * 0.7); edSync(); }); on('#edLon', () => { edPush(); for (const n of tgt()) n.d = Math.min(edTotal() - n.s, n.d * 1.4); edSync(); });
  on('#edDel', () => { if (!ED.sel.size) return toast('消す音を選んでください'); edPush(); ED.notes = ED.notes.filter(n => !ED.sel.has(n)); ED.sel.clear(); edSync(); });
  on('#edRep', () => { if (!ED.sel.size) return toast('くり返したい音を、ドラッグで囲んで選んでください'); const S = [...ED.sel], u = [0.5, 1, 2, 4, 8, 16, 32], a = Math.floor(Math.min(...S.map(n => n.s)) + 0.12), e = Math.max(...S.map(n => n.s + n.d)), len = u.find(x => x >= e - a - 0.15) || 32; if (a + len >= edTotal() - 1e-6) return toast('右に空きがありません（小節を増やしてください）'); edPush(); ED.notes = ED.notes.filter(n => ED.sel.has(n) || n.s < a + len - 0.1 || n.s >= a + 2 * len - 0.1); const c = S.map(n => ({ ...n, s: n.s + len })).filter(n => n.s < edTotal() - 0.05); ED.notes.push(...c); ED.sel = new Set(c); edSync(); });
  on('#edUndo', () => edStep(ED.undo, ED.redo)); on('#edRedo', () => edStep(ED.redo, ED.undo));
  $('#edGrid').onchange = () => { ED.grid = +$('#edGrid').value; edDraw(); }; $('#edBars').onchange = () => { ED.bars = +$('#edBars').value; if (T.on && T.mode === 'edit') T.tl.loop = edTotal(); edDraw(); };
  const save = async neu => { const o = ED.ph, ns = ED.notes.filter(n => n.s < edTotal()).map(n => ({ p: n.p, v: n.v || 90, s: +n.s.toFixed(4), d: +Math.min(n.d, edTotal() - n.s).toFixed(4) })); if (!ns.length) return toast('音がありません'); const ph = neu ? { ...o, id: newId('k'), created: localIso(), rev: 1, by: undefined, source: '鍵盤', memo: '整えた' + (o.memo ? '：' + o.memo : ''), star: true } : { ...o, rev: (o.rev || 0) + 1 }; ph.notes = ns; ph.bars = ED.bars; if (ph.prog && ph.prog.reduce((a, c) => a + c.bars, 0) !== ED.bars) ph.prog = expandProg(ph.prog, ED.bars); const ok = await push(ph); toast(ok ? '保存しました' : '画面の中に控えました'); const f = ED.onSave; edClose(); if (!neu) { Object.assign(o, ph); if (f) f(o); } libDirty = true; if (neu || curTab === 'lib') loadLib(); };
  on('#edSave', () => save(false)); on('#edNew', () => save(true)); on('#edX', () => { if (ED.undo.length && !ED.sure) { ED.sure = true; $('#edX').textContent = '保存せずに閉じる'; setTimeout(() => { ED.sure = false; $('#edX').textContent = '閉じる'; }, 3000); return; } ED.sure = false; $('#edX').textContent = '閉じる'; edClose(); });
  window.addEventListener('keydown', e => { if ($('#ed').hidden || /INPUT|SELECT/.test(e.target.tagName)) return; const k = e.key, m = e.metaKey || e.ctrlKey, mv = (ds, dp) => { if (!ED.sel.size) return; edPush(); for (const n of ED.sel) { n.s = Math.max(0, Math.min(edTotal() - 0.1, n.s + ds)); n.p += dp; } if (dp) edTone([...ED.sel][0].p); edSync(); }; let hit = true;
    if (k === ' ') $('#edPlay').click(); else if (k === 'Backspace' || k === 'Delete') $('#edDel').click(); else if (m && k.toLowerCase() === 'z') (e.shiftKey ? $('#edRedo') : $('#edUndo')).click(); else if (m && k.toLowerCase() === 'a') { ED.sel = new Set(ED.notes); edDraw(); } else if (m && k.toLowerCase() === 'r') $('#edRep').click(); else if (k === 'ArrowUp') mv(0, e.shiftKey ? 12 : 1); else if (k === 'ArrowDown') mv(0, e.shiftKey ? -12 : -1); else if (k === 'ArrowLeft') mv(-(ED.grid || 0.05), 0); else if (k === 'ArrowRight') mv(ED.grid || 0.05, 0); else if (k === 'Escape') { ED.sel.clear(); edDraw(); } else hit = false; if (hit) { e.preventDefault(); e.stopPropagation(); } }, true);
  window.addEventListener('resize', () => edDraw());
}
// Claude が整えた物が Mac に届いたら、この画面に出す
let inboxBusy = false;
async function pollInbox() {
  if (inboxBusy || document.hidden || (T.on && T.mode === 'rec') || !$('#ed').hidden) return; inboxBusy = true;
  try { const l = await api('/api/inbox', undefined, 4000); if (Array.isArray(l) && l.length) { let seen = JSON.parse(localStorage.getItem('inboxSeen') || '{}'); const nw = l.filter(p => (seen[p.id] || 0) < (p.crev || 1)); if (nw.length) { for (const p of nw) seen[p.id] = p.crev || 1; localStorage.setItem('inboxSeen', JSON.stringify(seen)); await loadLib(); const ph = nw.sort((a, b) => (a.created || '').localeCompare(b.created || '')).pop(); document.querySelector('[data-tab=play]').click(); const box = $('#found'); box.hidden = false; box.innerHTML = ''; const h = document.createElement('div'); h.className = 'fh'; h.textContent = 'Claude が整えました：' + (ph.title || ''); const n = document.createElement('div'); n.className = 'hint2'; n.textContent = ph.note || ''; box.append(h, n, card(ph)); F = null; box.scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('整えたメロディーが届きました'); } } } catch (e) { } finally { inboxBusy = false; }
}
edInit(); setTimeout(pollInbox, 2500); setInterval(pollInbox, 5000);

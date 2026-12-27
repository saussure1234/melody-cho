'use strict';
// メロディー帳：伴奏を流す → 鍵盤で弾いた音をぜんぶ残す → ライブラリ → 曲
let BPM = 125, SPB = 60 / BPM;
function setTempo(b) { BPM = +b || 125; SPB = 60 / BPM; }
const TEMPOS = [118, 120, 122, 124, 125, 126, 128];
const JA = ['ド', 'レ♭', 'レ', 'ミ♭', 'ミ', 'ファ', 'ソ♭', 'ソ', 'ラ♭', 'ラ', 'シ♭', 'シ'];
const SCALE = new Set([5, 7, 8, 10, 0, 1, 3]); // F マイナー
const CH = {
  'Fm':  { pcs: [5, 8, 0],  voice: [53, 56, 60], bass: 41 },
  'E♭':  { pcs: [3, 7, 10], voice: [51, 55, 58], bass: 39 },
  'D♭':  { pcs: [1, 5, 8],  voice: [49, 53, 56], bass: 37 },
  'B♭m': { pcs: [10, 1, 5], voice: [46, 49, 53], bass: 34 },
};
const PROGS = {
  now: { name: '今の曲（Fm→E♭→D♭→B♭m、2小節ずつ）', seq: [['Fm', 2], ['E♭', 2], ['D♭', 2], ['B♭m', 2]] },
  Fm:  { name: 'Fm だけ',  seq: [['Fm', 8]] },
  Eb:  { name: 'E♭ だけ',  seq: [['E♭', 8]] },
  Db:  { name: 'D♭ だけ',  seq: [['D♭', 8]] },
  Bbm: { name: 'B♭m だけ', seq: [['B♭m', 8]] },
};
const $ = s => document.querySelector(s);
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const pc = p => ((p % 12) + 12) % 12;
const names = c => CH[c].pcs.map(x => JA[x]).join('・');
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2600); }
async function api(path, body, ms = 8000) {
  if (window.WEBAPI) return window.WEBAPI(path, body);   // ネットに置いた版は、この機器の中に保存する（web.js）
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(path, { ...(body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), signal: ctl.signal });
    return await r.json();
  } finally { clearTimeout(t); }
}
// ---- 保存は「まずこの画面の中（ブラウザの保存領域）→ サーバー」。サーバーが止まっていても消えず、つながったら自動で送り直す ----
const PEND = 'melody-pending:';
function keepLocal(ph) { try { localStorage.setItem(PEND + ph.id, JSON.stringify(ph)); return true; } catch (e) { setSaveState(false, '画面の中の控えがいっぱいです'); return false; } }
function pendingKeys() { const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(PEND)) ks.push(k); } return ks; }
async function push(ph) {
  keepLocal(ph);
  try {
    const r = await api('/api/save', ph, 6000);
    if (r && r.ok) {
      const cur = localStorage.getItem(PEND + ph.id);
      if (cur && (JSON.parse(cur).rev || 0) <= (ph.rev || 0)) localStorage.removeItem(PEND + ph.id);
      libDirty = true; setSaveState(true); return true;
    }
  } catch (e) { }
  setSaveState(false); return false;
}
let flushing = false;
async function flushPending() {
  if (flushing) return; flushing = true;
  try { for (const k of pendingKeys()) { const v = localStorage.getItem(k); if (v && !(await push(JSON.parse(v)))) break; } } finally { flushing = false; }
}
function setSaveState(ok, msg) {
  const el = $('#saveSt'); if (!el) return;
  const n = pendingKeys().length;
  if (ok && !n) { el.className = 'okst'; el.textContent = '保存 OK ' + new Date().toLocaleTimeString('ja-JP'); }
  else { el.className = 'ngst'; el.textContent = msg || `⚠ 保存先が応答しません。録音はこの画面の中に残っています（${n} 件、つながったら自動で送ります）`; }
}
const progOf = key => PROGS[key].seq.map(([chord, bars]) => ({ chord, bars }));
function progToChords(prog, off = 0) { const out = []; let b = off; for (const c of prog) { out.push({ chord: c.chord, start: b, len: c.bars * 4 }); b += c.bars * 4; } return out; }

// ================= 音 =================
let ctx = null, busB, busL, noiseBuf;
function audio() {
  if (ctx) return ctx;
  ctx = new AudioContext({ latencyHint: 'interactive' });
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.connect(ctx.destination);
  const master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp);
  busB = ctx.createGain(); busL = ctx.createGain(); busB.connect(master); busL.connect(master);
  applyVol();
  noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}
function applyVol() { if (!ctx) return; busB.gain.value = Math.pow($('#vB').value / 100, 2); busL.gain.value = Math.pow($('#vL').value / 100, 2) * 1.2; }
function kick(out, t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.11);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
  o.connect(g).connect(out); o.start(t); o.stop(t + 0.4);
}
function hat(out, t) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + 0.07);
}
function clap(out, t) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.9;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
  for (const dt of [0, 0.011, 0.022]) { g.gain.setValueAtTime(0.3, t + dt); g.gain.exponentialRampToValueAtTime(0.05, t + dt + 0.009); }
  g.gain.setValueAtTime(0.26, t + 0.031); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + 0.2);
}
function click(out, t, acc) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = acc ? 1760 : 1320;
  g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  o.connect(g).connect(out); o.start(t); o.stop(t + 0.08);
}
function bass(out, m, t, d) {
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
}
function pad(out, ms, t, d) {
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 0.2);
  g.gain.setValueAtTime(0.035, Math.max(t + 0.2, t + d - 0.3)); g.gain.linearRampToValueAtTime(0, t + d);
  f.connect(g).connect(out);
  for (const m of ms) for (const det of [-9, 9]) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
    o.connect(f); o.start(t); o.stop(t + d + 0.05);
  }
  return g;
}
function fadePad(g, t) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.035, t); g.gain.linearRampToValueAtTime(0, t + 0.08); }
function leadOn(out, m, v, t) {
  t = t ?? ctx.currentTime;
  const amp = 0.04 + 0.22 * (v / 127);
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.005); g.gain.setTargetAtTime(amp * 0.5, t + 0.01, 0.4);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800 + v * 25;
  const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = mtof(m);
  const o2 = ctx.createOscillator(); o2.frequency.value = mtof(m) * 2;
  const g2 = ctx.createGain(); g2.gain.value = 0.2;
  o1.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(out);
  o1.start(t); o2.start(t);
  return { g, os: [o1, o2] };
}
function leadOff(h, t) {
  t = t ?? ctx.currentTime;
  if (h.g.gain.cancelAndHoldAtTime) h.g.gain.cancelAndHoldAtTime(t); else h.g.gain.cancelScheduledValues(t);
  h.g.gain.setTargetAtTime(0, t, 0.06);
  for (const o of h.os) o.stop(t + 0.5);
}

// ================= 進行（再生と録り） =================
// tl = { chords:[{chord,start,len}], notes:[], total:拍 or null, loop:拍 or null, backing, prog, progName }
const T = { on: false, mode: null, t0: 0, next: 0, tl: null, timer: null, bus: null, lbus: null, card: null };
function chordAt(tl, beat) {
  let b = beat; if (tl.loop) b = ((beat % tl.loop) + tl.loop) % tl.loop;
  for (let i = tl.chords.length - 1; i >= 0; i--) { const c = tl.chords[i]; if (b >= c.start && b < c.start + c.len) return { ...c, idx: i, pos: b }; }
  return null;
}
const ORDER = ['Fm', 'E♭', 'D♭', 'B♭m'];
let P = (() => { try { const v = JSON.parse(localStorage.getItem('chordPlan')); if (v && v.sel && v.sel.length && v.n) return v; } catch (e) { } return { sel: [...ORDER], n: 2 }; })();
function planBar(beat) {
  const tl = T.tl, S = T.plan; let start = false;
  if (!S.cur) { S.idx = 0; S.barIn = 0; start = true; }
  else {
    if (S.changed) {
      const i = P.sel.indexOf(S.cur);
      if (i >= 0) { S.idx = i; const last = tl.chords[tl.chords.length - 1]; if (P.n * 4 > last.len) S.repad = true; last.len = P.n * 4; }   // 今のコードが残っていれば続ける（長さだけ新しく）
      else { const k = ORDER.indexOf(S.cur); const nx = P.sel.find(c => ORDER.indexOf(c) > k) || P.sel[0]; S.idx = P.sel.indexOf(nx) - 1; S.barIn = P.n; }   // 外れたら曲の順で次の選んだコードへ
    }
    if (++S.barIn >= P.n) { S.barIn = 0; S.idx = (S.idx + 1) % P.sel.length; start = true; S.repad = false; }
  }
  S.changed = false; S.cur = P.sel[S.idx];
  if (start) {
    const last = tl.chords[tl.chords.length - 1];
    if (last && last.start + last.len > beat) last.len = beat - last.start;
    tl.chords.push({ chord: S.cur, start: beat, len: P.n * 4 });
    if (S.idx === 0) tl.cycleStarts.add(beat);
  }
}
function scheduleBeat(beat, t) {
  if (beat < 0) { click(T.bus, t, beat === -4); return; }
  if (!T.tl.backing) return;
  if (T.tl.live && beat % 4 === 0) planBar(beat);
  const c = chordAt(T.tl, beat); if (!c) return;
  kick(T.bus, t); hat(T.bus, t + SPB / 2);
  if (Math.round(beat) % 2 === 1) clap(T.bus, t);   // 2拍目と4拍目に手拍子
  bass(T.bus, CH[c.chord].bass, t + SPB / 2, SPB * 0.42);
  const repad = T.plan && T.plan.repad && beat % 4 === 0;
  if (Math.abs(c.pos - c.start) < 1e-6 || repad) {
    if (T.padG) fadePad(T.padG, t);
    T.padG = pad(T.bus, CH[c.chord].voice, t, (c.start + c.len - c.pos) * SPB);
    if (repad) T.plan.repad = false;
  }
}
function pump() {
  const ahead = ctx.currentTime + 0.12;
  while (T.t0 + T.next * SPB < ahead) {
    if (T.tl.total != null && T.next >= T.tl.total) break;
    scheduleBeat(T.next, T.t0 + T.next * SPB); T.next++;
  }
  if (T.mode === 'rec') autoSave();
  if (T.tl.total != null && ctx.currentTime > T.t0 + T.tl.total * SPB + 0.4) stopAll();
}
function startTransport(tl, mode, countIn, card) {
  stopAll(); audio(); ctx.resume();
  T.tl = tl; T.mode = mode; T.on = true; T.card = card || null; T.padG = null;
  T.bus = ctx.createGain(); T.bus.connect(busB);
  T.lbus = ctx.createGain(); T.lbus.connect(busL);
  T.t0 = ctx.currentTime + 0.1 + (countIn ? 4 * SPB : 0); T.next = countIn ? -4 : 0;
  if (mode === 'play') for (const n of tl.notes) {
    const ts = T.t0 + Math.max(0, n.s) * SPB;
    leadOff(leadOn(T.lbus, n.p, n.v, ts), ts + Math.max(0.05, n.d * SPB));
  }
  T.timer = setInterval(pump, 25); pump();
  if (card) card.classList.add('playing');
  updateGo();
}
function stopAll(extract = false) {
  if (!T.on) return;
  clearInterval(T.timer);
  if (T.mode === 'rec') endTake(extract === true);
  const b = T.bus, l = T.lbus, now = ctx.currentTime;
  b.gain.setTargetAtTime(0, now, 0.02); l.gain.setTargetAtTime(0, now, 0.02);
  setTimeout(() => { b.disconnect(); l.disconnect(); }, 300);
  if (T.card) T.card.classList.remove('playing');
  T.on = false; T.mode = null; T.card = null;
  updateGo();
}

// ================= 録り（ずっと録音 → 止めたら、止める前の良かった所を抜き出す） =================
const R = { open: new Map(), mon: new Map(), held: new Set(), sustain: false, take: null, nextSave: 0, nextKeep: 0 };
const pressed = new Set();
function heardBeat(perfTs) {
  const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : { performanceTime: 0 };
  const p = perfTs ?? performance.now();
  const ct = ts.performanceTime > 0 ? ts.contextTime + (p - ts.performanceTime) / 1000 : ctx.currentTime - (ctx.outputLatency || 0);
  return (ct - T.t0) / SPB;
}
function noteOn(p, v, ts) {
  pressed.add(p);
  if (!ctx) return;
  if (R.mon.has(p)) leadOff(R.mon.get(p));
  R.mon.set(p, leadOn(busL, p, v)); R.held.delete(p);
  if (T.on && T.mode === 'rec' && R.take) {
    const ab = heardBeat(ts); if (ab < -0.3) return;
    if (R.open.has(p)) closeNote(p, ab);
    const n = { p, v, s: ab, d: null };   // s＝録音の頭からの拍
    R.take.notes.push(n); R.open.set(p, n); R.take.dirty = true;
  }
}
function noteOff(p, ts) { pressed.delete(p); if (R.sustain) { R.held.add(p); return; } release(p, ts); }
function release(p, ts) {
  const h = R.mon.get(p); if (h) { leadOff(h); R.mon.delete(p); }
  if (R.open.has(p)) closeNote(p, T.on && T.mode === 'rec' ? heardBeat(ts) : null);
}
function closeNote(p, ab) { const n = R.open.get(p); R.open.delete(p); if (n.d == null) n.d = Math.max(0.03, (ab ?? n.s + 0.25) - n.s); }
function sustain(on, ts) { R.sustain = on; if (!on) { for (const p of [...R.held]) release(p, ts); R.held.clear(); } }

const pad2 = x => String(x).padStart(2, '0');
function localIso(d = new Date()) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`; }
function newId(tag) { const d = new Date(); return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}-${tag}${Math.random().toString(36).slice(2, 6)}`; }
const mmss = sec => `${Math.floor(sec / 60)}:${pad2(Math.floor(sec % 60))}`;
function expandProg(prog, bars) { const out = []; let b = 0; while (b < bars) for (const c of prog) { if (b >= bars) break; const n = Math.min(c.bars, bars - b); out.push({ chord: c.chord, bars: n }); b += n; } return out; }

function startRec() {
  setTempo($('#bpm').value);
  R.open.clear();
  const tl = { chords: [], notes: [], total: null, loop: null, backing: true, live: true, cycleStarts: new Set() };
  T.plan = { cur: null, idx: 0, barIn: 0, changed: false, repad: false };
  R.take = { id: newId('t'), created: localIso(), bpm: BPM, tl, notes: [], dirty: false };
  R.nextSave = 32; R.nextKeep = 4;
  startTransport(tl, 'rec', true);
  if (!midiOk) toast('鍵盤がつながっていません。画面の鍵盤で弾いた音は録音されます');
}
// 弾いた全部は「まるごと」として8小節ごとに上書き保存（落ちても消えない）
function autoSave() {
  const b = heardBeat(); if (!R.take) return;
  if (b >= R.nextSave) { R.nextSave += 32; R.nextKeep = b + 4; if (R.take.dirty) saveTake(R.take, b); }
  else if (b >= R.nextKeep) { R.nextKeep += 4; if (R.take.notes.length) keepLocal(takeObj(R.take, b)); }   // 毎小節、画面の中に控え
}
function takeNotes(tk, now) {
  return tk.notes.map(n => ({ p: n.p, v: n.v, s: +Math.max(0, n.s).toFixed(4), d: +Math.max(0.03, n.d ?? (now - n.s)).toFixed(4) }));
}
function progFrom(tl, a, len) {
  const out = [];
  for (const c of tl.chords) { const s0 = Math.max(c.start, a), e = Math.min(c.start + c.len, a + len); if (e - s0 >= 4) out.push({ chord: c.chord, bars: Math.round((e - s0) / 4) }); }
  return out;
}
function progLabel(prog) { const seq = []; for (const c of prog) if (seq[seq.length - 1] !== c.chord) seq.push(c.chord); const u = [...new Set(seq)]; return u.length === 1 ? u[0] + ' だけ' : seq.slice(0, 4).join('→') + (seq.length > 4 ? '…' : ''); }
function takeObj(tk, now) {
  const notes = takeNotes(tk, now);
  const bars = Math.max(1, Math.ceil(Math.max(now, ...notes.map(n => n.s + n.d)) / 4));
  tk.rev = (tk.rev || 0) + 1;
  return { id: tk.id, created: tk.created, source: 'まるごと', title: '録音 ' + mmss(bars * 4 * 60 / tk.bpm), bpm: tk.bpm, key: 'Fm',
    prog: tk.tl.live ? progFrom(tk.tl, 0, bars * 4) : expandProg(tk.tl.prog, bars), progName: tk.tl.live ? progLabel(progFrom(tk.tl, 0, bars * 4)) : tk.tl.progName, bars, notes, rev: tk.rev };
}
function saveTake(tk, now) {
  if (!tk || !tk.notes.length) return;
  tk.dirty = false;
  push(takeObj(tk, now));
}
function endTake(extract) {
  const tk = R.take; if (!tk) return;
  const now = heardBeat();
  for (const p of [...R.open.keys()]) closeNote(p, now);
  saveTake(tk, now);
  R.take = null;
  if (extract) findGood(tk, now);
}

// ---- 良かった所を探す：8小節の窓を2小節ずつずらして点をつける ----
// くり返している（見つけたら人は何回も弾く）35％・空いていない30％・コードに合う25％・弾き損じが無い10％、止めた時に近いほど高く
const WIN = 32;
function notesIn(ns, a, len = WIN) { return ns.filter(n => n.s >= a - 0.15 && n.s < a + len - 0.15); }
function grid(ns, a) { const g = new Map(); for (const n of ns) { const k = Math.round((n.s - a) * 4); if (!g.has(k)) g.set(k, new Set()); g.get(k).add(pc(n.p)); } return g; }
function sim(A, B) {   // 16分の位置（±1）と音名がどれだけ同じか
  if (!A.size || !B.size) return 0;
  let r = 0, m = 0;
  for (const [k, ps] of A) {
    let hr = false, hm = false;
    for (const kk of [k - 1, k, k + 1]) { const q = B.get(kk); if (!q) continue; hr = true; for (const x of ps) if (q.has(x)) hm = true; }
    if (hr) r++; if (hm) m++;
  }
  const f = x => 2 * x / (A.size + B.size);
  return 0.4 * f(r) + 0.6 * f(m);
}
function scoreTake(notes, tl, endBeat) {
  const isTop = a => tl.cycleStarts ? tl.cycleStarts.has(a) : a % tl.loop === 0;
  const ns = notes.filter(n => n.d > 0.01); if (ns.length < 4) return [];
  const lastEnd = Math.max(...ns.map(n => n.s + n.d));
  const end = Math.min(endBeat, lastEnd + 8);
  const hi = Math.max(0, Math.floor((end + 4 - WIN) / 8) * 8), lo = Math.max(0, hi - 8 * 24);
  const out = [];
  for (let a = lo; a <= hi; a += 8) {
    const w = notesIn(ns, a); if (w.length < 4) continue;
    const coverage = new Set(w.map(n => Math.min(3, Math.floor(Math.max(0, n.s - a) / 8)))).size / 4;
    let hs = 0, hw = 0;
    for (const n of w) { const c = chordAt(tl, Math.max(0, n.s)); const wt = Math.min(2, n.d) + 0.1; hs += wt * (c && CH[c.chord].pcs.includes(pc(n.p)) ? 1 : SCALE.has(pc(n.p)) ? 0.7 : 0); hw += wt; }
    const harmony = hs / hw;
    const so = [...w].sort((x, y) => x.s - y.s); let bad = 0;
    so.forEach((n, i) => { if ((n.d < 0.08 && n.v < 45) || (i >= 2 && n.s - so[i - 2].s < 0.06)) bad++; });
    const clean = 1 - Math.min(1, 2 * bad / w.length);
    const dens = w.length / 8 > 20 ? 0.5 : 1;
    const g = grid(w, a); let rep = 0;
    for (const off of [-WIN, WIN, -16, 16]) {
      const b = a + off; if (b < 0) continue; const w2 = notesIn(ns, b); if (w2.length < 4) continue;
      rep = Math.max(rep, sim(g, grid(w2, b)) * (Math.abs(off) === WIN ? 1 : 0.85));
    }
    rep = Math.max(rep, 0.8 * sim(grid(notesIn(w, a, 16), a), grid(notesIn(w, a + 16, 16), a + 16)));
    const recency = Math.exp(-Math.max(0, (end - (a + WIN)) / 4) / 6);
    const align = isTop(a) ? 1 : a % 16 === 0 ? 0.92 : 0.85;   // コードの1周の頭から始まる方を少し優先
    out.push({ a, score: (0.3 * coverage + 0.25 * harmony + 0.1 * clean + 0.35 * rep) * dens * align * (0.5 + 0.5 * recency), coverage, harmony, rep, recency, done: a + WIN <= end + 2 });
  }
  out.sort((x, y) => y.score - x.score);
  // くり返している時は「1周の頭から始まる、最後まで弾き切った回」を一番に（途中で止めても途中から切らない）
  if (out.length && out[0].rep >= 0.6) {
    const ok = out.filter(c => isTop(c.a) && c.done && c.rep >= 0.8 * out[0].rep).sort((x, y) => y.a - x.a)[0];
    if (ok) out.unshift(...out.splice(out.indexOf(ok), 1));
  }
  const pick = [];
  for (const c of out) { if (pick.every(p => Math.abs(p.a - c.a) >= 16)) pick.push(c); if (pick.length === 3) break; }
  return pick;
}
function cutPhrase(tk, notes, a) {
  const ns = notesIn(notes, a).map(n => { const s = Math.max(0, n.s - a); return { p: n.p, v: n.v, s: +s.toFixed(4), d: +Math.min(n.d, WIN - s).toFixed(4) }; }).filter(n => n.d > 0.01);
  const prog = [];
  for (let b = 0; b < WIN; b += 4) { const cc = chordAt(tk.tl, a + b); if (!cc) break; const c = cc.chord; const l = prog[prog.length - 1]; if (l && l.chord === c) l.bars++; else prog.push({ chord: c, bars: 1 }); }
  return { source: '鍵盤', bpm: tk.bpm, key: 'Fm', prog, progName: prog.map(c => c.chord).join('→'), bars: WIN / 4, notes: ns, take: tk.id, from: a };
}
let F = null;   // いま見せている「見つけた所」
function findGood(tk, now) {
  const notes = takeNotes(tk, now);
  if (notes.length < 4) { if (notes.length) toast('短すぎたので、まるごとだけ残しました'); return; }
  const cands = scoreTake(notes, tk.tl, now);
  if (!cands.length) { toast('良さそうな所が見つかりませんでした（まるごとは残っています）'); return; }
  F = { tk, notes, cands, ci: 0, a: cands[0].a, id: newId('k'), created: localIso(), first: true, ph: null };
  saveFound();
}
function saveFound() {
  const f = F, auto = `自動で抜き出し（録音の ${mmss(f.a * 60 / f.tk.bpm)}〜）`;
  const keepMemo = f.ph && f.ph.memo && !f.ph.memo.startsWith('自動で抜き出し');
  f.rev = (f.rev || 0) + 1;
  const ph = Object.assign(cutPhrase(f.tk, f.notes, f.a), { id: f.id, created: f.created, star: f.ph ? f.ph.star : true, memo: keepMemo ? f.ph.memo : auto, rev: f.rev });
  push(ph).then(ok => {
    f.ph = ph;
    if (f.first) { f.first = false; todayN++; $('#saved').textContent = todayN; toast(ok ? '止める前の良かった所を抜き出して★を付けました' : '★を付けました（保存先が応答しないので、画面の中に控えています）'); }
    if (F === f) { showFound(); if (f.scrolled !== true) { f.scrolled = true; $('#found').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } }
  });
}
function showFound() {
  const box = $('#found'); box.innerHTML = ''; box.hidden = false;
  const lastStart = Math.max(0, Math.floor(Math.max(...F.notes.map(n => n.s)) / 8) * 8);
  const sec = b => mmss(b * 60 / F.tk.bpm);
  const h = document.createElement('div'); h.className = 'fh';
  h.textContent = `止める前の良かった所：録音の ${sec(F.a)}〜${sec(F.a + WIN)}（8小節）` + (F.cands.length > 1 ? `　候補 ${F.ci + 1} / ${F.cands.length}` : '');
  const c = card(F.ph, { onTrash: () => { box.hidden = true; F = null; } });
  const row = document.createElement('div'); row.className = 'row';
  const mk = (t, fn) => { const b = document.createElement('button'); b.textContent = t; b.onclick = fn; row.appendChild(b); };
  mk('◀ 2小節前から', () => { if (F.a >= 8) { F.a -= 8; saveFound(); } });
  mk('2小節後から ▶', () => { if (F.a + 8 <= lastStart) { F.a += 8; saveFound(); } });
  if (F.cands.length > 1) mk('別の候補', () => { F.ci = (F.ci + 1) % F.cands.length; F.a = F.cands[F.ci].a; saveFound(); });
  const tip = document.createElement('span'); tip.className = 'hint2';
  tip.textContent = 'ずれていたら、ずらすと同じ★が上書きされます。弾いた全部はライブラリの「まるごと」に残っています。';
  row.appendChild(tip);
  box.append(h, c, row);
}
function updateGo() {
  const rec = T.on && T.mode === 'rec';
  $('#go').textContent = rec ? '■ とめる（良かった所を抜き出す）' : '▶ はじめる'; $('#go').classList.toggle('stop', rec);
  $('#songPlay').textContent = T.on && T.mode === 'play' && T.song ? '■ とめる' : '▶ 通して聴く';
}

// ================= 鍵盤（MIDI） =================
let midiOk = false;
async function initMIDI() {
  const el = $('#midi');
  if (!navigator.requestMIDIAccess) { el.textContent = '画面の鍵盤で弾けます（本物の鍵盤は、パソコンの Chrome で使えます）'; return; }
  try {
    const acc = await navigator.requestMIDIAccess();
    const bind = () => {
      const ns = [];
      for (const inp of acc.inputs.values()) { inp.onmidimessage = onMidi; ns.push(inp.name); }
      el.textContent = ns.length ? '鍵盤：' + ns.join('、') : '鍵盤：つながっていません（挿せば自動で使えます）';
      el.classList.toggle('ok', ns.length > 0); midiOk = ns.length > 0;
    };
    bind(); acc.onstatechange = bind;
  } catch (e) { el.textContent = '鍵盤の使用が許可されていません（アドレス欄の左のマークから許可）'; }
}
function onMidi(e) {
  const [st, d1, d2] = e.data, ty = st & 0xF0;
  if (ty === 0x90 && d2 > 0) noteOn(d1, d2, e.timeStamp);
  else if (ty === 0x80 || (ty === 0x90 && d2 === 0)) noteOff(d1, e.timeStamp);
  else if (ty === 0xB0 && d1 === 64) sustain(d2 >= 64, e.timeStamp);
}

// ================= 絵 =================
function fit(cv) {
  const r = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
  const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); return [g, w, h];
}
const isBlack = p => [1, 3, 6, 8, 10].includes(pc(p));
let octShift = 0;
function kbRange() { return $('#kb').clientWidth < 620 ? [60 + octShift * 12, 77 + octShift * 12] : [48, 84]; }
// 画面の鍵盤を指・マウスで弾く（何本でも同時に。すべらせると次の音へ移る）
function keyAt(x, y) {
  const cv = $('#kb'), w = cv.clientWidth, h = cv.clientHeight, [lo, hi] = kbRange(), whites = []; for (let p = lo; p <= hi; p++) if (!isBlack(p)) whites.push(p);
  const ww = w / whites.length;
  if (y < h * 0.6) for (let i = 0; i < whites.length; i++) { const b = whites[i] + 1; if (b <= hi && isBlack(b)) { const x0 = (i + 1) * ww - ww * 0.36; if (x >= x0 && x <= x0 + ww * 0.72) return b; } }
  return whites[Math.max(0, Math.min(whites.length - 1, Math.floor(x / ww)))];
}
function initTouch() {
  const cv = $('#kb'), F_ = new Map();
  const pos = e => { const r = cv.getBoundingClientRect(); return keyAt(e.clientX - r.left, e.clientY - r.top); };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); audio(); if (ctx.state !== 'running') ctx.resume(); try { cv.setPointerCapture(e.pointerId); } catch (x) { } const p = pos(e); F_.set(e.pointerId, p); noteOn(p, 92, e.timeStamp); });
  cv.addEventListener('pointermove', e => { if (!F_.has(e.pointerId)) return; const p = pos(e), q = F_.get(e.pointerId); if (p !== q) { F_.set(e.pointerId, p); if (![...F_.values()].filter((v, i, a) => v === q).length) noteOff(q, e.timeStamp); noteOn(p, 92, e.timeStamp); } });
  const up = e => { if (!F_.has(e.pointerId)) return; const p = F_.get(e.pointerId); F_.delete(e.pointerId); noteOff(p, e.timeStamp); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => cv.addEventListener(n, up)); cv.addEventListener('contextmenu', e => e.preventDefault());
  $('#octD').onclick = () => { octShift = Math.max(-2, octShift - 1); }; $('#octU').onclick = () => { octShift = Math.min(2, octShift + 1); };
}
function drawKeyboard(chord) {
  const [g, w, h] = fit($('#kb')); g.clearRect(0, 0, w, h);
  const [lo, hi] = kbRange(), whites = []; for (let p = lo; p <= hi; p++) if (!isBlack(p)) whites.push(p);
  const ww = w / whites.length, cp = chord ? CH[chord].pcs : [];
  const kind = p => cp.includes(pc(p)) ? 'chord' : SCALE.has(pc(p)) ? 'scale' : 'out';
  const label = (txt, x, y, col, size) => { g.fillStyle = col; g.font = size + 'px sans-serif'; g.textAlign = 'center'; g.fillText(txt, x, y); };
  whites.forEach((p, i) => {
    const k = kind(p), x = i * ww;
    g.fillStyle = pressed.has(p) ? '#7fd3ff' : k === 'chord' ? '#f0c25a' : k === 'scale' ? '#e9e2d2' : '#57524a';
    g.fillRect(x + 1, 0, ww - 2, h);
    if (k === 'out') label('×', x + ww / 2, h - 9, '#2b2822', 12); else label(JA[pc(p)], x + ww / 2, h - 9, '#1a1408', 11);
    if (pc(p) === 0) label('C' + (p / 12 - 1), x + ww / 2, h - 24, '#7a715f', 9);
  });
  whites.forEach((p, i) => {
    const b = p + 1; if (b > hi || !isBlack(b)) return;
    const k = kind(b), x = (i + 1) * ww - ww * 0.32, bw = ww * 0.64, bh = h * 0.6;
    g.fillStyle = '#0c0a07'; g.fillRect(x - 1, 0, bw + 2, bh + 1);
    g.fillStyle = pressed.has(b) ? '#7fd3ff' : k === 'chord' ? '#d9a63a' : '#1f1c17'; g.fillRect(x, 0, bw, bh);
    if (k === 'chord') label(JA[pc(b)], x + bw / 2, bh - 7, '#1a1408', 10);
    else if (k === 'scale') label(JA[pc(b)], x + bw / 2, bh - 7, '#e9e2d2', 10);
    else label('×', x + bw / 2, bh - 7, '#6b6352', 11);
  });
}
// 音の絵（コードの帯＋音）。notes の s,d は拍
function drawRoll(cv, tl, opt = {}) {
  const [g, w, h] = fit(cv); g.clearRect(0, 0, w, h);
  const total = opt.total || tl.total || tl.loop || 32;
  const ps = tl.notes.map(n => n.p);
  let lo = ps.length ? Math.min(...ps) - 2 : 55, hi = ps.length ? Math.max(...ps) + 2 : 79;
  if (hi - lo < 18) { const m = (hi + lo) / 2; lo = Math.floor(m - 9); hi = Math.ceil(m + 9); }
  const X = b => (b / total) * w, rowH = h / (hi - lo + 1), Y = p => h - (p - lo + 1) * rowH;
  tl.chords.forEach((c, i) => {
    g.fillStyle = opt.sel === i ? 'rgba(240,194,90,0.18)' : (i % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.05)');
    g.fillRect(X(c.start), 0, X(c.len), h);
    g.fillStyle = opt.sel === i ? '#f0c25a' : '#6b6352'; g.font = '11px sans-serif'; g.textAlign = 'left';
    g.fillText(c.chord, X(c.start) + 4, 12);
  });
  g.strokeStyle = 'rgba(255,255,255,0.06)';
  for (let b = 0; b <= total; b += 4) { g.beginPath(); g.moveTo(X(b), 0); g.lineTo(X(b), h); g.stroke(); }
  for (const n of tl.notes) {
    const c = tl.chords.find(c => n.s >= c.start - 0.01 && n.s < c.start + c.len);
    g.fillStyle = c && CH[c.chord].pcs.includes(pc(n.p)) ? '#f0c25a' : SCALE.has(pc(n.p)) ? '#d9d2c0' : '#e0644f';
    g.fillRect(X(Math.max(0, n.s)), Y(n.p), Math.max(2, X(n.d) - 1), Math.max(2, rowH - 1));
  }
  if (opt.playhead != null && opt.playhead >= 0) { g.fillStyle = '#ffffff'; g.fillRect(X(opt.playhead), 0, 1.5, h); }
}

// ================= 画面の更新 =================
function previewChords() { const out = []; for (let b = 0, i = 0; b < 32; b += P.n * 4, i++) out.push({ chord: P.sel[i % P.sel.length], start: b, len: Math.min(P.n * 4, 32 - b) }); return out; }
// コードの選び方（ボタン）：全部ついている時に1つ押すとそれだけ。あとは押すたびに足す／外す。録音は止めず、次の小節から効く
function setPlan(sel, n) {
  P = { sel: ORDER.filter(c => sel.includes(c)), n }; localStorage.setItem('chordPlan', JSON.stringify(P));
  document.querySelectorAll('.cb').forEach(b => b.classList.toggle('on', P.sel.includes(b.dataset.c)));
  document.querySelectorAll('.nb').forEach(b => b.classList.toggle('on', +b.dataset.n === P.n));
  frame.cleared = false;
  if (T.on && T.mode === 'rec' && T.plan) { T.plan.changed = true; toast(`次の小節から：${P.sel.length === 1 ? P.sel[0] + ' だけ' : P.sel.join('→')}（${P.n}小節ずつ）`); }
}
let curTab = 'play';
function frame() {
  requestAnimationFrame(frame);
  if (curTab === 'play') {
    let chord, next = '', nin = '', bar = '–', cur = null;
    const rec = T.on && T.mode === 'rec';
    if (rec) {
      const b = heardBeat();
      const c = b >= 0 ? chordAt(T.tl, b) : null;
      if (!c) { $('#cName').textContent = b < 0 ? ['いち', 'に', 'さん', 'し'][Math.max(0, Math.min(3, Math.floor(b + 4)))] : P.sel[0]; chord = (T.plan && T.plan.cur) || P.sel[0]; }
      else {
        chord = c.chord; $('#cName').textContent = chord;
        const i = P.sel.indexOf(chord);
        if (P.sel.length === 1 && i === 0) { next = chord; nin = 'ずっと同じ'; }
        else { next = i >= 0 ? P.sel[(i + 1) % P.sel.length] : P.sel[0]; nin = 'あと ' + Math.ceil(c.start + c.len - b) + ' 拍'; }
        bar = (Math.floor((b - c.start) / 4) + 1) + ' / ' + (c.len / 4);
        const c0 = Math.floor(b / 32) * 32;
        const chs = T.tl.chords.filter(x => x.start < c0 + 32 && x.start + x.len > c0).map(x => ({ chord: x.chord, start: Math.max(x.start, c0) - c0, len: Math.min(x.start + x.len, c0 + 32) - Math.max(x.start, c0) }));
        const ns = R.take ? notesIn(R.take.notes, c0, 32).map(n => ({ ...n, s: n.s - c0, d: n.d ?? Math.max(0.05, b - n.s) })) : [];
        cur = { tl: { chords: chs, notes: ns, loop: 32 }, ph: b - c0 };
      }
    } else {
      chord = P.sel[0]; $('#cName').textContent = chord;
      next = P.sel.length > 1 ? P.sel[1] : chord; nin = P.sel.length > 1 ? P.n + '小節ごとに替わる' : 'ずっと同じ';
    }
    $('#cNotes').textContent = '一番合う音：' + names(chord);
    $('#recT').textContent = rec ? '● 録音中 ' + mmss(Math.max(0, heardBeat()) * SPB) : '';
    $('#nName').textContent = next; $('#nIn').textContent = nin; $('#barN').textContent = bar;
    drawKeyboard(chord);
    if (cur) drawRoll($('#live'), cur.tl, { playhead: cur.ph });
    else if (!frame.cleared) { drawRoll($('#live'), { chords: previewChords(), notes: [], loop: 32 }); }
    frame.cleared = !!cur ? false : true;
  }
  if (T.on && T.mode === 'play') {
    const b = (ctx.currentTime - (ctx.outputLatency || 0) - T.t0) / SPB;
    if (T.card && T.card._draw) T.card._draw(b);
    if (T.song) drawSong(b);
  }
}

// ================= ライブラリ =================
let LIB = [], libDirty = true, shown = 40, todayN = 0, humTried = false;
async function loadLib() {
  try { const l = await api('/api/list'); if (Array.isArray(l)) { LIB = l; libDirty = false; } } catch (e) { setSaveState(false); }
  const today = localIso().slice(0, 10);
  todayN = LIB.filter(p => p.source === '鍵盤' && (p.created || '').slice(0, 10) === today).length;
  $('#saved').textContent = todayN; $('#libN').textContent = LIB.length ? `(${LIB.length})` : '';
  renderLib(); renderSong();
}
function tlOf(ph, seg, backing) {
  if (ph.prog && seg != null) {
    const c = progToChords(ph.prog)[seg];
    const notes = ph.notes.filter(n => n.s >= c.start - 0.01 && n.s < c.start + c.len).map(n => ({ ...n, s: n.s - c.start, d: Math.min(n.d, c.start + c.len - n.s) }));
    return { chords: [{ chord: c.chord, start: 0, len: c.len }], notes, total: c.len, backing };
  }
  const total = (ph.bars || 8) * 4;
  return { chords: ph.prog ? progToChords(ph.prog) : [], notes: ph.notes, total, backing };
}
function when(ph) { const d = new Date(ph.recorded || ph.created); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
function renderLib() {
  const fs = $('#fStar').value, src = $('#fSrc').value, ch = $('#fChord').value;
  const list = LIB.filter(p => (!fs || p.star) && (!src || p.source === src) &&
    (!ch || (p.prog && progToChords(p.prog).some(c => c.chord === ch && p.notes.some(n => n.s >= c.start - 0.01 && n.s < c.start + c.len)))));
  const box = $('#cards'); box.innerHTML = '';
  if (!list.length) box.innerHTML = '<div class="hint">まだありません。「弾く」で伴奏を流して弾くと、ここに貯まります。</div>';
  list.slice(0, shown).forEach(ph => box.appendChild(card(ph)));
  $('#more').style.display = list.length > shown ? 'block' : 'none';
}
function card(ph, opts = {}) {
  const el = document.createElement('div'); el.className = 'card';
  const head = document.createElement('div'); head.className = 'ch';
  head.innerHTML = `<span>${when(ph)}</span><span class="src"></span><span></span>`;
  head.children[1].textContent = ph.source + (ph.title ? '「' + ph.title + '」' : '');
  head.children[2].textContent = ph.progName || '';
  const cv = document.createElement('canvas');
  const row = document.createElement('div'); row.className = 'row';
  el.append(head, cv, row);
  let sel = null;
  const full = tlOf(ph, null, true);
  el._draw = b => drawRoll(cv, full, { sel, playhead: b != null ? (T.card === el && T._seg != null ? b + full.chords[T._seg].start : b) : null });
  requestAnimationFrame(() => el._draw(null));
  cv.onclick = e => {
    if (!ph.prog) return;
    const x = e.offsetX / cv.clientWidth * full.total;
    const i = full.chords.findIndex(c => x >= c.start && x < c.start + c.len);
    sel = sel === i ? null : i; addBtn.textContent = sel == null ? '＋曲へ' : `＋曲へ（${full.chords[sel].chord} の部分だけ）`;
    el._draw(null);
  };
  const btn = (t, f, cls) => { const b = document.createElement('button'); b.textContent = t; if (cls) b.className = cls; b.onclick = f; row.appendChild(b); return b; };
  const play = backing => { if (T.on && T.card === el) { stopAll(); return; } T.song = false; T._seg = sel; stopAll(); setTempo(ph.bpm || 125); startTransport(tlOf(ph, sel, backing), 'play', false, el); };
  if (ph.prog) btn('▶ 伴奏つき', () => play(true));
  btn('▶ メロディーだけ', () => play(false));
  if (ph.audio) {
    const au = new Audio('/' + ph.audio);
    btn('▶ 元の鼻歌', () => { if (au.paused) { au.currentTime = 0; au.play(); } else au.pause(); });
  }
  const star = btn(ph.star ? '★' : '☆', async () => { ph.star = !ph.star; star.textContent = ph.star ? '★' : '☆'; star.classList.toggle('on', ph.star); await api('/api/update', { id: ph.id, star: ph.star }); }, 'star' + (ph.star ? ' on' : ''));
  const addBtn = btn('＋曲へ', () => { SONG.items.push({ id: ph.id, seg: sel }); saveSong(); toast('曲に足しました（' + SONG.items.length + ' 個目）'); });
  btn('MIDI', () => api('/api/reveal', { id: ph.id }));
  let armed = false;
  const del = btn('ゴミ箱', async () => {
    if (!armed) { armed = true; del.textContent = 'もう一度で捨てる'; setTimeout(() => { armed = false; del.textContent = 'ゴミ箱'; }, 3000); return; }
    await api('/api/trash', { id: ph.id }); LIB = LIB.filter(p => p !== ph); el.remove(); if (opts.onTrash) opts.onTrash(); toast('ゴミ箱に移しました（data/trash に残っています）');
  });
  const memo = document.createElement('input'); memo.type = 'text'; memo.placeholder = 'メモ'; memo.value = ph.memo || '';
  memo.onchange = () => { ph.memo = memo.value; api('/api/update', { id: ph.id, memo: ph.memo }); };
  row.appendChild(memo);
  return el;
}
async function humScan(quiet) {
  const r = await api('/api/hum/scan', {});
  if (!r.ok) { if (!quiet) toast(r.error || '取り込めませんでした'); return; }
  if (r.added) { toast(`鼻歌を ${r.added} 本取り込みました`); await loadLib(); }
  else if (!quiet) toast(r.waiting ? `iCloud から届くのを待っている録音が ${r.waiting} 本あります` : '新しい「メロ」の録音はありません');
}

// ================= 曲 =================
let SONG = JSON.parse(localStorage.getItem('song') || '{"name":"曲の下書き","items":[]}');
function saveSong() { localStorage.setItem('song', JSON.stringify(SONG)); renderSong(); }
function songTL() {
  const chords = [], notes = []; let pos = 0;
  for (const it of SONG.items) {
    const ph = LIB.find(p => p.id === it.id); if (!ph) continue;
    const t = tlOf(ph, it.seg, true);
    t.chords.forEach(c => chords.push({ ...c, start: c.start + pos }));
    t.notes.forEach(n => notes.push({ ...n, s: n.s + pos }));
    pos += t.total;
  }
  return { chords, notes, total: pos, backing: true };
}
function songBpm() { const it = SONG.items.find(it => LIB.some(p => p.id === it.id)); const ph = it && LIB.find(p => p.id === it.id); return (ph && ph.bpm) || 125; }
function drawSong(b) { drawRoll($('#songRoll'), songTL(), { playhead: b }); }
function renderSong() {
  $('#songName').value = SONG.name;
  const ol = $('#songList'); ol.innerHTML = '';
  SONG.items.forEach((it, i) => {
    const ph = LIB.find(p => p.id === it.id);
    const li = document.createElement('li');
    const label = ph ? `${when(ph)} ${ph.source}` + (ph.prog && it.seg != null ? `（${progToChords(ph.prog)[it.seg].chord} の部分）` : `（${ph.bars || 8}小節）`) + (ph.memo ? ' ' + ph.memo : '') : '（見つかりません）';
    li.textContent = label;
    const mk = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; li.appendChild(b); };
    mk('↑', () => { if (i > 0) { [SONG.items[i - 1], SONG.items[i]] = [SONG.items[i], SONG.items[i - 1]]; saveSong(); } });
    mk('↓', () => { if (i < SONG.items.length - 1) { [SONG.items[i + 1], SONG.items[i]] = [SONG.items[i], SONG.items[i + 1]]; saveSong(); } });
    mk('✕', () => { SONG.items.splice(i, 1); saveSong(); });
    ol.appendChild(li);
  });
  if (curTab === 'song') drawSong(null);
}

// ================= つなぐ =================
document.querySelectorAll('nav button').forEach(b => b.onclick = async () => {
  document.querySelectorAll('nav button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x.id === b.dataset.tab));
  curTab = b.dataset.tab; frame.cleared = false;
  if (curTab === 'lib') { if (libDirty) await loadLib(); else renderLib(); if (!humTried) { humTried = true; humScan(true); } }
  if (curTab === 'song') { if (libDirty) await loadLib(); renderSong(); }
});
document.querySelectorAll('.cb').forEach(b => b.onclick = () => {
  const c = b.dataset.c;
  if (P.sel.length === ORDER.length) return setPlan([c], P.n);
  if (P.sel.includes(c)) { if (P.sel.length > 1) setPlan(P.sel.filter(x => x !== c), P.n); }
  else setPlan([...P.sel, c], P.n);
});
$('#cAll').onclick = () => setPlan([...ORDER], P.n);
document.querySelectorAll('.nb').forEach(b => b.onclick = () => setPlan(P.sel, +b.dataset.n));
setPlan(P.sel, P.n);
for (const t of TEMPOS) { const o = document.createElement('option'); o.value = t; o.textContent = t + (t === 125 ? '（今の曲）' : ''); $('#bpm').appendChild(o); }
$('#bpm').value = localStorage.getItem('bpm') || '125';
$('#bpm').onchange = () => { localStorage.setItem('bpm', $('#bpm').value); if (T.on && T.mode === 'rec') { stopAll(false); startRec(); } };
$('#go').onclick = () => { if (T.on && T.mode === 'rec') stopAll(true); else startRec(); };
$('#vB').oninput = applyVol; $('#vL').oninput = applyVol;
['#fStar', '#fSrc', '#fChord'].forEach(s => $(s).onchange = () => { shown = 40; renderLib(); });
$('#more').onclick = () => { shown += 40; renderLib(); };
$('#humScan').onclick = () => humScan(false);
$('#songName').onchange = () => { SONG.name = $('#songName').value || '曲の下書き'; saveSong(); };
$('#songPlay').onclick = () => { if (T.on && T.song) { stopAll(); T.song = false; updateGo(); return; } if (!SONG.items.length) return toast('まだ空です'); T.song = true; stopAll(); setTempo(songBpm()); startTransport(songTL(), 'play', false, null); };
$('#songExport').onclick = async () => { if (!SONG.items.length) return toast('まだ空です'); const r = await api('/api/export', { ...SONG, bpm: songBpm() }); toast(r.ok ? 'MIDI を書き出して Finder に出しました' : '書き出しに失敗：' + (r.error || '')); };
let clearArmed = false;
$('#songClear').onclick = () => { if (!clearArmed) { clearArmed = true; $('#songClear').textContent = 'もう一度で空にする'; setTimeout(() => { clearArmed = false; $('#songClear').textContent = '空にする'; }, 3000); return; } SONG.items = []; saveSong(); };
window.addEventListener('keydown', e => { if (e.code === 'Space' && curTab === 'play' && e.target.tagName !== 'INPUT') { e.preventDefault(); $('#go').click(); } });
window.__test = { noteOn: (p, v = 90) => noteOn(p, v), noteOff: p => noteOff(p),
  state: () => ({ T: { on: T.on, mode: T.mode }, take: R.take ? R.take.notes.length : null, found: F ? { a: F.a, cands: F.cands } : null }),
  score: (notes, key, end) => { const prog = progOf(key), chords = progToChords(prog); return scoreTake(notes, { chords, loop: chords.reduce((a, c) => a + c.len, 0), prog }, end); } };
document.addEventListener("pointerdown", () => { audio(); if (ctx.state !== "running") ctx.resume(); });
setInterval(() => { if (pendingKeys().length) flushPending(); }, 5000);
window.addEventListener('beforeunload', e => { if (pendingKeys().length || (T.on && T.mode === 'rec')) { e.preventDefault(); e.returnValue = ''; } });
initTouch(); initMIDI(); flushPending().then(loadLib); requestAnimationFrame(frame);

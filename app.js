'use strict';
// メロディー帳：伴奏を流す → 鍵盤で弾いた音をぜんぶ残す → ライブラリ → 曲
let BPM = 125, SPB = 60 / BPM;
function setTempo(b) { BPM = +b || 125; SPB = 60 / BPM; }
const JA = ['ド', 'レ♭', 'レ', 'ミ♭', 'ミ', 'ファ', 'ソ♭', 'ソ', 'ラ♭', 'ラ', 'シ♭', 'シ'];
const NOTE_PC = { 'C': 0, 'C♯': 1, 'D♭': 1, 'D': 2, 'D♯': 3, 'E♭': 3, 'E': 4, 'F': 5, 'F♯': 6, 'G♭': 6, 'G': 7, 'G♯': 8, 'A♭': 8, 'A': 9, 'A♯': 10, 'B♭': 10, 'B': 11 };
const QUAL = { 'm': [0, 3, 7], '': [0, 4, 7], 'm7': [0, 3, 7, 10], 'maj7': [0, 4, 7, 11], '7': [0, 4, 7, 10], 'm9': [0, 3, 7, 10, 14], 'sus4': [0, 5, 7], 'dim': [0, 3, 6], '7♯5': [0, 4, 8, 10], 'm7♭5': [0, 3, 6, 10] };
const QNAME = { 'm': 'マイナー（m）', '': 'メジャー', 'm7': 'm7', 'maj7': 'maj7', '7': '7', 'm9': 'm9', 'sus4': 'sus4', 'dim': 'dim', '7♯5': '7♯5（引っ張る）', 'm7♭5': 'm7♭5' };
function makeChord(name) {
  const m = /^([A-G][♭♯]?)(.*)$/.exec(name || ''); if (!m || !(m[1] in NOTE_PC) || !(m[2] in QUAL)) return null;
  const root = NOTE_PC[m[1]], pcs = QUAL[m[2]].map(i => (root + i) % 12);
  return { pcs, voice: pcs.map(p => 46 + ((p - 46) % 12 + 12) % 12).sort((a, b) => a - b), bass: 29 + ((root - 29) % 12 + 12) % 12 };
}
// キー（合う音）。'none'＝どの音も自由
const MIN_ = ['Cm', 'C♯m', 'Dm', 'E♭m', 'Em', 'Fm', 'F♯m', 'Gm', 'G♯m', 'Am', 'B♭m', 'Bm'], MAJ_ = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const keyName = k => k.endsWith('m') ? k.slice(0, -1) + ' マイナー' : k + ' メジャー';
const keyRoot = k => NOTE_PC[k.replace('m', '')], keyMinor = k => k.endsWith('m');
const scaleOf = k => k === 'none' ? new Set([...Array(12).keys()]) : new Set((keyMinor(k) ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map(i => (keyRoot(k) + i) % 12));
const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'], FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const useSharp = k => ['Em', 'Bm', 'F♯m', 'C♯m', 'G♯m', 'G', 'D', 'A', 'E', 'B'].includes(k);
// そのキーでふつうに使うコード（seven＝4つ重ね）
function diatonic(k, seven) {
  const N = useSharp(k) ? SHARP : FLAT, R0 = keyRoot(k);
  const t = keyMinor(k) ? [[0, 'm', 'm7'], [3, '', 'maj7'], [5, 'm', 'm7'], [7, 'm', 'm7'], [8, '', 'maj7'], [10, '', '7'], [7, '', '7']] : [[0, '', 'maj7'], [2, 'm', 'm7'], [4, 'm', 'm7'], [5, '', 'maj7'], [7, '', '7'], [9, 'm', 'm7']];
  return t.map(([d, a, b]) => N[(R0 + d) % 12] + (seven ? b : a));
}
let SCALE = scaleOf('none');
const CH = new Proxy({
  'Fm':  { pcs: [5, 8, 0],  voice: [53, 56, 60], bass: 41 },
  'E♭':  { pcs: [3, 7, 10], voice: [51, 55, 58], bass: 39 },
  'D♭':  { pcs: [1, 5, 8],  voice: [49, 53, 56], bass: 37 },
  'B♭m': { pcs: [10, 1, 5], voice: [46, 49, 53], bass: 34 },
}, { get: (t, k) => typeof k !== 'string' ? t[k] : k in t ? t[k] : (t[k] = makeChord(k)) });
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
// ================= 画面を何個開いても、ぶつからないように（12-30 So） =================
// ・1枚ごとに名札（TAB）を持ち、途中の控えは名札ごとに分ける
// ・鍵盤の音は、録音中の画面 → 無ければ最後に触った画面、の1つだけに入る
// ・どこかで録音を始めたら、ほかの画面は保存して止まる（再生を始めた時は、録音中の画面は止めない）
const INST = Math.random().toString(36).slice(2, 10), LK = navigator.locks, BCH = window.BroadcastChannel ? new BroadcastChannel('melody') : null;
let TAB = sessionStorage.getItem('tab') || INST;
const holdTab = id => new Promise(r => { LK.request('tab:' + id, { ifAvailable: true }, l => { r(!!l); return l ? new Promise(() => { }) : null; }).catch(() => r(true)); });
const TABOK = (async () => { if (LK && !(await holdTab(TAB))) { await new Promise(r => setTimeout(r, 350)); if (!(await holdTab(TAB))) { TAB = INST; await holdTab(TAB); } } sessionStorage.setItem('tab', TAB); })();          // 画面を複製すると名札も写るので、使われていたら新しくする
async function tabsLive() { if (!LK) return null; try { return new Set((await LK.query()).held.map(l => l.name).filter(n => n.startsWith('tab:')).map(n => n.slice(4))); } catch (e) { return null; } }
// もう開いていない画面が残した控え（新しい順）。古い版の名札なしの控えも含む
async function tabLeft(base) { const live = await tabsLive(), o = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k !== base && !k.startsWith(base + ':')) continue; const id = k === base ? '' : k.slice(base.length + 1); if (id !== TAB && (id === '' || live && !live.has(id))) { let at = 0; try { at = JSON.parse(localStorage.getItem(k)).at || 0; } catch (e) { } o.push({ k, at }); } } return o.sort((a, b) => b.at - a.at).map(x => x.k); }
const FR = { front: { tab: '', at: 0 }, rec: { tab: '', at: 0 }, t0: 0, sess: 0 };
const frNew = (k, v) => { if (v && typeof v.at === 'number' && v.at > FR[k].at) FR[k] = { tab: String(v.tab || ''), at: v.at }; }, frRead = () => { for (const k of ['front', 'rec']) try { frNew(k, JSON.parse(localStorage.getItem('fr-' + k))); } catch (e) { } };
const frRec = () => { frRead(); return FR.rec.tab && Date.now() - FR.rec.at < 8000 ? FR.rec.tab : ''; }, frMine = () => { const r = frRec(); return r ? r === TAB : !FR.front.tab || FR.front.tab === TAB; };
const frSrv = body => { if (typeof seCan === 'function' && !seCan()) return Promise.resolve(null); const c = new AbortController(), t = setTimeout(() => c.abort(), 1500); return fetch((window.WEBAPI ? 'http://127.0.0.1:8765' : '') + '/api/front' + (body ? '' : `?tab=${TAB}&midi=${midiOk ? 1 : 0}&n=${FR.n || 0}&all=${FR.all || 0}&mine=${frMine() ? 1 : 0}&vis=${document.hidden ? 0 : 1}&st=${encodeURIComponent(FR.st || '')}&ver=${window.VER || ''}`), { ...(body ? { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } } : {}), signal: c.signal, ...(window.WEBAPI ? { targetAddressSpace: 'loopback' } : {}) }).then(r => r.json()).catch(() => null).finally(() => clearTimeout(t)); };          // 別のブラウザの画面とは、Mac を通して譲り合う
function frSet(k, tab) { FR[k] = { tab, at: Math.max(Date.now(), FR[k].at + 1) }; try { localStorage.setItem('fr-' + k, JSON.stringify(FR[k])); } catch (e) { } if (BCH) BCH.postMessage({ k, v: FR[k] }); frSrv({ [k]: FR[k] }); }
function frClaim() { if (!midiOk) return; frRead();          // 鍵盤が使えない画面は、鍵盤を取らない
  if (FR.front.tab !== TAB) frSet('front', TAB); frShow(); }
function frShow() { const el = $('#midi'); if (!el || !midiOk) return; el.textContent = frMine() ? '● ' + FR.names : FR.names + '（いまは別の画面に入ります）'; el.classList.toggle('ok', frMine()); }
function frYield(rec) {          // ほかの画面が録音か再生を始めた
  if (!T.on && !(rec && SE.on)) return; if (!rec && (T.mode === 'rec' || ED.rec)) return; const wasRec = T.mode === 'rec' || !!ED.rec;
  if (rec && SE.on) { seEnd(true); toast('別の画面で録音を始めたので、ここは保存して止めました'); return; }
  if (T.mode === 'edit') edStop(); else stopAll(T.mode === 'rec'); if (wasRec) toast('別の画面で録音を始めたので、ここは保存して止めました');
}
function frGot(k, v) { const old = FR.rec.at, was = FR.rec.tab; frNew(k, v); if (k === 'rec' && FR.rec.tab && FR.rec.tab !== TAB && (FR.rec.at > old && FR.rec.tab !== was) && Date.now() - FR.rec.at < 8000) frYield(true); frShow(); }
if (BCH) BCH.onmessage = e => { const m = e.data || {}; if (m.k === 'front' || m.k === 'rec') frGot(m.k, m.v); else if (m.k === 'play' && m.tab !== TAB) frYield(false); else if (m.k === 'lib') { libDirty = true; if (!document.hidden && curTab !== 'play' && !edOpenNow() && !T.on) loadLib(); } };
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => frClaim(), true);
window.addEventListener('focus', () => frClaim());
window.addEventListener('pagehide', () => { frRead(); if (FR.rec.tab === TAB) frSet('rec', ''); if (FR.front.tab === TAB) frSet('front', ''); });
setInterval(async () => { if (FR.rec.tab === TAB && T.on) frSet('rec', TAB); if (document.hidden && !T.on && !SE.on) return; const j = await frSrv(); if (j && j.rec) { frGot('rec', j.rec); frGot('front', j.front); } frShow(); }, 2000);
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
      libDirty = true; setSaveState(true); if (BCH) BCH.postMessage({ k: 'lib' }); return true;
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
  if (ok && !n) { el.className = 'okst'; el.textContent = ''; }
  else { el.className = 'ngst'; el.textContent = msg || `Mac に届いていません（${n}件、画面の中に控えあり）`; }
}
const progOf = key => PROGS[key].seq.map(([chord, bars]) => ({ chord, bars }));
function progToChords(prog, off = 0) { const out = []; let b = off; for (const c of prog) { out.push({ chord: c.chord, start: b, len: c.bars * 4 }); b += c.bars * 4; } return out; }

// ================= 音 =================
let ctx = null, busB, busL, noiseBuf;
function audio() {
  if (ctx) return ctx;
  ctx = new AudioContext({ latencyHint: 'interactive' });
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.connect(ctx.destination);
  const master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp); window.MASTER = master;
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
// ベース：丸い低音（下のサイン波＋少しだけ倍音。小さいスピーカーでも聞こえるように）
function bassNote(out, m, v, t, d) {
  const g = ctx.createGain(), f = ctx.createBiquadFilter(), a = 0.34 * (0.5 + 0.5 * v / 110); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.setTargetAtTime(420, t, 0.12); f.connect(g).connect(out);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.012); g.gain.setTargetAtTime(a * 0.82, t + 0.05, 0.4); g.gain.setValueAtTime(a * 0.82, t + Math.max(0.05, d - 0.02)); g.gain.linearRampToValueAtTime(0, t + Math.max(0.07, d) + 0.05);
  for (const [ty, r, k] of [['sine', 1, 1], ['triangle', 1, 0.45], ['sawtooth', 1, 0.16], ['sine', 2, 0.16]]) { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = ty; o.frequency.value = mtof(m) * r; q.gain.value = k; o.connect(q).connect(f); o.start(t); o.stop(t + Math.max(0.07, d) + 0.08); }
}
// コードの1音：やわらかい鍵盤＋うすいのこぎり波。1音ずつ鳴らすので、音を足す・抜くとそのまま聞こえる
function chordNote(out, m, k, t, d) {
  const g = ctx.createGain(), f = ctx.createBiquadFilter(), a = 0.085 * k; f.type = 'lowpass'; f.frequency.setValueAtTime(2400, t); f.frequency.setTargetAtTime(1100, t, 0.35); f.connect(g).connect(out);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.02); g.gain.setTargetAtTime(a * 0.6, t + 0.05, 0.5); g.gain.setValueAtTime(a * 0.6 + a * 0.4 * Math.exp(-Math.max(0, d - 0.06) / 0.5), t + Math.max(0.06, d)); g.gain.linearRampToValueAtTime(0, t + Math.max(0.06, d) + 0.09);
  for (const [ty, r, v, det] of [['triangle', 1, 1, 0], ['sawtooth', 1, 0.28, -7], ['sawtooth', 1, 0.28, 7], ['sine', 2, 0.22, 0]]) { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = ty; o.frequency.value = mtof(m) * r; o.detune.value = det; q.gain.value = v; o.connect(q).connect(f); o.start(t); o.stop(t + Math.max(0.06, d) + 0.12); }
}
function fadePad(g, t) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.035, t); g.gain.linearRampToValueAtTime(0, t + 0.08); }
const SNDS = { piano: 'ピアノ', ep: 'エレピ', pluck: 'プラック', synth: 'シンセ', organ: 'オルガン', str: 'ストリングス', bell: 'ベル', bass: '丸いベース' };
function leadOn(out, m, v, t, snd) {          // snd＝音の名札（studio.js）。ロジックの音がまだ読めていない時は、近い音で鳴らす
  t = t ?? ctx.currentTime; snd = snd || P.snd; const lq = sndP(snd); if (lq) { const h = smOn(out, lq, m, v, t); if (h) return h; }
  const k = lq ? SNDF[lq.cat] || 'piano' : snd, amp = (0.04 + 0.22 * (v / 127)) * ({ synth: 0.55, str: 0.6, organ: 0.6, pluck: 0.9, bass: 0.5 }[k] || 1), f0 = mtof(m);
  const g = ctx.createGain(), f = ctx.createBiquadFilter(), os = []; f.type = 'lowpass'; f.frequency.value = 1800 + v * 25; f.connect(g).connect(out);
  const osc = (type, ratio, vol, det = 0, decay = 0) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.value = f0 * ratio; o.detune.value = det; a.gain.setValueAtTime(vol, t); if (decay) a.gain.setTargetAtTime(vol * 0.02, t, decay); o.connect(a).connect(f); o.start(t); os.push(o); return o; };
  let at = 0.005, sus = 0.5, tc = 0.4, rel = 0.06; const len = Math.pow(2, (60 - m) / 24);
  if (k === 'ep') { const o = osc('sine', 1, 1); const md = ctx.createOscillator(), mg = ctx.createGain(); md.frequency.value = f0; mg.gain.setValueAtTime(f0 * (0.5 + v / 90), t); mg.gain.setTargetAtTime(f0 * 0.15, t, 0.25); md.connect(mg).connect(o.frequency); md.start(t); os.push(md); osc('sine', 7, 0.10, 0, 0.05); sus = 0.18; tc = 0.9 * len; rel = 0.1; f.frequency.value = 3500; }
  else if (k === 'pluck') { osc('sawtooth', 1, 0.6, -5); osc('sawtooth', 1, 0.6, 6); f.Q.value = 3; f.frequency.setValueAtTime(900 + v * 45, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.28); sus = 0.02; tc = 0.16; rel = 0.12; }
  else if (k === 'synth') { osc('sawtooth', 1, 0.6, -8); osc('sawtooth', 1, 0.6, 8); osc('square', 0.5, 0.2); sus = 0.8; tc = 0.3; f.frequency.value = 1500 + v * 22; }
  else if (k === 'organ') { osc('sine', 1, 0.8); osc('sine', 2, 0.5); osc('sine', 3, 0.28); osc('sine', 4, 0.16); osc('sine', 0.5, 0.35); sus = 1; f.frequency.value = 6000; rel = 0.03; }
  else if (k === 'str') { for (const d of [-14, -4, 5, 13]) osc('sawtooth', 1, 0.32, d); f.frequency.value = 1300 + v * 12; at = 0.09; sus = 0.9; tc = 0.5; rel = 0.22; }
  else if (k === 'bass') { osc('sine', 1, 1); osc('triangle', 1, 0.45); osc('sawtooth', 1, 0.16); osc('sine', 2, 0.16); f.frequency.setValueAtTime(900, t); f.frequency.setTargetAtTime(420, t, 0.12); at = 0.012; sus = 0.8; rel = 0.04; }
  else if (k === 'bell') { osc('sine', 1, 0.9, 0, 1.4); osc('sine', 2.76, 0.35, 0, 0.6); osc('sine', 5.4, 0.16, 0, 0.25); sus = 0.1; tc = 1.2; rel = 0.35; f.frequency.value = 9000; }
  else { osc('triangle', 1, 0.9); osc('sine', 2, 0.32, 1, 0.7 * len); osc('sine', 3, 0.18, 2, 0.45 * len); osc('sine', 4, 0.10, 3, 0.3 * len); osc('sine', 6, 0.05, 5, 0.12); f.frequency.value = 1500 + v * 40; sus = 0.12; tc = 0.8 * len; rel = 0.09; }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + at); g.gain.setTargetAtTime(amp * sus, t + at + 0.005, tc);
  return { g, os, rel };
}
function leadOff(h, t) {
  t = t ?? ctx.currentTime;
  if (h.g.gain.cancelAndHoldAtTime) h.g.gain.cancelAndHoldAtTime(t); else h.g.gain.cancelScheduledValues(t);
  h.g.gain.setTargetAtTime(0, t, h.rel || 0.06);
  for (const o of h.os) o.stop(t + 0.4 + (h.rel || 0.06) * 6);
}
// ---- 後ろのビート
const BEATS = { none: 'なし', click: 'カチカチだけ', four: '4つ打ち', house: 'ハウス', garage: 'ガラージ', brk: 'ブレイク', half: 'ゆったり' };
function playBeat(b, beat, t) {
  const i = ((Math.round(beat) % 4) + 4) % 4, S = SPB, o = T.bus;
  if (b === 'none') return; if (b === 'click') { click(o, t, i === 0); return; }
  if (b === 'four') { kick(o, t); hat(o, t + S / 2); }
  else if (b === 'garage') { if (i === 0) kick(o, t); if (i === 2) kick(o, t + S * 0.5); if (i % 2) clap(o, t); hat(o, t + S * 0.5); hat(o, t + S * 0.83); }
  else if (b === 'brk') { if (i === 0) { kick(o, t); } if (i === 1) kick(o, t + S * 0.5); if (i === 2) kick(o, t + S * 0.25); if (i % 2) clap(o, t); hat(o, t); hat(o, t + S / 2); }
  else if (b === 'half') { if (i === 0) kick(o, t); if (i === 1) kick(o, t + S * 0.5); if (i === 2) clap(o, t); hat(o, t); hat(o, t + S / 2); }
  else { kick(o, t); hat(o, t + S / 2); if (i % 2) clap(o, t); }
}

// ================= 進行（再生と録り） =================
// tl = { chords:[{chord,start,len}], notes:[], total:拍 or null, loop:拍 or null, backing, prog, progName }
const T = { on: false, mode: null, t0: 0, next: 0, tl: null, timer: null, bus: null, lbus: null, card: null };
function chordAt(tl, beat) {
  let b = beat; if (tl.loop) b = ((beat % tl.loop) + tl.loop) % tl.loop;
  for (let i = tl.chords.length - 1; i >= 0; i--) { const c = tl.chords[i]; if (b >= c.start && b < c.start + c.len) return { ...c, idx: i, pos: b }; }
  return null;
}
const SONG4 = ['Fm', 'E♭', 'D♭', 'B♭m'];   // 今の曲
// 設定：mode none＝コードなし（メロディーから考える。既定）／on＝コードをつける
let P = Object.assign({ mode: 'none', seq: [...SONG4], n: 2, key: 'Fm', seven: false, beat: 'house', mark: 'none', snd: 'piano' }, (() => { try { return JSON.parse(localStorage.getItem('plan2')) || {}; } catch (e) { return {}; } })());
if (P.snd === 'gp') P.snd = 'L:da59d907:ピアノ:Vintage Upright Piano';
SCALE = scaleOf(P.mode === 'on' ? P.key : P.mark);
function planBar(beat) {
  const tl = T.tl, S = T.plan; let start = false; const last = tl.chords[tl.chords.length - 1];
  if (P.mode !== 'on' || !P.seq.length) {          // コードなし：8小節ごとに区切りの印だけ
    if (S.cur && last && last.start + last.len > beat) last.len = beat - last.start;
    S.cur = null; if (beat % 32 === 0) tl.cycleStarts.add(beat); S.changed = false; return;
  }
  if (!S.cur) { S.idx = 0; S.barIn = 0; start = true; }
  else {
    if (S.changed) {
      const i = P.seq[S.idx] === S.cur ? S.idx : P.seq.indexOf(S.cur);
      if (i >= 0) { S.idx = i; if (P.n * 4 > last.len) S.repad = true; last.len = P.n * 4; }   // 今のコードが残っていれば続ける（長さだけ新しく）
      else { S.idx = -1; S.barIn = P.n; }   // 外れたら、次の小節から並びの頭へ
    }
    if (++S.barIn >= P.n) { S.barIn = 0; S.idx = (S.idx + 1) % P.seq.length; start = true; S.repad = false; }
  }
  S.changed = false; S.cur = P.seq[S.idx];
  if (start) {
    if (last && last.start + last.len > beat) last.len = beat - last.start;
    tl.chords.push({ chord: S.cur, start: beat, len: P.n * 4 });
    if (S.idx === 0) tl.cycleStarts.add(beat);
  }
}
function scheduleBeat(beat, t) {
  if (beat < 0) { click(T.bus, t, beat === -4); return; }
  if (T.mode === 'edit') { edBeat(beat, t); return; }
  if (!T.tl.backing) return;
  if (T.tl.live && beat % 4 === 0) planBar(beat);
  playBeat(T.tl.live ? P.beat : (T.tl.beat || 'house'), beat, t);
  if (T.tl.chn) for (const n of T.tl.chn) if (n.s >= beat - 1e-6 && n.s < beat + 1 - 1e-6) noteAt(T.cbus, 1, T.tl.snd && T.tl.snd.c, n.p, n.v || 80, t + (n.s - beat) * SPB, Math.max(0.1, n.d * SPB));
  if (T.tl.bas) for (const n of T.tl.bas) if (n.s >= beat - 1e-6 && n.s < beat + 1 - 1e-6) noteAt(T.bus, 2, T.tl.snd && T.tl.snd.b, n.p, n.v || 90, t + (n.s - beat) * SPB, Math.max(0.08, n.d * SPB));
  const c = chordAt(T.tl, beat);
  if (!c || !CH[c.chord]) { if (T.padG) { fadePad(T.padG, t); T.padG = null; } return; }
  if (!T.tl.bas) bass(T.bus, CH[c.chord].bass, t + SPB / 2, SPB * 0.42);
  const repad = T.plan && T.plan.repad && beat % 4 === 0;
  if (!T.tl.chn && (Math.abs(c.pos - c.start) < 1e-6 || repad)) {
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
  T.bus = ctx.createGain(); T.bus.connect(busB); T.cbus = ctx.createGain(); T.cbus.gain.value = tl.snd && tl.snd.c ? 0.5 : 1; T.cbus.connect(T.bus);          // コードにロジックの音を選んだ時は、重なる分だけ下げる
  T.lbus = ctx.createGain(); T.lbus.connect(busL);
  T.t0 = ctx.currentTime + 0.1 + (countIn ? 4 * SPB : 0); T.next = countIn ? -4 : 0;
  if (mode === 'play') for (const n of tl.notes) {
    const ts = T.t0 + Math.max(0, n.s) * SPB;
    leadOff(leadOn(T.lbus, n.p, n.v, ts, tl.snd && tl.snd.m), ts + Math.max(0.05, n.d * SPB));
  }
  se('tr', { m: mode, id: mode === 'rec' ? R.take.id : mode === 'edit' ? ED.ph.id : tl.id || '', title: tl.title || '', bpm: BPM, t0: seNow() + Math.round((T.t0 - ctx.currentTime + (ctx.outputLatency || 0)) * 1000), ...(mode === 'edit' ? { a: ED.a, b: ED.b, p0: ED.p0, rec: !!countIn, part: ED.part } : {}) });
  if (mode === 'rec' || mode === 'edit' && countIn) frSet('rec', TAB); else if (BCH) BCH.postMessage({ k: 'play', tab: TAB }); frShow();
  T.timer = setInterval(pump, 25); pump();
  if (card) card.classList.add('playing');
  updateGo();
}
function stopAll(extract = false) {
  if (!T.on) return;
  clearInterval(T.timer); se('stop'); if (typeof dkStop === 'function') dkStop();
  if (T.mode === 'rec') endTake(extract === true);
  const b = T.bus, l = T.lbus, now = ctx.currentTime;
  b.gain.setTargetAtTime(0, now, 0.02); l.gain.setTargetAtTime(0, now, 0.02);
  setTimeout(() => { b.disconnect(); l.disconnect(); }, 300);
  if (T.card) T.card.classList.remove('playing');
  T.on = false; T.mode = null; T.card = null; if (FR.rec.tab === TAB) { frSet('rec', ''); frShow(); }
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
const RB = [];          // 弾いた音の控え（録音していない時も。直近3分）
function noteOn(p, v, ts) {
  pressed.add(p); { const t = ts ?? performance.now(); RB.push({ p, v, t, d: null }); while (RB.length > 1500 || RB.length && t - RB[0].t > 180000) RB.shift(); }
  if (!ctx) return;
  if (R.mon.has(p)) leadOff(R.mon.get(p));
  R.mon.set(p, leadOn(busL, p, v, undefined, curSnd())); R.held.delete(p); se('n', { p, v });
  if (T.on && T.mode === 'rec' && R.take) {
    const ab = heardBeat(ts); if (ab < -0.3) return;
    if (R.open.has(p)) closeNote(p, ab);
    const n = { p, v, s: ab, d: null };   // s＝録音の頭からの拍
    R.take.notes.push(n); R.open.set(p, n); R.take.dirty = true;
  }
  if (T.on && T.mode === 'edit') edRecOn(p, v, heardBeat(ts));   // 整える画面で弾き直す時
}
function noteOff(p, ts) { pressed.delete(p); { const n = RB.findLast(x => x.p === p && x.d == null); if (n) n.d = Math.max(30, (ts ?? performance.now()) - n.t); } se('o', { p }); if (R.sustain) { R.held.add(p); return; } release(p, ts); }
function release(p, ts) {
  const h = R.mon.get(p); if (h) { leadOff(h); R.mon.delete(p); }
  if (R.open.has(p)) closeNote(p, T.on && T.mode === 'rec' ? heardBeat(ts) : null);
  if (T.on && T.mode === 'edit') edRecOff(p, heardBeat(ts));
}
function closeNote(p, ab) { const n = R.open.get(p); R.open.delete(p); if (n.d == null) n.d = Math.max(0.03, (ab ?? n.s + 0.25) - n.s); }
function sustain(on, ts) { R.sustain = on; if (!on) { for (const p of [...R.held]) release(p, ts); R.held.clear(); } }

const pad2 = x => String(x).padStart(2, '0');
function localIso(d = new Date()) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`; }
function newId(tag) { const d = new Date(); return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}-${tag}${Math.random().toString(36).slice(2, 6)}`; }
const mmss = sec => `${Math.floor(sec / 60)}:${pad2(Math.floor(sec % 60))}`;
function expandProg(prog, bars) { const out = []; let b = 0; while (b < bars) for (const c of prog) { if (b >= bars) break; const n = Math.min(c.bars, bars - b); out.push({ chord: c.chord, bars: n }); b += n; } return out; }

function startRec() {
  setTempo(bpmVal());
  R.open.clear();
  const tl = { chords: [], notes: [], total: null, loop: null, backing: true, live: true, cycleStarts: new Set() };
  T.plan = { cur: null, idx: 0, barIn: 0, changed: false, repad: false };
  R.take = { id: newId('t'), created: localIso(), bpm: BPM, tl, notes: [], dirty: false };
  R.nextSave = 32; R.nextKeep = 4; sndNeed([P.snd]);
  startTransport(tl, 'rec', true);
  if (!midiOk) toast('鍵盤がつながっていません');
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
const nowKey = () => P.mode === 'on' ? P.key : isPad() ? padKey() : P.mark === 'none' ? null : P.mark;
function takeObj(tk, now) {
  const notes = takeNotes(tk, now);
  const bars = Math.max(1, Math.ceil(Math.max(now, ...notes.map(n => n.s + n.d)) / 4));
  tk.rev = (tk.rev || 0) + 1;
  return { id: tk.id, created: tk.created, source: 'まるごと', title: '録音 ' + mmss(bars * 4 * 60 / tk.bpm), bpm: tk.bpm, key: nowKey(),
    ...(() => { const pr = progFrom(tk.tl, 0, bars * 4), full = pr.reduce((a, c) => a + c.bars, 0) === bars; return { prog: full ? pr : null, progName: full ? progLabel(pr) : 'コードなし' }; })(), beat: P.beat, snd: { m: P.snd }, bars, notes, rev: tk.rev };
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
    for (const n of w) { const c = chordAt(tl, Math.max(0, n.s)); const wt = Math.min(2, n.d) + 0.1; hs += wt * (!c || !CH[c.chord] ? 1 : CH[c.chord].pcs.includes(pc(n.p)) ? 1 : SCALE.has(pc(n.p)) ? 0.7 : 0); hw += wt; }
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
  const full = prog.reduce((x, c) => x + c.bars, 0) === WIN / 4;
  const lowb = sndCat(P.snd) === 'ベース';          // ベースの音で弾いた物は、ベースとして残す（上にメロディーを重ねられる）
  return { source: '鍵盤', bpm: tk.bpm, key: nowKey(), prog: full ? prog : null, progName: full ? prog.map(c => c.chord).join('→') : 'コードなし', beat: P.beat, bars: WIN / 4, notes: lowb ? [] : ns, ...(lowb ? { bas: ns, snd: { b: P.snd } } : { snd: { m: P.snd } }), take: tk.id, from: a };
}
let F = null;   // いま見せている「見つけた所」
function findGood(tk, now) {
  const notes = takeNotes(tk, now);
  if (notes.length < 4) { if (notes.length) toast('短いので、録音だけ残しました'); return; }
  const cands = scoreTake(notes, tk.tl, now);
  if (!cands.length) { toast('録音を残しました'); return; }
  F = { tk, notes, cands, ci: 0, a: cands[0].a, id: newId('k'), created: localIso(), first: true, ph: null };
  saveFound();
}
function saveFound() {
  const f = F, auto = `自動で抜き出し（録音の ${mmss(f.a * 60 / f.tk.bpm)}〜）`;
  const keepMemo = f.ph && f.ph.memo && !f.ph.memo.startsWith('自動で抜き出し');
  f.rev = (f.rev || 0) + 1;
  const ph = Object.assign(cutPhrase(f.tk, f.notes, f.a), { id: f.id, created: f.created, star: f.ph ? f.ph.star : true, memo: keepMemo ? f.ph.memo : auto, rev: f.rev });
  se('found', { id: ph.id, take: f.tk.id, from: f.a });
  push(ph).then(ok => {
    f.ph = ph;
    if (f.first) { f.first = false; todayN++; $('#saved').textContent = todayN; toast(ok ? '止める前の8小節を下に置きました' : '画面の中に控えました'); }
    if (F === f) showFound();
  });
}
function showFound() {
  const box = $('#found'); box.innerHTML = ''; box.hidden = false;
  const lastStart = Math.max(0, Math.floor(Math.max(...F.notes.map(n => n.s)) / 8) * 8);
  const sec = b => mmss(b * 60 / F.tk.bpm);
  const h = document.createElement('div'); h.className = 'fh';
  h.textContent = `止める前の8小節　${sec(F.a)}〜${sec(F.a + WIN)}`;
  const c = card(F.ph, { harm: !F.ph.prog && F.ph.notes.length > 2, onTrash: () => { box.hidden = true; F = null; } });
  const row = document.createElement('div'); row.className = 'row';
  const mk = (t, fn) => { const b = document.createElement('button'); b.textContent = t; b.onclick = fn; row.appendChild(b); };
  mk('◀ 前へ', () => { if (F.a >= 8) { F.a -= 8; saveFound(); } });
  mk('後ろへ ▶', () => { if (F.a + 8 <= lastStart) { F.a += 8; saveFound(); } });
  if (F.cands.length > 1) mk(`別の候補 ${F.ci + 1}/${F.cands.length}`, () => { F.ci = (F.ci + 1) % F.cands.length; F.a = F.cands[F.ci].a; saveFound(); });
  box.append(h, c, row);
}
function updateGo() {
  const rec = T.on && T.mode === 'rec';
  $('#go').textContent = rec ? '■ とめる' : '● 新しく弾く'; $('#go').classList.toggle('stop', rec); $('#goX').hidden = !rec; if (typeof seUI === 'function' && $('#seX')) $('#seX').hidden = $('#seC').hidden = rec;
  $('#songPlay').textContent = T.on && T.mode === 'play' && T.song ? '■ とめる' : '▶ 通して聴く'; if (typeof dkUI === 'function') dkUI();
}

// ================= 鍵盤（MIDI） =================
let midiOk = false;
async function initMIDI() {
  const el = $('#midi');
  if (!navigator.requestMIDIAccess) { el.textContent = ''; return; }
  const say = t => { el.className = 'ask'; el.textContent = t; if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) { const a = document.createElement('a'); a.href = 'https://saussure1234.github.io/melody-cho/'; a.textContent = 'いつもの画面を開く'; el.append('　', a); } };
  let st = null; try { st = await navigator.permissions.query({ name: 'midi', sysex: true }); st.onchange = () => { if (st.state === 'granted' && !midiOk) initMIDI(); }; } catch (e) { }
  FR.st = 'perm:' + (st && st.state); if (st && st.state === 'prompt') say('鍵盤：左上に出る「許可」を押してください');
  try {
    const acc = await navigator.requestMIDIAccess(); el.className = '';
    const bind = () => {
      const ns = [];
      for (const inp of acc.inputs.values()) { inp.onmidimessage = onMidi; ns.push(inp.name); }
      FR.names = ns.join('、'); midiOk = ns.length > 0; el.classList.toggle('ok', midiOk);
      FR.st = 'ok:' + ns.join(','); if (midiOk) { if (document.hasFocus()) frClaim(); frShow(); } else el.textContent = '鍵盤なし';
    };
    bind(); acc.onstatechange = bind;
  } catch (e) { FR.st = String(e && e.name); say('鍵盤の許可がありません（アドレス欄の左のマークから許可できます）'); }
}
function onMidi(e) {
  const [st, d1, d2] = e.data, ty = st & 0xF0;
  if (ty === 0x90 && d2) { FR.all = (FR.all || 0) + 1; if (frMine()) FR.n = (FR.n || 0) + 1; }
  if (!frMine()) { if ((ty === 0x80 || ty === 0x90 && !d2) && pressed.has(d1)) noteOff(d1, e.timeStamp); else if (ty === 0xB0 && d1 === 64 && d2 < 64 && R.sustain) sustain(false, e.timeStamp); return; }          // 別の画面で弾いている（押しっぱなしの音だけ離す）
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
function kbRange() { const o = octShift * 12; return $('#kb').clientWidth < 620 ? [60 + o, 77 + o] : [48 + o, 84 + o]; }
// 画面の鍵盤を指・マウスで弾く（何本でも同時に。すべらせると次の音へ移る）
// 合う音だけの鍵盤：キーの7音だけを太い板で並べる（スマホは2段＝下が低い・上が1オクターブ高い）。上の方を押すほど強い
const isPad = () => (P.kb || ($('#kb').clientWidth < 620 ? 'pad' : 'piano')) === 'pad';
const padKey = () => P.mode === 'on' ? P.key : P.mark !== 'none' ? P.mark : 'Fm';
function pads() {
  const cv = $('#kb'), w = cv.clientWidth, h = cv.clientHeight, k = padKey(), r = keyRoot(k), of = [...scaleOf(k)].map(p => (p - r + 12) % 12); if (P.lead && keyMinor(k) && !of.includes(11)) of.push(11); of.sort((a, b) => a - b);
  const rows = w < 620 ? 2 : 1, base = 48 + ((r - 48) % 12 + 12) % 12 + octShift * 12, out = [], n = of.length, cols = rows === 2 ? n : n * 2 + 1, cw = w / cols, rh = h / rows;
  for (let q = 0; q < rows; q++) for (let c = 0; c < cols; c++) out.push({ p: base + of[c % n] + 12 * (Math.floor(c / n) + q), x: c * cw, y: h - (q + 1) * rh, w: cw, h: rh, root: c % n === 0, out: of[c % n] === 11 && P.lead }); return out;
}
function velAt(y) { if (!isPad()) return 92; const h = $('#kb').clientHeight, rows = $('#kb').clientWidth < 620 ? 2 : 1, rh = h / rows, f = 1 - ((y % rh) + rh) % rh / rh; return Math.round(46 + 76 * Math.max(0, Math.min(1, (f - 0.08) / 0.84))); }
function drawPads(g, w, h, chord) {
  const cp = chord && CH[chord] ? CH[chord].pcs : []; for (const k of pads()) {
    const on = pressed.has(k.p), ch = cp.includes(pc(k.p)), x = k.x + 2, y = k.y + 2, ww = k.w - 4, hh = k.h - 4, gr = g.createLinearGradient(0, y, 0, y + hh), a = on ? ['#c9f0ff', '#4fb4e6'] : ch || (!chord && k.root) ? ['#ffe2a0', '#a97a22'] : k.out ? ['#f0b3a4', '#8a4636'] : ['#f4eee0', '#8f8875']; gr.addColorStop(0, a[0]); gr.addColorStop(1, a[1]); g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, ww, hh, 9); g.fill();
    g.fillStyle = '#1a1408'; g.textAlign = 'center'; g.font = 'bold ' + Math.min(17, ww * 0.36) + 'px sans-serif'; g.fillText(JA[pc(k.p)], x + ww / 2, y + hh - 12); if (k.root) { g.font = '10px sans-serif'; g.fillText(['低', '', '高'][Math.max(0, Math.min(2, Math.floor(k.p / 12) - 4))] || '', x + ww / 2, y + 14); }
  }
}
function keyAt(x, y) {
  if (isPad()) { const L = pads(), k = L.find(k => x >= k.x && x < k.x + k.w && y >= k.y && y < k.y + k.h); return k ? k.p : L.reduce((a, b) => Math.hypot(b.x + b.w / 2 - x, b.y + b.h / 2 - y) < Math.hypot(a.x + a.w / 2 - x, a.y + a.h / 2 - y) ? b : a).p; }
  const cv = $('#kb'), w = cv.clientWidth, h = cv.clientHeight, [lo, hi] = kbRange(), whites = []; for (let p = lo; p <= hi; p++) if (!isBlack(p)) whites.push(p);
  const ww = w / whites.length;
  if (y < h * 0.6) for (let i = 0; i < whites.length; i++) { const b = whites[i] + 1; if (b <= hi && isBlack(b)) { const x0 = (i + 1) * ww - ww * 0.36; if (x >= x0 && x <= x0 + ww * 0.72) return b; } }
  return whites[Math.max(0, Math.min(whites.length - 1, Math.floor(x / ww)))];
}
function initTouch() {
  const cv = $('#kb'), F_ = new Map();
  const pos = e => { const r = cv.getBoundingClientRect(); return keyAt(e.clientX - r.left, e.clientY - r.top); };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); audio(); if (ctx.state !== 'running') ctx.resume(); try { cv.setPointerCapture(e.pointerId); } catch (x) { } const p = pos(e); F_.set(e.pointerId, p); noteOn(p, velAt(e.clientY - cv.getBoundingClientRect().top), e.timeStamp); });
  cv.addEventListener('pointermove', e => { if (!F_.has(e.pointerId)) return; const p = pos(e), q = F_.get(e.pointerId); if (p !== q) { F_.set(e.pointerId, p); if (![...F_.values()].filter((v, i, a) => v === q).length) noteOff(q, e.timeStamp); noteOn(p, velAt(e.clientY - cv.getBoundingClientRect().top), e.timeStamp); } });
  const up = e => { if (!F_.has(e.pointerId)) return; const p = F_.get(e.pointerId); F_.delete(e.pointerId); noteOff(p, e.timeStamp); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => cv.addEventListener(n, up)); cv.addEventListener('contextmenu', e => e.preventDefault());
  $('#octD').onclick = () => { octShift = Math.max(-2, octShift - 1); }; $('#octU').onclick = () => { octShift = Math.min(2, octShift + 1); };
}
function drawKeyboard(chord) {
  const [g, w, h] = fit($('#kb')); g.clearRect(0, 0, w, h); if (isPad()) return drawPads(g, w, h, chord);
  const [lo, hi] = kbRange(), whites = []; for (let p = lo; p <= hi; p++) if (!isBlack(p)) whites.push(p);
  const ww = w / whites.length, cp = chord && CH[chord] ? CH[chord].pcs : [];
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
  const ps = [...tl.notes, ...(tl.bas || [])].map(n => n.p);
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
  if (tl.bas) for (const n of tl.bas) { g.fillStyle = '#8b78f0'; g.fillRect(X(Math.max(0, n.s)), Math.min(h - 4, Y(n.p)), Math.max(2, X(n.d) - 1), Math.max(2, rowH - 1)); }
  for (const n of tl.notes) {
    const c = tl.chords.find(c => n.s >= c.start - 0.01 && n.s < c.start + c.len);
    g.fillStyle = !c || !CH[c.chord] || CH[c.chord].pcs.includes(pc(n.p)) ? '#f0c25a' : (opt.scale || SCALE).has(pc(n.p)) ? '#d9d2c0' : '#e0644f';
    g.fillRect(X(Math.max(0, n.s)), Y(n.p), Math.max(2, X(n.d) - 1), Math.max(2, rowH - 1));
  }
  if (opt.playhead != null && opt.playhead >= 0) { g.fillStyle = '#ffffff'; g.fillRect(X(opt.playhead), 0, 1.5, h); }
}

// ================= 画面の更新 =================
function previewChords() { if (P.mode !== 'on' || !P.seq.length) return []; const out = []; for (let b = 0, i = 0; b < 32; b += P.n * 4, i++) out.push({ chord: P.seq[i % P.seq.length], start: b, len: Math.min(P.n * 4, 32 - b) }); return out; }
// 設定を変える：録音は止めず、コードは次の小節から・ビートは次の拍から効く
function setPlan(ch, say) {
  const chordy = ['mode', 'seq', 'n'].some(k => k in ch); Object.assign(P, ch); localStorage.setItem('plan2', JSON.stringify(P));
  SCALE = scaleOf(P.mode === 'on' ? P.key : P.mark);
  $('#play').classList.toggle('nochord', P.mode !== 'on');
  document.querySelectorAll('.md').forEach(b => b.classList.toggle('on', b.dataset.m === P.mode));
  $('#beatSel').value = P.beat;
  document.querySelectorAll('.nb').forEach(b => b.classList.toggle('on', +b.dataset.n === P.n));
  const pd = isPad(); $('#play').classList.toggle('pad', pd); $('#kPad').classList.toggle('on', pd); $('#kPia').classList.toggle('on', !pd); $('#kKey').value = padKey(); $('#kKeyW').hidden = !pd; $('#kLeadW').hidden = !pd || !keyMinor(padKey()); $('#kLead').checked = !!P.lead; $('#kLeadT').textContent = JA[(keyRoot(padKey()) + 11) % 12] + ' も入れる';
  if (typeof sndLabels === 'function' && typeof ED !== 'undefined') sndLabels(); $('#mark').value = P.mark; $('#ckey').value = P.key; $('#seven').checked = P.seven;
  const pal = $('#pal'); pal.innerHTML = ''; for (const c of diatonic(P.key, P.seven)) { const b = document.createElement('button'); b.className = 'cb'; b.textContent = c; b.onclick = () => addChord(c); pal.appendChild(b); }
  const box = $('#seq'); box.innerHTML = ''; P.seq.forEach((c, i) => { const b = document.createElement('button'); b.className = 'cb on'; b.textContent = c + ' ✕'; b.onclick = () => setPlan({ seq: P.seq.filter((x, j) => j !== i) }, true); box.appendChild(b); }); 
  frame.cleared = false;
  if (chordy && T.on && T.mode === 'rec' && T.plan) { T.plan.changed = true; if (say) toast(P.mode !== 'on' ? 'コードなし' : P.seq.join('→') || 'コードが空です'); }
}
function addChord(c) { if (P.seq.length >= 16) return toast('16個までです'); setPlan({ seq: [...P.seq, c] }, true); if (!(T.on && T.mode === 'rec')) { audio(); if (ctx.state !== 'running') ctx.resume(); const g = ctx.createGain(); g.connect(busB); pad(g, CH[c].voice, ctx.currentTime + 0.02, 0.9); setTimeout(() => g.disconnect(), 1500); } }
let curTab = 'play';
function frame() {
  requestAnimationFrame(frame);
  if (curTab === 'play') {
    let chord = null, next = '', nin = '', bar = '–', cur = null;
    const rec = T.on && T.mode === 'rec', on = P.mode === 'on' && P.seq.length > 0;
    if (rec) {
      const b = heardBeat(), c = b >= 0 ? chordAt(T.tl, b) : null;
      if (b < 0) { $('#cName').textContent = $('#free').textContent = ['いち', 'に', 'さん', 'し'][Math.max(0, Math.min(3, Math.floor(b + 4)))]; chord = on ? P.seq[0] : null; }
      else {
        if (c) {
          chord = c.chord; $('#cName').textContent = chord;
          const i = T.plan && T.plan.idx >= 0 ? T.plan.idx : P.seq.indexOf(chord);
          if (P.seq.length === 1 && P.seq[0] === chord) { next = chord; nin = ''; }
          else { next = P.seq[(i + 1) % P.seq.length] || ''; nin = 'あと ' + Math.max(0, Math.ceil(c.start + c.len - b)) + ' 拍'; }
          bar = (Math.floor((b - c.start) / 4) + 1) + ' / ' + (c.len / 4);
        } else { $('#cName').textContent = on ? P.seq[0] : '–'; bar = (Math.floor(b / 4) % 8 + 1) + ' / 8'; }
        const c0 = Math.floor(b / 32) * 32;
        const chs = T.tl.chords.filter(x => x.start < c0 + 32 && x.start + x.len > c0).map(x => ({ chord: x.chord, start: Math.max(x.start, c0) - c0, len: Math.min(x.start + x.len, c0 + 32) - Math.max(x.start, c0) }));
        const ns = R.take ? notesIn(R.take.notes, c0, 32).map(n => ({ ...n, s: n.s - c0, d: n.d ?? Math.max(0.05, b - n.s) })) : [];
        cur = { tl: { chords: chs, notes: ns, loop: 32 }, ph: b - c0 };
      }
    } else if (on) {
      chord = P.seq[0]; $('#cName').textContent = chord;
      next = P.seq.length > 1 ? P.seq[1] : chord; nin = '';
    } else { $('#cName').textContent = '–'; }
    $('#cNotes').textContent = chord ? names(chord) : '';
    $('#recT').textContent = rec && !SE.on ? '● ' + mmss(Math.max(0, heardBeat()) * SPB) : '';
    $('#nName').textContent = next; $('#nIn').textContent = nin; $('#barN').textContent = bar;
    drawKeyboard(chord);
    if (typeof dkFrame === 'function') dkFrame();
    if (rec && !cur) { const [g, w, h] = [drawRoll($('#live'), { chords: previewChords(), notes: [], loop: 32 }), $('#live').clientWidth, $('#live').clientHeight], x = $('#live').getContext('2d'); x.fillStyle = '#f0c25a'; x.font = 'bold ' + Math.round(h * 0.5) + 'px sans-serif'; x.textAlign = 'center'; x.fillText(String(Math.max(1, Math.min(4, Math.floor(heardBeat() + 5)))), w / 2, h * 0.68); }
    else if (cur) drawRoll($('#live'), cur.tl, { playhead: cur.ph });
    else if (!frame.cleared) { drawRoll($('#live'), { chords: previewChords(), notes: [], loop: 32 }); }
    frame.cleared = !cur && !rec;
  }
  if (typeof edDraw === 'function' && edOpenNow() && (T.on || pressed.size)) edDraw();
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
  { const sel = $('#fChord'), v = sel.value, cs = [...new Set(LIB.flatMap(p => (p.prog || []).map(c => c.chord)))].sort(); sel.innerHTML = '<option value="">コード</option><option>コードなし</option>' + cs.map(c => `<option>${c}</option>`).join(''); sel.value = [...sel.options].some(o => o.value === v) ? v : ''; }
  $('#saved').textContent = todayN; $('#libN').textContent = LIB.length ? `(${LIB.length})` : '';
  renderLib(); renderSong(); finCount(); if (curTab === 'fin' || curTab === 'kari') renderFin(); if (typeof seList === 'function') seList(); if (typeof dkDraw === 'function') dkDraw();
}
function tlOf(ph, seg, backing) {
  if (ph.prog && seg != null) {
    const c = progToChords(ph.prog)[seg];
    const notes = ph.notes.filter(n => n.s >= c.start - 0.01 && n.s < c.start + c.len).map(n => ({ ...n, s: n.s - c.start, d: Math.min(n.d, c.start + c.len - n.s) }));
    return { chords: [{ chord: c.chord, start: 0, len: c.len }], notes, total: c.len, backing, beat: ph.beat, snd: ph.snd, id: ph.id, title: ph.title || ph.memo || '' };
  }
  const total = (ph.bars || 8) * 4;
  return { chords: ph.prog ? progToChords(ph.prog) : [], notes: ph.notes, total, backing, beat: ph.beat, chn: ph.chn || null, bas: ph.bas && ph.bas.length ? ph.bas : null, snd: ph.snd, id: ph.id, title: ph.title || ph.memo || '' };
}
function when(ph) { const d = new Date(ph.recorded || ph.created); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
function renderLib() {
  const fs = $('#fStar').value, src = $('#fSrc').value, ch = $('#fChord').value;
  const list = LIB.filter(p => (!fs || p.star) && (!src || p.source === src) &&
    (!ch || (ch === 'コードなし' && !p.prog) || (p.prog && progToChords(p.prog).some(c => c.chord === ch && p.notes.some(n => n.s >= c.start - 0.01 && n.s < c.start + c.len)))));
  const box = $('#cards'); box.innerHTML = '';
  if (!list.length) box.innerHTML = '<div class="hint show">まだありません</div>';
  const days = new Map(); for (const ph of list.slice(0, shown)) { const d = new Date(ph.recorded || ph.created), k = `${d.getMonth() + 1}月${d.getDate()}日（${'日月火水木金土'[d.getDay()]}）`; if (!days.has(k)) days.set(k, []); days.get(k).push(ph); }
  for (const [k, L] of days) {
    const h = document.createElement('h3'); h.textContent = k; box.appendChild(h); const put = (to, l) => { const g = document.createElement('div'); g.className = 'grid'; l.forEach(ph => g.appendChild(card(ph, { day: true }))); to.appendChild(g); };
    const a = L.filter(p => src || p.source !== 'まるごと'), z = L.filter(p => !src && p.source === 'まるごと'); if (a.length) put(box, a);
    if (z.length) { const d = document.createElement('details'); d.className = 'raw'; const m = document.createElement('summary'); m.textContent = `録音まるごと ${z.length}本`; d.appendChild(m); d.ontoggle = () => { if (d.open && !d.children[1]) put(d, z); }; box.appendChild(d); }
  }
  $('#more').style.display = list.length > shown ? 'block' : 'none';
}
const autoMemo = m => !m || /^自動で抜き出し/.test(m);
function phName(ph) {          // 名前：付いていなければ、頭の音の並び
  const f = ph.final || ph.kari; if (f && f.name && f.name !== 'メロディー') return f.name; if (ph.title) return ph.title; if (!autoMemo(ph.memo)) return ph.memo;
  const o = []; for (const n of [...(ph.notes.length ? ph.notes : ph.bas || [])].sort((a, b) => a.s - b.s)) { const x = JA[pc(n.p)]; if (o[o.length - 1] !== x) o.push(x); if (o.length === 5) break; } return o.join('・') || ph.source;
}
// 押した所に出る小さな一覧
function popMenu(at, items) {
  const m = $('#cm'); m.innerHTML = ''; for (const it of items) { if (!it) { m.appendChild(document.createElement('hr')); continue; } const b = document.createElement('button'); b.textContent = it[0]; b.onclick = e => { e.stopPropagation(); if (it[2] && !b.dataset.arm) { b.dataset.arm = '1'; b.textContent = it[2]; b.className = 'ng'; return; } m.hidden = true; it[1](); }; m.appendChild(b); }
  m.hidden = false; const r = at.getBoundingClientRect(), q = m.getBoundingClientRect(); m.style.left = Math.max(6, Math.min(r.right - q.width, innerWidth - q.width - 8)) + 'px'; m.style.top = (r.bottom + q.height + 8 > innerHeight ? Math.max(6, r.top - q.height - 4) : r.bottom + 4) + 'px'; m._at = at;
}
document.addEventListener('pointerdown', e => { const m = $('#cm'); if (!m.hidden && !m.contains(e.target) && !(m._at && m._at.contains(e.target))) m.hidden = true; }, true); window.addEventListener('scroll', () => { $('#cm').hidden = true; }, { passive: true });
function card(ph, opts = {}) {
  const el = document.createElement('div'); el.className = 'card'; const raw = ph.source === 'まるごと', re = o => { const c = card(o || ph, opts); el.replaceWith(c); return c; };
  const head = document.createElement('div'); head.className = 'ch'; const nm = document.createElement('b'), qt = document.createElement('span'), wh = document.createElement('i'); nm.textContent = phName(ph); nm.title = nm.textContent; if (opts.quote) { qt.textContent = opts.quote; qt.className = 'seq'; } wh.textContent = opts.day ? when(ph).split(' ')[1] : when(ph); if (!opts.shelf) head.append(nm); head.append(qt, wh);
  const cv = document.createElement('canvas');
  const row = document.createElement('div'); row.className = 'row';
  el.append(head, cv, row);
  let sel = null;
  const full = tlOf(ph, null, true);
  const sc_ = ph.key ? scaleOf(ph.key) : null;
  el._draw = b => drawRoll(cv, full, { sel, scale: sc_, playhead: b != null ? (T.card === el && T._seg != null ? b + full.chords[T._seg].start : b) : null });
  requestAnimationFrame(() => el._draw(null));
  cv.onclick = e => {
    if (!ph.prog) return;
    const x = e.offsetX / cv.clientWidth * full.total;
    const i = full.chords.findIndex(c => x >= c.start && x < c.start + c.len);
    sel = sel === i ? null : i;
    el._draw(null);
  };
  const btn = (t, f, cls) => { const b = document.createElement('button'); b.textContent = t; if (cls) b.className = cls; b.onclick = () => { b.blur(); f(b); }; row.appendChild(b); return b; };
  const play = async backing => { if (T.on && T.card === el) { stopAll(); return; } audio(); ctx.resume(); const S = ph.snd || {}; await sndNeed([S.m || P.snd, S.c, S.b]); T.song = false; T._seg = sel; stopAll(); setTempo(ph.bpm || 125); startTransport(tlOf(ph, sel, backing), 'play', false, el); };
  btn('', () => play(true), 'pb');
  if (!raw) btn('上に置く', () => dkPut(ph), 'go2');
  if (ph.notes.length || ph.bas) btn('整える', () => edOpen(ph, re), 'ez');
  if (!raw) btn(ph.final ? '本提出 ✓' : ph.kari ? '仮提出 ✓' : '提出 ▾', b => stageMenu(b, ph, async k => { await setStage(ph, k); re(); }), 'fin' + (ph.final ? ' on' : ph.kari ? ' half' : ''));
  const star = btn(ph.star ? '★' : '☆', async () => { ph.star = !ph.star; se('star', { id: ph.id, on: ph.star }); star.textContent = ph.star ? '★' : '☆'; star.classList.toggle('on', ph.star); await api('/api/update', { id: ph.id, star: ph.star }); }, 'star' + (ph.star ? ' on' : ''));
  const memo = document.createElement('input'); memo.type = 'text'; memo.className = 'memo'; memo.placeholder = 'メモ'; memo.value = autoMemo(ph.memo) ? '' : ph.memo; memo.hidden = !memo.value || memo.value === nm.textContent || ph.by === 'Claude';
  memo.onchange = () => { ph.memo = memo.value; api('/api/update', { id: ph.id, memo: ph.memo }); };
  const au = ph.audio ? new Audio('/' + ph.audio) : null;
  btn('⋯', b => { const m2 = ph.notes.length, b2 = ph.bas && ph.bas.length; popMenu(b, [
    ...(innerWidth <= 640 && (m2 || b2) ? [['整える', () => edOpen(ph, re)]] : []),
    ['ビートなしで聞く', () => play(false)], ...(au ? [['元の鼻歌を聞く', () => { if (au.paused) { au.currentTime = 0; au.play(); } else au.pause(); }]] : []), null,
    ...(!raw && m2 > 2 && !opts.shelf ? [[ph.prog ? 'コードを変える' : 'コードを付ける', () => { if (hb.hidden) { showHarm(); hb.hidden = false; } else hb.hidden = true; }]] : []),
    ...(!raw && !(b2 && m2) ? [[b2 ? 'メロディーを重ねる' : 'ベースを重ねる', () => edOpen(ph, re, b2 ? 0 : 2)]] : []),
    null,
    [sel == null ? '曲に足す' : `曲に足す（${full.chords[sel].chord} だけ）`, () => { SONG.items.push({ id: ph.id, seg: sel }); saveSong(); toast('曲に足しました'); }],
    ...(!raw ? [['スマホへ送る', () => sendOpen(ph)]] : []), ['MIDI を出す', () => api('/api/reveal', { id: ph.id })], ['メモを書く', () => { memo.hidden = false; memo.focus(); }], null,
    ['捨てる', async () => { await api('/api/trash', { id: ph.id }); LIB = LIB.filter(p => p !== ph); el.remove(); if (opts.onTrash) opts.onTrash(); dkDraw(); toast('捨てました'); }, 'もう一度押すと捨てる']]); }, 'dots');
  el.appendChild(memo);
  // 弾いたメロディーに合うコードを3案
  const hb = document.createElement('div'); hb.className = 'harm'; hb.hidden = true; el.appendChild(hb); let hn = 0;
  function showHarm() {
    const r = harmonize(ph.notes, ph.bars || 8, hn || undefined, ph.key); hb.innerHTML = ''; hn = r.n;
    const h = document.createElement('div'); h.className = 'fh'; h.textContent = keyName(r.key); hb.appendChild(h);
    for (const o of r.opts) {
      const d = document.createElement('div'); d.className = 'hr'; const nm = document.createElement('b'); nm.textContent = o.label; const cs = document.createElement('span'); cs.className = 'hc'; cs.textContent = o.prog.map(c => c.chord).join(' → '); d.append(nm, cs);
      const mk = (t, f, c) => { const b = document.createElement('button'); b.textContent = t; if (c) b.className = c; b.onclick = f; d.appendChild(b); return b; };
      mk('▶ 聴く', () => { const same = T.on && T.card === el && T._h === o; stopAll(); T._h = null; if (same) return; T.song = false; T._seg = null; setTempo(ph.bpm || 125); startTransport(tlOf({ ...ph, prog: o.prog, chn: null }, null, true), 'play', false, el); T._h = o; });
      mk('これにする', () => { stopAll(); ph.prog = o.prog; delete ph.chn; ph.progName = o.prog.map(c => c.chord).join('→'); ph.key = r.key; ph.rev = (ph.rev || 0) + 1; push(ph); const c = card(ph, { ...opts, harm: false }); el.replaceWith(c); toast('保存しました'); }, 'cb');
      hb.appendChild(d);
    }
    const d = document.createElement('div'); d.className = 'hr'; 
    for (const [n, t] of [[1, '1小節'], [2, '2小節'], [4, '4小節']]) { const b = document.createElement('button'); b.textContent = t; b.className = 'nb' + (n === hn ? ' on' : ''); b.onclick = () => { stopAll(); hn = n; showHarm(); }; d.appendChild(b); } hb.appendChild(d);
  }
  if (opts.harm) { showHarm(); hb.hidden = false; }
  return el;
}
// ================= メロディーからコードを考える =================
const KS = { M: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], m: [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17] };
function guessKey(ns) {          // 鳴っている長さから、いちばん近いキー
  const h = Array(12).fill(0); for (const n of ns) h[pc(n.p)] += Math.min(n.d, 3) + 0.15;
  const mean = a => a.reduce((x, y) => x + y, 0) / 12, cor = (a, b) => { const ma = mean(a), mb = mean(b); let u = 0, v = 0, w = 0; for (let i = 0; i < 12; i++) { u += (a[i] - ma) * (b[i] - mb); v += (a[i] - ma) ** 2; w += (b[i] - mb) ** 2; } return u / Math.sqrt(v * w + 1e-9); };
  let best = ['Am', -9]; for (let k = 0; k < 12; k++) for (const [t, nm] of [['m', MIN_[k]], ['M', MAJ_[k]]]) { const c = cor(h, KS[t].map((x, i) => KS[t][(i - k + 12) % 12])); if (c > best[1] + (t === 'M' ? 0.02 : 0)) best = [nm, c]; } return best[0];
}
function harmonize(ns, bars, n, key) {
  key = key && key !== 'none' ? key : guessKey(ns); n = n || (bars >= 8 ? 2 : 1); const segs = Math.max(1, Math.ceil(bars / n)), len = n * 4, mi = keyMinor(key), N = useSharp(key) ? SHARP : FLAT, R0 = keyRoot(key);
  // 平行の長調／短調に置きかえた度数（短調の主音＝0）で考える
  const base = mi ? R0 : (R0 + 9) % 12, C = { i: [0, 'm', 'm7'], III: [3, '', 'maj7'], iv: [5, 'm', 'm7'], v: [7, 'm', 'm7'], VI: [8, '', 'maj7'], VII: [10, '', ''], V: [7, '', '7'] };
  const styles = [
    { label: '暗い・まっすぐ', sv: 0, w: { i: .30, VI: .14, iv: .12, VII: .12, v: .05, III: 0, V: -.05 }, first: { i: .45 } },
    { label: '切ない・おしゃれ', sv: 1, w: { VI: .30, iv: .22, v: .12, III: .10, i: .05, VII: -.05, V: -.05 }, first: { VI: .45, iv: .30 } },
    { label: '明るい・開ける', sv: 0, w: { III: .34, VII: .24, VI: .16, iv: .04, i: -.02, v: -.05, V: -.3 }, first: { III: .45, VI: .25 } }];
  const segNotes = [...Array(segs)].map((_, k) => ns.filter(x => x.s + x.d > k * len + .05 && x.s < (k + 1) * len - .05).map(x => { const a = Math.max(x.s, k * len), b = Math.min(x.s + x.d, (k + 1) * len); return { q: pc(x.p), w: Math.min(b - a, 2.5) * (Math.abs(a / 2 - Math.round(a / 2)) < .12 ? 1.5 : 1) * (a - k * len < .3 ? 1.4 : 1) }; }));
  const names_ = Object.keys(C), chordOf = (d, sv) => N[(base + C[d][0]) % 12] + C[d][1 + sv], used = [];
  const opts = styles.map(st => {
    const fit = segNotes.map(sn => names_.map(d => { const q = CH[chordOf(d, st.sv)].pcs, tot = sn.reduce((a, x) => a + x.w, 0); if (!tot) return 0; let v = 0; for (const x of sn) v += x.w * (q.includes(x.q) ? 1 : q.some(p => (p + 1) % 12 === x.q) ? -.55 : .15); return 1.6 * v / tot; }));
    let sc = names_.map((d, j) => fit[0][j] + st.w[d] + (st.first[d] || 0)), bk = [];
    for (let k = 1; k < segs; k++) { const nx = [], b = []; names_.forEach((d, j) => { let m = [-9e9, 0]; names_.forEach((e, i) => { const mv = (C[d][0] - C[e][0] + 12) % 12; const v = sc[i] + (d === e ? -.55 : [5, 7].includes(mv) ? .10 : [2, 10, 8, 4].includes(mv) ? .06 : 0) - (k > 1 && bk[k - 2] && names_[bk[k - 2][i]] === d ? .12 : 0); if (v > m[0]) m = [v, i]; }); nx[j] = m[0] + fit[k][j] + st.w[d] - (used.some(u => u[k] === d) ? .10 : 0) + (k === segs - 1 && ['VII', 'v', 'iv'].includes(d) ? .08 : 0); b[j] = m[1]; }); sc = nx; bk.push(b); }
    let j = sc.indexOf(Math.max(...sc)); const path = [names_[j]]; for (let k = bk.length - 1; k >= 0; k--) { j = bk[k][j]; path.unshift(names_[j]); } used.push(path);
    const prog = []; let left = bars; for (const d of path) { const b = Math.min(n, left); left -= b; if (b > 0) prog.push({ chord: chordOf(d, st.sv), bars: b }); } return { label: st.label, prog };
  });
  return { key, n, opts };
}
// ================= 提出の棚：メロディー → 仮提出（kari）→ 本提出（final）。どちらか1つに入る =================
const STG = { kari: '仮提出', final: '本提出' }, shelf = k => LIB.filter(p => p[k]).sort((a, b) => (a[k].no || 0) - (b[k].no || 0)), finals = () => shelf('final');
async function setStage(ph, k) {
  const was = ph.final || ph.kari, name = (was && was.name !== 'メロディー' && was.name) || (ph.title || '').replace(/（.*?）/g, '').split('→').pop().trim().slice(0, 24) || phName({ ...ph, final: null, kari: null }); if (k && ph[k]) { await push(ph); toast('保存しました'); return; }
  const no = k ? Math.max(0, ...shelf(k).map(p => p[k].no || 0)) + 1 : 0; ph.final = null; ph.kari = null; if (k) ph[k] = { no, at: localIso(), name };
  ph.rev = (ph.rev || 0) + 1; { const i = LIB.findIndex(p => p.id === ph.id); if (i >= 0) LIB[i] = ph; else LIB.unshift(ph); } await push(ph); toast(k ? STG[k] + 'に入れました' : '外しました'); finCount(); if (curTab === 'fin' || curTab === 'kari') renderFin();
}
function stageMenu(at, ph, f) { popMenu(at, [[(ph.kari ? '✓ ' : '') + '仮提出', () => f('kari')], [(ph.final ? '✓ ' : '') + '本提出', () => f('final')], ...(ph.kari || ph.final ? [null, ['外す', () => f(null)]] : [])]); }
function finCount() { for (const [k, id] of [['kari', '#kariN'], ['final', '#finN']]) { const n = shelf(k).length; $(id).textContent = n ? `(${n})` : ''; } }
// コードの型：キーに関係なく、主音から数えた番号で比べる（1＝主音のコード）
const DEG = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];
function shape(ph) { if (!ph.prog || !ph.prog.some(c => CH[c.chord])) return null; const k = ph.key && ph.key !== 'none' ? ph.key : guessKey(ph.notes), r = keyRoot(k); return ph.prog.map(c => { const m = /^([A-G][♭♯]?)/.exec(c.chord); return m ? DEG[(NOTE_PC[m[1]] - r + 12) % 12] : '–'; }).filter((x, i, a) => x !== a[i - 1]).join(' → '); }
function variation(ph, keep) { return { ...ph, id: newId('k'), created: localIso(), rev: 0, crev: undefined, by: undefined, final: null, kari: null, star: true, title: phName(ph) + (keep ? ' の別案' : ' と同じコード'), memo: '', from: ph.id, notes: keep ? ph.notes.map(n => ({ ...n })) : [] }; }
function renderFin() {
  const K = curTab === 'kari' ? 'kari' : 'final', box = $(K === 'kari' ? '#kariBox' : '#finBox'), L = shelf(K); box.innerHTML = ''; finCount(); if (!L.length) { box.innerHTML = '<div class="hint show">まだありません</div>'; return; }
  const by = new Map(); for (const p of L) { const s = shape(p) || 'コードなし'; if (!by.has(s)) by.set(s, []); by.get(s).push(p); }
  for (const [s, ps] of by) {
    const h = document.createElement('div'); h.className = 'finh'; h.innerHTML = '<b></b><span></span>'; h.children[0].textContent = s === 'コードなし' ? 'コードなし' : s; h.children[1].textContent = `${ps.length}本`; box.appendChild(h);
    const g = document.createElement('div'); g.className = 'fing'; box.appendChild(g);
    for (const p of ps) {
      const w = document.createElement('div'); w.className = 'finc ' + K; const t = document.createElement('div'); t.className = 'fint'; const no = document.createElement('span'); no.textContent = String(p[K].no).padStart(2, '0'); const nm = document.createElement('input'); nm.type = 'text'; nm.value = phName(p); nm.onchange = () => { p[K].name = nm.value.trim() || p[K].name; p.rev = (p.rev || 0) + 1; push(p); }; const inf = document.createElement('i'); inf.textContent = `${p.key && p.key !== 'none' ? keyName(p.key) : ''}　テンポ${p.bpm}　${p.bars}小節`; t.append(no, nm, inf);
      const r = document.createElement('div'); r.className = 'row'; const mk = (x, f, c) => { const b = document.createElement('button'); b.textContent = x; if (c) b.className = c; b.onclick = f; r.appendChild(b); }; mk(K === 'kari' ? '本提出へ' : '仮提出へ戻す', () => setStage(p, K === 'kari' ? 'final' : 'kari'), K === 'kari' ? 'fin' : ''); if (p.prog) mk('同じコードで弾く', () => edOpen(variation(p, false), null, true), 'cb'); mk('別案を作る', () => edOpen(variation(p, true), null)); w.append(t, card(p, { shelf: true }), r); g.appendChild(w);
    }
  }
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
    const label = ph ? phName(ph) + (ph.prog && it.seg != null ? `（${progToChords(ph.prog)[it.seg].chord} の部分）` : `（${ph.bars || 8}小節）`) : '（見つかりません）';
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
  curTab = b.dataset.tab; frame.cleared = false; if (curTab === 'play') $('#seDot').hidden = true; se('tab', { name: curTab });
  if (curTab === 'lib') { if (libDirty) await loadLib(); else renderLib(); if (!humTried) { humTried = true; humScan(true); } }
  if (curTab === 'song') { if (libDirty) await loadLib(); renderSong(); }
  if (curTab === 'fin' || curTab === 'kari') { if (libDirty) await loadLib(); renderFin(); }
});
for (const [k, v] of Object.entries(BEATS)) $('#beatSel').add(new Option(k === 'none' ? 'ビートなし' : v, k)); $('#beatSel').onchange = () => { setPlan({ beat: $('#beatSel').value }); $('#beatSel').blur(); };
$('#sndB').onclick = () => { lbOpen(-1); $('#sndB').blur(); }; $('#seGo').onclick = () => { seStart(); $('#seGo').blur(); }; $('#seX').onclick = () => seEnd(false); $('#seW').onclick = () => seSee(); $('#seVo').onchange = () => { localStorage.setItem('seVoice', $('#seVo').checked ? '1' : '0'); $('#seVo').blur(); if (SE.on && !$('#seVo').checked && SE.mr) { const m = SE.mr; SE.mr = null; if (m.state !== 'inactive') m.stop(); for (const t of SE.stream.getTracks()) { t.onended = null; t.stop(); } SE.mic = 'off'; se('voiceoff'); } else if (SE.on && $('#seVo').checked && !SE.mr) seMic(); seUI(); };
$('#mark').add(new Option('なし', 'none')); for (const k of [...MIN_, ...MAJ_]) { $('#mark').add(new Option(keyName(k), k)); $('#ckey').add(new Option(keyName(k), k)); }
for (const k of [...MIN_, ...MAJ_]) $('#kKey').add(new Option(keyName(k), k)); $('#kKey').onchange = () => { setPlan(P.mode === 'on' ? { key: $('#kKey').value } : { mark: $('#kKey').value }); $('#kKey').blur(); };
$('#kPad').onclick = () => setPlan({ kb: 'pad', ...(P.mode !== 'on' && P.mark === 'none' ? { mark: 'Fm' } : {}) }); $('#kPia').onclick = () => setPlan({ kb: 'piano', ...(P.mode !== 'on' ? { mark: 'none' } : {}) }); $('#kLead').onchange = () => setPlan({ lead: $('#kLead').checked }); $('#optB').onclick = () => { const o = $('#play').classList.toggle('opt'); $('#optB').textContent = o ? '設定 ▴' : '設定 ▾'; $('#optB').blur(); };
$('#mark').onchange = () => { setPlan({ mark: $('#mark').value }); $('#mark').blur(); }; $('#ckey').onchange = () => { setPlan({ key: $('#ckey').value }); $('#ckey').blur(); }; $('#seven').onchange = () => setPlan({ seven: $('#seven').checked });
for (const n of FLAT) $('#fr').add(new Option(n, n)); for (const [k, v] of Object.entries(QNAME)) $('#fq').add(new Option(v, k)); $('#fadd').onclick = () => addChord($('#fr').value + $('#fq').value);
document.querySelectorAll('.md').forEach(b => b.onclick = () => setPlan({ mode: b.dataset.m }, true));
document.querySelectorAll('.nb').forEach(b => b.onclick = () => setPlan({ n: +b.dataset.n }, true));
$('#cSong').onclick = () => setPlan({ key: 'Fm', seven: false, seq: [...SONG4] }, true); $('#cClear').onclick = () => setPlan({ seq: [] }, true);
setPlan({});
const bpmVal = () => Math.max(40, Math.min(220, Math.round(+$('#bpm').value) || 125));
$('#bpm').value = localStorage.getItem('bpm') || '124';
$('#bpm').onchange = () => { $('#bpm').value = bpmVal(); localStorage.setItem('bpm', $('#bpm').value); $('#bpm').blur(); if (T.on && T.mode === 'rec') { stopAll(false); startRec(); } };
for (const [id, d] of [['#bpmD', -1], ['#bpmU', 1]]) $(id).onclick = () => { $('#bpm').value = bpmVal() + d; $('#bpm').onchange(); };
const goOn = () => { if (T.on && T.mode === 'rec') return; if (seWant()) seStart(); startRec(); };          // 続き：上に置いた物はそのまま
const goNew = async () => { if (SE.on && SE.nn) await seEnd(false); dkClear(); F = null; $('#found').hidden = true; goOn(); };          // 新しく：前のセッションは Claude に渡し、上を空にして始める
// 止めるのは1回だけ（12-30 So「2個押さないと止まらない」）：録音もセッションも一緒に終わり、Claude に渡る
const goStop = () => { stopAll(true); if (SE.on) seEnd(false); };
// キャンセル：この回は残さず、Claude にも渡さない（中身は Mac のごみ箱に残るので、間違えて押しても戻せる）
const goCancel = async () => { const tk = T.on && T.mode === 'rec' ? R.take : null, ph = tk && tk.notes.length ? takeObj(tk, heardBeat()) : null; if (tk) { R.take = null; R.open.clear(); stopAll(false); } const w = SE.on ? seEnd(false, true) : null; toast('キャンセルしました'); if (ph) { await push(ph); await api('/api/trash', { id: ph.id }).catch(() => { }); LIB = LIB.filter(p => p.id !== ph.id); libDirty = true; } await w; };
$('#goX').onclick = () => { $('#goX').blur(); goCancel(); }; $('#seC').onclick = () => { $('#seC').blur(); goCancel(); };
$('#go').onclick = () => { $('#go').blur(); if (T.on && T.mode === 'rec') goStop(); else goNew(); }; $('#dkG').onclick = () => { $('#dkG').blur(); goOn(); };
$('#vB').oninput = applyVol; $('#vL').oninput = applyVol;
['#fStar', '#fSrc', '#fChord'].forEach(s => $(s).onchange = () => { shown = 40; renderLib(); });
$('#more').onclick = () => { shown += 40; renderLib(); };
$('#humScan').onclick = () => humScan(false);
$('#songName').onchange = () => { SONG.name = $('#songName').value || '曲の下書き'; saveSong(); };
$('#songPlay').onclick = () => { if (T.on && T.song) { stopAll(); T.song = false; updateGo(); return; } if (!SONG.items.length) return toast('まだ空です'); T.song = true; stopAll(); setTempo(songBpm()); startTransport(songTL(), 'play', false, null); };
$('#songExport').onclick = async () => { if (!SONG.items.length) return toast('まだ空です'); const r = await api('/api/export', { ...SONG, bpm: songBpm() }); toast(r.ok ? 'MIDI を書き出して Finder に出しました' : '書き出しに失敗：' + (r.error || '')); };
let clearArmed = false;
$('#songClear').onclick = () => { if (!clearArmed) { clearArmed = true; $('#songClear').textContent = 'もう一度で空にする'; setTimeout(() => { clearArmed = false; $('#songClear').textContent = '空にする'; }, 3000); return; } SONG.items = []; saveSong(); };
window.addEventListener('keydown', e => { if (curTab !== 'play' || !$('#ed').hidden || !$('#send').hidden || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  const f = e.code === 'Space' ? () => (T.on && T.mode === 'rec') || $('#dk').hidden ? $('#go').click() : goOn() : e.key === 'Enter' ? () => dkPlay() : e.key === 'ArrowUp' ? () => dkCap() : /^[1-9]$/.test(e.key) ? () => dkPlay(+e.key - 1) : null; if (f) { e.preventDefault(); if (!e.repeat) f(); } });
window.__test = { harmonize, guessKey, plan: () => P, setPlan, noteOn: (p, v = 90) => noteOn(p, v), noteOff: p => noteOff(p),
  state: () => ({ T: { on: T.on, mode: T.mode }, take: R.take ? R.take.notes.length : null, found: F ? { a: F.a, cands: F.cands } : null }),
  score: (notes, key, end) => { const prog = progOf(key), chords = progToChords(prog); return scoreTake(notes, { chords, loop: chords.reduce((a, c) => a + c.len, 0), prog }, end); } };
document.addEventListener("pointerdown", () => { audio(); if (ctx.state !== "running") ctx.resume(); sndNeed([P.snd]); });
setInterval(() => { if (pendingKeys().length) flushPending(); }, 5000);
window.addEventListener('beforeunload', e => { if (pendingKeys().length || (T.on && T.mode === 'rec') || SE.on) { e.preventDefault(); e.returnValue = ''; } });
if (document.hasFocus()) frClaim(); initTouch(); initMIDI(); flushPending().then(loadLib); requestAnimationFrame(frame);

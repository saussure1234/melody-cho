'use strict';
// studio.js：①ロジックの音のライブラリー（この Mac の中の録音を鳴らす）②セッション（弾いた音・流した曲・声を同じ時計で残し、終わったら Claude が聞き直す）
const lbBase = () => window.SNDBASE ?? '', lbOpt = () => window.SNDOPT || {}, sndMac = () => !window.WEBAPI || /Mac/.test(navigator.platform || '') && !(navigator.maxTouchPoints > 1);

// ================= 音 =================
// 音の名札： 'piano' など＝いつでも鳴る音／ 'L:<id>:<棚>:<ロジックの名前>'＝この Mac のロジックの録音
const LB = { cats: [], list: [], by: new Map(), st: 0, open: false, part: 0, cat: '', q: '', p: null }, SM = new Map();
const SNDF = { 'ピアノ': 'piano', 'エレピ': 'ep', 'ベース': 'bass', 'シンセ': 'synth', 'プラック': 'pluck', 'パッド': 'str', 'ストリングス': 'str', 'ギター': 'pluck', 'ベル・木琴': 'bell', '管・笛': 'synth', '声': 'str' }, SREL = { 'ベース': 0.05, 'パッド': 0.45, 'ストリングス': 0.2, 'プラック': 0.22, 'ベル・木琴': 0.45, '声': 0.25, '管・笛': 0.08 };
const sndP = s => { if (!s || !s.startsWith('L:')) return null; const a = s.split(':'); return { id: a[1], cat: a[2], name: a.slice(3).join(':') }; };
const sndTok = x => `L:${x.id}:${x.cat}:${x.name}`, sndName = s => { const q = sndP(s); return q ? q.name : SNDS[s] || 'ピアノ'; }, sndCat = s => { const q = sndP(s); return q ? q.cat : s === 'bass' ? 'ベース' : ''; };
const GPTOK = 'L:' + '66cd9f0b' + ':ピアノ:Vintage Upright Piano';
function lbLoad() {
  if (LB.p) return LB.p; if (!sndMac()) return Promise.resolve(false);
  return LB.p = (async () => { try { const r = await fetch(lbBase() + '/snd/lib/index.json', lbOpt()); if (!r.ok) throw 0; const j = await r.json(); LB.cats = j.cats; LB.list = j.list; LB.by = new Map(j.list.map(x => [x.id, x])); LB.st = 2; if (LB.open) lbDraw(); return true; } catch (e) { LB.p = null; LB.st = 0; if (LB.open) lbDraw(); return false; } })();
}
// 1つの音色を読み込む（1ファイルに、鍵盤のあちこちの録音がまとめて入っている）
function smLoad(id) {
  const had = SM.get(id); if (had) { had.used = performance.now(); return had.p; } audio(); const o = { st: 1, h: [], s: [], used: performance.now(), sec: 0 }; SM.set(id, o);
  o.p = (async () => {
    const r = await fetch(`${lbBase()}/snd/lib/${id}.snd`, lbOpt()); if (!r.ok) throw new Error('読めません'); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
    await Promise.all(h.z.map(async z => { const u = await ctx.decodeAudioData(b.slice(4 + n + z.o, 4 + n + z.o + z.n)); o[z.l].push({ r: z.r, b: u }); o.sec += u.duration * u.numberOfChannels; }));
    o.h.sort((x, y) => x.r - y.r); o.s.sort((x, y) => x.r - y.r); o.st = 2; smTrim(); return true;
  })().catch(e => { SM.delete(id); return false; });
  return o.p;
}
function smTrim() {          // 使っていない音色から忘れる（メモリを食べすぎない）
  const keep = new Set([P.snd, ...(ED.snd || [])].map(s => (sndP(s) || {}).id)), L = [...SM].filter(([k, o]) => o.st === 2).sort((a, b) => a[1].used - b[1].used); let sec = L.reduce((t, [, o]) => t + o.sec, 0);
  for (const [k, o] of L) { if (sec < 700) break; if (keep.has(k)) continue; SM.delete(k); sec -= o.sec; }
}
const sndNeed = L => Promise.all([...new Set(L.map(s => (sndP(s) || {}).id).filter(Boolean))].map(smLoad));
function smOn(out, q, m, v, t) {
  const o = SM.get(q.id); if (!o) { if (sndMac()) smLoad(q.id); return null; } if (o.st !== 2) return null; o.used = performance.now();
  const soft = v < 66 && o.s.length, Z = soft ? o.s : o.h; let z = Z[0]; for (const x of Z) if (Math.abs(x.r - m) < Math.abs(z.r - m)) z = x; if (!z) return null;
  const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(); s.buffer = z.b; s.playbackRate.value = Math.pow(2, (m - z.r) / 12); f.type = 'lowpass'; f.frequency.value = Math.min(19000, 1800 + v * v * 1.5); s.connect(f).connect(g).connect(out);
  g.gain.setValueAtTime(0.85 * (soft ? 0.75 + 0.4 * v / 66 : o.s.length ? 0.5 + 0.55 * v / 110 : Math.max(0.12, Math.pow(v / 100, 1.25))), t); s.start(t); return { g, os: [s], rel: SREL[q.cat] ?? 0.12 };
}
// 決まった長さで鳴らす。part 1＝コード、2＝ベース（音が選ばれていなければ、いつもの音）
function noteAt(out, part, snd, p, v, t, d) { if (snd) leadOff(leadOn(out, p, v, t, snd), t + d); else if (part === 1) chordNote(out, p, v / 80, t, d); else if (part === 2) bassNote(out, p, v, t, d); else leadOff(leadOn(out, p, v, t), t + d); }
// いま鍵盤を弾いたら鳴る音
const curSnd = () => edOpenNow() ? ED.snd[ED.part] || [P.snd, 'ep', 'bass'][ED.part] : P.snd;

// ---- 音のライブラリー（左の板）。part：-1＝弾く画面の鍵盤、0/1/2＝整える画面の メロディー・コード・ベース
const lbFav = () => JSON.parse(localStorage.getItem('sndFav') || '[]'), lbRec = () => JSON.parse(localStorage.getItem('sndRec') || '[]');
const LBPART = { '-1': '鍵盤の音', 0: 'メロディーの音', 1: 'コードの音', 2: 'ベースの音' };
function lbOpen(part) { if (LB.open && LB.part === part) return lbClose(); LB.part = part; LB.open = true; const c = sndCat(lbCur()); LB.cat = part === 2 && !c ? 'ベース' : c || LB.cat || 'ピアノ'; LB.q = ''; $('#lbQ').value = ''; $('#lb').hidden = false; document.body.classList.add('lbon'); lbDraw(); lbLoad(); requestAnimationFrame(() => { if (edOpenNow()) edDraw(); const s = $('#lbS .on'); if (s) s.scrollIntoView({ block: 'center' }); }); }
function lbClose() { LB.open = false; $('#lb').hidden = true; document.body.classList.remove('lbon'); sndLabels(); if (edOpenNow()) requestAnimationFrame(edDraw); }
const lbCur = () => LB.part < 0 ? P.snd : ED.snd[LB.part] || (LB.part === 0 ? P.snd : '');
const lbAll = () => [...Object.entries(SNDS).map(([k, n]) => ({ tok: k, name: n, cat: 'いつでも鳴る音', tags: ['スマホでも鳴る'] })), ...LB.list.map(x => ({ tok: sndTok(x), name: x.name, cat: x.cat, tags: x.tags, id: x.id }))];
function lbRows() { const A = lbAll(), q = LB.q.trim().toLowerCase(), by = new Map(A.map(x => [x.tok, x])); if (q) return A.filter(x => { const t = (x.name + ' ' + x.cat + ' ' + (x.tags || []).join(' ')).toLowerCase(); return q.split(/\s+/).every(w => t.includes(w)); }); if (LB.cat === '★ お気に入り') return lbFav().map(t => by.get(t)).filter(Boolean); if (LB.cat === '最近') return lbRec().map(t => by.get(t)).filter(Boolean); return A.filter(x => x.cat === LB.cat); }
function lbDraw() {
  $('#lbP').textContent = LBPART[LB.part]; $('#lbNow').textContent = sndName(lbCur() || (LB.part === 1 ? 'ep' : 'bass')) + ''; const cs = ['★ お気に入り', '最近', ...LB.cats, 'いつでも鳴る音'], C = $('#lbC'), S = $('#lbS'), top = S.scrollTop; C.innerHTML = ''; S.innerHTML = '';
  for (const c of cs) { const b = document.createElement('div'); b.className = 'lbc' + (!LB.q && c === LB.cat ? ' on' : ''); b.textContent = c; const n = c === '★ お気に入り' ? lbFav().length : c === '最近' ? lbRec().length : lbAll().filter(x => x.cat === c).length, i = document.createElement('i'); i.textContent = n || ''; b.appendChild(i); b.onclick = () => { LB.cat = c; LB.q = ''; $('#lbQ').value = ''; lbDraw(); S.scrollTop = 0; }; C.appendChild(b); }
  const R = lbRows(), cur = lbCur(), F_ = lbFav(); if (!R.length) { const d = document.createElement('div'); d.className = 'lbe'; d.textContent = LB.st !== 2 && sndMac() ? '読み込んでいます…（Mac のメロディー帳が動いている時だけ出ます）' : !sndMac() ? 'ロジックの音は、Mac の Chrome で開いた時に使えます' : LB.cat === '★ お気に入り' ? 'まだありません' : LB.cat === '最近' ? 'まだありません' : '見つかりません'; S.appendChild(d); }
  for (const x of R) { const d = document.createElement('div'); d.className = 'lbs' + (x.tok === cur ? ' on' : ''); d.tabIndex = 0; d.dataset.tok = x.tok; const n = document.createElement('b'); n.textContent = x.name; const t = document.createElement('span'); t.textContent = (LB.q ? x.cat + '　' : '') + (x.tags || []).join('・'); const f = document.createElement('u'); f.textContent = F_.includes(x.tok) ? '★' : '☆'; f.className = F_.includes(x.tok) ? 'on' : ''; f.onclick = e => { e.stopPropagation(); const L = lbFav(), on = L.includes(x.tok); localStorage.setItem('sndFav', JSON.stringify(on ? L.filter(y => y !== x.tok) : [x.tok, ...L])); lbDraw(); }; d.append(n, t, f); d.onclick = () => lbPick(x.tok, d); S.appendChild(d); }
  S.scrollTop = top;
}
let lbSeq = 0;
async function lbPick(tok, el) {
  const my = ++lbSeq, q = sndP(tok); audio(); if (ctx.state !== 'running') ctx.resume(); if (LB.part < 0) setPlan({ snd: tok }); else { ED.snd[LB.part] = tok; ED.sd = true; edKeep(); if (LB.part === 0) setPlan({ snd: tok }); }
  localStorage.setItem('sndRec', JSON.stringify([tok, ...lbRec().filter(x => x !== tok)].slice(0, 16))); se('snd', { part: LB.part, name: sndName(tok) });
  for (const e of document.querySelectorAll('.lbs')) e.classList.toggle('on', e.dataset.tok === tok); $('#lbNow').textContent = sndName(tok); sndLabels(); if (el) { el.focus({ preventScroll: true }); el.classList.add('ld'); }
  const ok = q ? await smLoad(q.id) : true; if (el) el.classList.remove('ld'); if (!ok) { toast('この音を読み込めません'); return; } if (my === lbSeq && !(T.on && T.mode !== 'play') && !pressed.size) lbDemo(tok);
}
let lbG = null;
function lbDemo(tok) {          // 選んだ音で少しだけ鳴らす：いま直しているメロディーがあれば、その頭の2小節
  if (T.on) return; if (lbG) { const g = lbG; g.gain.setTargetAtTime(0, ctx.currentTime, 0.03); setTimeout(() => g.disconnect(), 400); } const g = lbG = ctx.createGain(); g.connect(LB.part > 0 ? busB : busL); const t = ctx.currentTime + 0.05, c = sndCat(tok), own = edOpenNow() ? (LB.part === 1 ? edChn() : LB.part === 2 ? edBas() : edMel()).filter(n => n.s < 8) : [], q = 60 / (edOpenNow() ? +$('#edBpm').value || 120 : BPM);
  const ns = own.length ? own.map(n => [n.s * q, n.p, Math.min(n.d, 8 - n.s) * q]) : c === 'ベース' ? [[0, 36, .4], [.5, 36, .2], [.75, 43, .2], [1, 46, .4], [1.5, 36, .8]] : LB.part === 1 || c === 'パッド' ? [[0, 53, 1.8], [0, 56, 1.8], [0, 60, 1.8], [0, 65, 1.8]] : [[0, 60, .3], [.3, 63, .3], [.6, 67, .3], [.9, 72, .9]];
  for (const [s, p, d] of ns) noteAt(g, LB.part < 0 ? 0 : LB.part, tok, p, 96, t + s, Math.max(0.08, d));
}
function sndLabels() {          // 画面のあちこちの「いまの音」
  const a = $('#sndB'); if (a) a.textContent = '♪ ' + sndName(P.snd) + ' ▾'; for (let i = 0; i < 3; i++) { const b = $('#trS' + i); if (b) { b.textContent = '♪ ' + (ED.snd[i] ? sndName(ED.snd[i]) : i === 0 ? sndName(P.snd) : 'いつもの音') + ' ▾'; b.classList.toggle('on', LB.open && LB.part === i); } }
}
window.addEventListener('keydown', e => {          // ライブラリーの中：↑↓で次の音（押した瞬間に替わって鳴る）
  if (!LB.open || !$('#lb').contains(document.activeElement)) return; const inQ = document.activeElement === $('#lbQ');
  if (e.key === 'Escape') { lbClose(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const L = [...document.querySelectorAll('.lbs')]; if (!L.length) return; let i = L.findIndex(x => x.classList.contains('on')); i = Math.max(0, Math.min(L.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))); L[i].scrollIntoView({ block: 'nearest' }); lbPick(L[i].dataset.tok, L[i]); } else if (!inQ && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { const cs = ['★ お気に入り', '最近', ...LB.cats, 'いつでも鳴る音'], i = cs.indexOf(LB.cat); LB.cat = cs[Math.max(0, Math.min(cs.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1)))]; lbDraw(); const f = $('#lbS .lbs'); if (f) f.focus(); } else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);

document.addEventListener('DOMContentLoaded', () => { sndLabels(); seUI(); });

// ================= セッション =================
// はじめる〜「終わる」まで：声・弾いた音・流した曲・押した操作を、同じ時計で残す。声は4秒ごとに この画面の中 → Mac の順に控える（途中で落ちても残る）
const SE = { on: false, sid: '', t0: 0, ev: [], en: 0, mr: null, stream: null, seg: -1, last: 0, mic: '', lv: 0, vt: 0 };
const seNow = () => Math.round(performance.now() - SE.t0), seCan = () => sndMac(), seWant = () => seCan() && localStorage.getItem('seVoice') !== '0';
function se(k, o) { if (SE.on) { if (k === 'n') SE.nn++; SE.ev.push({ t: seNow(), k, ...o }); SE.last = performance.now(); } }
let seDb = null; const seOpen = () => seDb || (seDb = new Promise((ok, ng) => { const r = indexedDB.open('melody-sess', 1); r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'k' }); r.onsuccess = () => ok(r.result); r.onerror = () => { seDb = null; ng(r.error); }; }));
const seTx = async (mode, f) => { const db = await seOpen(); return new Promise((ok, ng) => { const t = db.transaction('q', mode), r = f(t.objectStore('q')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ng(t.error); }); };
async function sePut(sid, f, data) { try { await seTx('readwrite', s => s.put({ k: sid + '/' + f, sid, f, data })); } catch (e) { SE.mem = (SE.mem || []).concat({ k: sid + '/' + f, sid, f, data }); } seFlush(); }
let seBusy = false; SE.wait = 0;
async function seFlush() {          // 控え → Mac（届いた物から消す）。順番は 操作 → 声 → 終わりの印
  if (seBusy || !seCan()) return; seBusy = true;
  try { for (let go = 0; go < 400; go++) { const x = (SE.mem && SE.mem[0]) || await seTx('readonly', s => s.openCursor()).then(c => c && c.value); if (!x) break; const c = new AbortController(), tm = setTimeout(() => c.abort(), 15000); let r = null; try { r = await (await fetch(`${window.WEBAPI ? 'http://127.0.0.1:8765' : ''}/api/sess?sid=${x.sid}&f=${x.f}`, { method: 'POST', body: x.data, headers: { 'Content-Type': 'application/octet-stream' }, signal: c.signal, ...lbOpt() })).json(); } catch (e) { } finally { clearTimeout(tm); } if (!r || !r.ok) { SE.bad = (SE.bad || 0) + 1; break; } SE.bad = 0; if (SE.mem && SE.mem[0] === x) SE.mem.shift(); else await seTx('readwrite', s => s.delete(x.k)); if (x.f === 'z') { sePull(); } } } catch (e) { } finally { seBusy = false; }
}
function seEvents() { if (!SE.ev.length) return; const b = SE.ev; SE.ev = []; sePut(SE.sid, 'e-' + String(SE.en++).padStart(6, '0'), new Blob([JSON.stringify(b)], { type: 'application/json' })); }
async function seStart() {
  if (SE.on || !seCan()) return; Object.assign(SE, { on: true, nn: 0, sid: newId('s'), t0: performance.now(), ev: [], en: 0, seg: -1, last: performance.now(), mic: 'open', vt: 0 }); localStorage.setItem('seOpen:' + TAB, JSON.stringify({ sid: SE.sid, n: 0, at: Date.now() })); se('start', { at: localIso(), bpm: bpmVal(), snd: sndName(P.snd) }); seUI(); seMic();
}
async function seMic() {
  if (!seWant()) { SE.mic = 'off'; seUI(); return; } const sid = SE.sid;
  try {
    const ds = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'), own = ds.find(d => d.deviceId !== 'default' && /内蔵|built-?in|macbook/i.test(d.label)), base = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };          // 本体のマイクを優先（イヤホンのマイクを使うと、聞こえる音の質が落ちるため）
    const st = await navigator.mediaDevices.getUserMedia({ audio: own ? { ...base, deviceId: { ideal: own.deviceId } } : base }); if (!SE.on || SE.sid !== sid) { for (const t of st.getTracks()) t.stop(); return; } SE.stream = st; SE.mic = 'on'; SE.micName = st.getAudioTracks()[0] ? st.getAudioTracks()[0].label.replace(/\s*\(.*\)$/, '') : '';
    const type = ['audio/webm;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t)), mr = SE.mr = new MediaRecorder(st, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 48000 }), seg = ++SE.seg; let n = 0; mr.ondataavailable = e => { if (e.data && e.data.size) sePut(sid, `v${String(seg).padStart(2, '0')}-${String(n++).padStart(6, '0')}`, e.data); };
    mr.onstart = () => se('voice', { seg, mime: mr.mimeType, mic: SE.micName }); st.getAudioTracks()[0].onended = () => { if (SE.on && SE.mr === mr) { se('voiceend', { seg }); SE.mic = 'lost'; seUI(); setTimeout(() => { if (SE.on && SE.sid === sid) seMic(); }, 1500); } };
    mr.start(4000); audio(); const an = ctx.createAnalyser(); an.fftSize = 1024; const src = ctx.createMediaStreamSource(st), d = new Float32Array(1024); src.connect(an); const tick = () => { if (SE.mr !== mr || mr.state !== 'recording') { src.disconnect(); return; } an.getFloatTimeDomainData(d); let s = 0; for (const x of d) s += x * x; SE.lv = Math.sqrt(s / d.length); if (SE.lv > 0.02) { SE.vt = performance.now(); SE.last = performance.now(); } $('#seL u').style.width = Math.min(100, Math.round(100 * Math.sqrt(SE.lv * 6))) + '%'; setTimeout(tick, 90); }; tick();
  } catch (e) { SE.mic = e && e.name === 'NotAllowedError' ? 'deny' : 'none'; se('nomic', { why: String(e && e.name) }); }
  seUI();
}
async function seEnd(auto, cancel) {
  if (!SE.on) return; if (T.on && (T.mode === 'rec' || T.mode === 'edit')) { if (T.mode === 'rec') stopAll(true); else edStop(); }
  const sid = SE.sid, dur = seNow(); se('end', { auto: !!auto, ...(cancel ? { cancel: true } : {}) }); SE.on = false; seUI(); const mr = SE.mr; SE.mr = null; const nev = SE.ev; SE.ev = nev; seEvents();
  if (mr && mr.state !== 'inactive') await new Promise(r => { const p = mr.onstop; mr.onstop = () => { if (p) p(); setTimeout(r, 60); }; mr.stop(); setTimeout(r, 2500); }); if (SE.stream) for (const t of SE.stream.getTracks()) { t.onended = null; t.stop(); } SE.stream = null; SE.mic = '';
  await sePut(sid, 'z', new Blob([JSON.stringify({ dur, at: localIso(), auto: !!auto, ...(cancel ? { cancel: true } : {}) })], { type: 'application/json' })); localStorage.removeItem('seOpen:' + TAB); seUI(); if (cancel) return; toast('Claude に渡しました'); SEL.unshift({ sid, at: localIso(), dur, state: 'wait' }); seList();
}
function seChip() {          // 画面の上：まとめ中／できた
  const b = $('#seW'); if (!b) return; const w = SEL.find(x => x.state !== 'done'), seen = localStorage.getItem('seSeen') || '', d = SEL.find(x => x.state === 'done'); if (SE.on || !w && (!d || d.sid <= seen)) { b.hidden = true; return; }
  b.hidden = false; b.classList.toggle('done', !w); b.textContent = w ? (w.state === 'seen' ? 'Claude が聞いています ' : 'Claude に渡しました ') + mmss(Math.max(0, (Date.now() - new Date(w.at)) / 1000)) : (d.items || []).length ? `まとめ ${d.items.length}本` : 'Claude から返事';
}
function seSee() { if (edOpenNow()) return toast('整える画面を閉じると見られます'); if (curTab !== 'play') document.querySelector('nav [data-tab=play]').click(); const d = SEL.find(x => x.state === 'done'); if (d && !SEL.some(x => x.state !== 'done')) localStorage.setItem('seSeen', d.sid); seChip(); requestAnimationFrame(() => $('#sess').scrollIntoView({ behavior: 'smooth', block: 'start' })); }
function seUI() {
  const p = $('#sePill'); if (!p) return; p.hidden = !SE.on; $('#seX').hidden = $('#seC').hidden = T.on && T.mode === 'rec'; $('#seGo').hidden = SE.on || !seCan(); $('#seVo').checked = localStorage.getItem('seVoice') !== '0'; $('#seVoW').hidden = !seCan(); if (!SE.on) return;
  $('#seT').textContent = mmss(seNow() / 1000); const m = { on: '', open: 'マイク…', off: '声なし', deny: '声は録れていません（マイクの許可なし）', none: '声は録れていません（マイクなし）', lost: 'マイクが外れました' }[SE.mic] || ''; $('#seM').textContent = SE.bad > 3 ? 'Mac に届いていません（控えあり）' : m; $('#seM').className = /録れて|外れ|届いて/.test($('#seM').textContent) ? 'ng' : ''; $('#seL').hidden = SE.mic !== 'on'; p.title = SE.micName || '';
}
setInterval(() => { seChip(); if (!T.on && !SE.on) dkAuto(); if (SE.on) { seUI(); if (T.on || pressed.size) SE.last = performance.now(); if (performance.now() - SE.last > 8 * 60000) seEnd(true); } }, 1000);
setInterval(() => { if (SE.on) seEvents(); seFlush(); }, 3000);
// ---- Claude がまとめた物（弾く画面の下に出る）
let SEL = [], seSig = '';
async function sePull() { if (!seCan()) return; try { const l = await (await fetch(`${window.WEBAPI ? 'http://127.0.0.1:8765' : ''}/api/sess?list=1`, { ...lbOpt() })).json(); if (Array.isArray(l)) { SEL = l; seList(); } } catch (e) { } }
const seWaiting = () => SEL.some(x => x.state !== 'done');
setInterval(() => { if (!document.hidden && seWaiting()) sePull(); }, 5000);
async function seList() {
  const box = $('#sess'); if (!box) return; const L = SEL.slice(0, 6), sig = JSON.stringify(L.map(x => [x.sid, x.state, (x.items || []).length, (x.items || []).map(i => !!LIB.find(p => p.id === i.id))])); if (sig === seSig) { for (const x of L) { const e = box.querySelector(`[data-w="${x.sid}"]`); if (e) e.textContent = seWaitT(x); } return; }
  if (L.some(x => x.state === 'done' && (x.items || []).some(i => !LIB.find(p => p.id === i.id))) && !seList.b) { seList.b = true; try { await api('/api/inbox', undefined, 6000); await loadLib(); } catch (e) { } setTimeout(() => { seList.b = false; }, 8000); }
  const was = seSig, wasDone = was && was !== '[]' ? JSON.parse(was).filter(x => x[1] === 'done').map(x => x[0]) : null; seSig = JSON.stringify(L.map(x => [x.sid, x.state, (x.items || []).length, (x.items || []).map(i => !!LIB.find(p => p.id === i.id))])); box.innerHTML = ''; box.hidden = !L.length; if (!L.length) return;
  const h = document.createElement('div'); h.className = 'seh'; h.textContent = 'まとめ'; box.appendChild(h);
  L.forEach((x, k) => {
    const d = document.createElement('details'); d.className = 'ses'; d.open = k === 0; const s = document.createElement('summary'), t = new Date(x.at); s.textContent = `${t.getMonth() + 1}/${t.getDate()} ${pad2(t.getHours())}:${pad2(t.getMinutes())}　${mmss((x.dur || 0) / 1000)}` + (x.state === 'done' ? `　${(x.items || []).length}本` : ''); d.appendChild(s);
    if (x.state !== 'done') { const w = document.createElement('div'); w.className = 'sew'; w.dataset.w = x.sid; w.textContent = seWaitT(x); d.appendChild(w); } else {
      const y = document.createElement('div'); y.className = 'sey'; y.textContent = x.say || ''; d.appendChild(y); if ((x.items || []).length > 1) { const b = document.createElement('button'); b.className = 'go2'; b.textContent = `${x.items.length}本とも上に置く`; b.onclick = () => { dkFrom(x, true); dkTop(); }; d.appendChild(b); } const g = document.createElement('div'); g.className = 'seg2'; d.appendChild(g);
      for (const i of x.items || []) { const ph = LIB.find(p => p.id === i.id); if (ph) { const c = card(ph, { quote: i.quote ? `${i.at || ''}「${i.quote}」` : '' }); if (i.note) c.title = i.note; g.appendChild(c); } }
    } box.appendChild(d);
  });
  dkAuto();
  if (wasDone && L.some(x => x.state === 'done' && !wasDone.includes(x.sid))) { toast('Claude から届きました'); $('#seDot').hidden = curTab === 'play' && !edOpenNow(); seChip(); }
}
const seWaitT = x => { const s = Math.max(0, Math.round((Date.now() - new Date(x.at)) / 1000)); return x.state === 'seen' ? `Claude が聞いています　${mmss(s)}` : s > 120 ? `順番待ち　${mmss(s)}（Claude のアプリを開くと始まります）` : `Claude に渡しました　${mmss(s)}`; };
// 前のセッションの途中で画面が閉じていたら、終わりの印を付けて渡す
(async () => { await TABOK; for (const k of ['seOpen:' + TAB, ...await tabLeft('seOpen')]) { let o = null; try { o = JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { } if (SE.on && o && o.sid === SE.sid) continue; localStorage.removeItem(k); if (o && o.sid) await sePut(o.sid, 'z', new Blob([JSON.stringify({ dur: 0, at: localIso(), auto: true, broke: true })], { type: 'application/json' })); } setTimeout(() => { seFlush(); sePull(); lbLoad(); }, 600); })();

// ================= 上＝聞く／下＝弾く =================
// 上に取れたメロディーを並べ、押した時だけ1回鳴らす（ビートと録音は止めない）。弾いている途中で「今のを取る」と、上に増える
const DK = Object.assign({ ids: [], i: 0, sid: '' }, (() => { try { return JSON.parse(sessionStorage.getItem('deck') || localStorage.getItem('deck')) || {}; } catch (e) { return {}; } })(), { on: false, g: null, a: 0, len: 0, tm: 0 });
const dkKeep = () => { const d = JSON.stringify({ ids: DK.ids, i: DK.i, sid: DK.sid, base: DK.base }); sessionStorage.setItem('deck', d); localStorage.setItem('deck', d); }, dkPh = () => LIB.find(p => p.id === DK.ids[DK.i]), dkTop = () => { if (curTab !== 'play') document.querySelector('nav [data-tab=play]').click(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
const dkTempo = () => { const ph = dkPh(); if (!ph || T.on && T.mode === 'rec') return; $('#bpm').value = Math.round(ph.bpm || 124); localStorage.setItem('bpm', $('#bpm').value); };
function dkFrom(x, force) {          // セッションのまとめを上に並べる（同じセッションで自分が取った物は残す）
  if (!force && ((x.sid || '') <= (DK.sid || '') || x.sid < (DK.base || ''))) return; const n = (x.items || []).map(i => i.id).filter(i => LIB.some(p => p.id === i)); if (!n.length) return;
  DK.ids = [...n, ...DK.ids.filter(i => !n.includes(i) && (LIB.find(p => p.id === i) || {}).sess0 === x.sid)].slice(0, 9); DK.i = 0; DK.sid = x.sid; dkStop(); dkKeep(); dkTempo(); dkDraw();
}
function dkClear() { dkStop(); DK.ids = []; DK.i = 0; DK.base = newId('s').slice(0, 15); dkKeep(); dkDraw(); }          // 前のまとめが後から届いても、新しく始めた上には割り込ませない
function dkAuto() { const d = SEL.find(x => x.state === 'done' && (x.items || []).length); if (d && !T.on && !SE.on) dkFrom(d); }
function dkPut(ph) { if (!LIB.some(p => p.id === ph.id)) LIB.unshift(ph); if (!DK.ids.includes(ph.id)) DK.ids = [...DK.ids, ph.id].slice(-9); DK.i = DK.ids.indexOf(ph.id); dkStop(); if (T.on && T.mode === 'play') stopAll(); dkKeep(); dkTempo(); dkDraw(); dkTop(); }
function dkDraw() {
  const L = DK.ids.filter(i => LIB.some(p => p.id === i)); if (LIB.length && L.length !== DK.ids.length) { const c = DK.ids[DK.i]; DK.ids = L; DK.i = Math.max(0, L.indexOf(c)); dkKeep(); }
  $('#dk').hidden = !L.length; if (!L.length) return; const box = $('#dkT'); box.innerHTML = '';
  DK.ids.forEach((id, i) => { const ph = LIB.find(p => p.id === id); if (!ph) return; const b = document.createElement('button'); b.className = 'dkc' + (i === DK.i ? ' on' : ''); const k = document.createElement('i'), n = document.createElement('span'), x = document.createElement('u'); k.textContent = i + 1; n.textContent = phName(ph); x.textContent = '×'; x.title = '上から外す'; x.onclick = e => { e.stopPropagation(); if (i === DK.i) dkStop(); DK.ids.splice(i, 1); if (DK.i >= i && DK.i) DK.i--; dkKeep(); dkDraw(); }; b.append(k, n, x); b.onclick = () => { b.blur(); if (i === DK.i) dkPlay(); else { dkStop(); DK.i = i; dkKeep(); dkTempo(); dkDraw(); dkPlay(); } }; box.appendChild(b); });
  dkUI(); dkFrame(true);
}
const dkOn = () => DK.on || T.on && T.mode === 'play' && T.tl && T.tl.deck;
function dkUI() { const b = $('#dkP'); if (b) { const t = dkOn() ? '■ とめる' : '▶ 聞く'; if (b.textContent !== t) b.textContent = t; b.classList.toggle('stop', !!dkOn()); } $('#dkG').hidden = T.on && T.mode === 'rec'; }
function dkFrame(force) {          // 上の絵と、いま鳴っている所
  const ph = dkPh(); if ($('#dk').hidden || !ph) return; const o = dkOn(); if (!o && !force && !dkFrame.was) return; dkFrame.was = o; const tl = tlOf(ph, null, true); let b = null;
  if (DK.on) b = (ctx.currentTime - (ctx.outputLatency || 0) - DK.a) / SPB; else if (o) b = (ctx.currentTime - (ctx.outputLatency || 0) - T.t0) / SPB; drawRoll($('#dkR'), tl, { scale: ph.key ? scaleOf(ph.key) : null, playhead: b });
}
function dkStop() { if (!DK.on) return; DK.on = false; clearTimeout(DK.tm); const g = DK.g; DK.g = null; if (g) { g.gain.setTargetAtTime(0, ctx.currentTime, 0.02); setTimeout(() => g.disconnect(), 300); } dkUI(); dkFrame(true); }
async function dkPlay(i) {
  if (i != null) { if (!DK.ids[i]) return; if (i !== DK.i) { dkStop(); if (dkOn()) stopAll(); DK.i = i; dkKeep(); dkTempo(); dkDraw(); } } const ph = dkPh(); if (!ph) return; if (dkOn()) { if (DK.on) dkStop(); else stopAll(); return; }
  audio(); if (ctx.state !== 'running') ctx.resume(); const S = ph.snd || {}; await sndNeed([S.m || P.snd, S.c, S.b]); if (dkOn() || dkPh() !== ph) return; const tl = tlOf(ph, null, true);
  if (!(T.on && T.mode === 'rec')) { T.song = false; T._seg = null; stopAll(); setTempo(ph.bpm || 125); startTransport({ ...tl, deck: true }, 'play', false, null); return; }
  // 録音中：次の拍の区切りから、1回だけ重ねて鳴らす
  const q = P.mode === 'on' ? 4 : 2, now = (ctx.currentTime + 0.09 - T.t0) / SPB, b = Math.max(0, Math.ceil(now / q) * q), t = DK.a = T.t0 + b * SPB, g = DK.g = ctx.createGain(), at = n => t + Math.max(0, n.s) * SPB, ln = n => Math.max(0.06, n.d * SPB); g.connect(busL); DK.on = true; DK.len = tl.total;
  for (const n of tl.notes) noteAt(g, 0, S.m || P.snd, n.p, n.v || 90, at(n), ln(n)); for (const n of tl.bas || []) noteAt(g, 2, S.b, n.p, n.v || 90, at(n), ln(n));
  if (P.mode !== 'on') { const c = ctx.createGain(); c.gain.value = 0.5; c.connect(g); if (tl.chn) for (const n of tl.chn) noteAt(c, 1, S.c, n.p, n.v || 80, at(n), ln(n)); else for (const x of tl.chords) if (CH[x.chord]) pad(c, CH[x.chord].voice, t + x.start * SPB, x.len * SPB); }
  se('deck', { id: ph.id, title: phName(ph), b: +b.toFixed(2), len: tl.total }); DK.tm = setTimeout(dkStop, (t - ctx.currentTime + tl.total * SPB) * 1000 + 250); dkUI();
}
// ---- 今のを取る：弾いたばかりのひとかたまり（間が空いた所から）。ずっとくり返していたら最後の2周
function dkCut(ns) {
  const L = ns[ns.length - 1].s, cut = (a, len) => ns.filter(n => n.s >= a - 0.15 && n.s < a + len - 0.15);
  let i = ns.length - 1; while (i > 0 && (ns.length - i < 3 || ns[i].s - (ns[i - 1].s + ns[i - 1].d) < 2) && L - ns[i - 1].s < 32) i--; const run = { a: ns[i].s, len: L - ns[i].s + 0.5 }; if (run.len < 6.5) return run;          // 間が空いた後のひとかたまりが短ければ、それだけ
  for (const p of [4, 8, 16]) {
    const H = []; for (let i = 0; i < ns.length; i++) { const h = ns[i].s; if (h <= L - 2 * p || h - p < ns[0].s - 0.3) continue; const A_ = cut(h - p, p), B_ = cut(h, p); if (B_.length < 3 || A_.length < 3) continue; const m = sim(grid(A_, h - p), grid(B_, h)); if (m >= 0.7) H.push({ h, gap: h - ns[i - 1].s, m }); }
    if (!H.length) continue; const g = Math.max(...H.map(x => x.gap)), x = H.filter(x => x.gap >= g * 0.85).pop(); return p < 8 ? { a: x.h - p, len: 2 * p } : { a: x.h, len: p };
  }
  return run;
}
async function dkCap() {
  const rec = T.on && T.mode === 'rec' && R.take, now = performance.now(); let ns = rec ? takeNotes(R.take, heardBeat()) : RB.map(n => ({ p: n.p, v: n.v, s: n.t / 1000 / SPB, d: (n.d ?? now - n.t) / 1000 / SPB }));
  ns = ns.filter(n => n.d > 0.05 && n.v >= 20).sort((a, b) => a.s - b.s); if (!rec && ns.length) { const e = ns[ns.length - 1].s - 64; ns = ns.filter(n => n.s > e); } if (ns.length < 2) return toast('まだ弾いていません');
  const c = dkCut(ns), W = ns.filter(n => n.s >= c.a - 0.15 && n.s < c.a + c.len - 0.15), a = rec ? 2 * Math.floor((c.a + 0.3) / 2) : c.a, end = Math.max(...W.map(n => n.s + Math.min(n.d, 1))) - a, bars = [1, 2, 4, 8, 16].find(b => b * 4 >= end - 0.35) || 16, out = W.map(n => { const s = Math.max(0, n.s - a); return { p: n.p, v: n.v, s: +s.toFixed(4), d: +Math.max(0.05, Math.min(n.d, bars * 4 - s)).toFixed(4) }; }).filter(n => n.s < bars * 4 - 0.05);
  const bass_ = sndCat(P.snd) === 'ベース', ph = { id: newId('u'), created: localIso(), source: '鍵盤', star: true, bpm: rec ? BPM : bpmVal(), key: nowKey(), prog: null, progName: 'コードなし', beat: P.beat, bars, notes: bass_ ? [] : out, ...(bass_ ? { bas: out, snd: { b: P.snd } } : { snd: { m: P.snd } }), memo: '', rev: 1, ...(rec ? { take: R.take.id, from: +a.toFixed(3) } : {}), ...(SE.on ? { sess0: SE.sid } : {}) };
  if (rec && P.mode === 'on') { const pr = progFrom(T.tl, a, bars * 4); if (pr.reduce((x, y) => x + y.bars, 0) === bars) { ph.prog = pr; ph.progName = progLabel(pr); } }
  LIB.unshift(ph); const cur = DK.ids[DK.i]; DK.ids = [...DK.ids, ph.id].slice(-9); DK.i = DK.on && DK.ids.includes(cur) ? DK.ids.indexOf(cur) : DK.ids.length - 1; se('cap', { id: ph.id, from: +a.toFixed(2), bars }); dkKeep(); dkDraw(); const b = $('#dkC'); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 500); const ok = await push(ph); toast(ok ? '取りました' : '画面の中に控えました');
}
$('#dkP').onclick = () => { $('#dkP').blur(); dkPlay(); }; $('#dkC').onclick = () => { $('#dkC').blur(); dkCap(); }; $('#dkR').onclick = () => dkPlay(); $('#dkE').onclick = () => { const ph = dkPh(); if (ph) edOpen(ph, () => loadLib()); };

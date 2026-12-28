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
  $('#lbP').textContent = LBPART[LB.part]; $('#lbNow').textContent = sndName(lbCur() || (LB.part === 1 ? 'ep' : 'bass')) + (lbCur() ? '' : '（いつもの音）'); const cs = ['★ お気に入り', '最近', ...LB.cats, 'いつでも鳴る音'], C = $('#lbC'), S = $('#lbS'), top = S.scrollTop; C.innerHTML = ''; S.innerHTML = '';
  for (const c of cs) { const b = document.createElement('div'); b.className = 'lbc' + (!LB.q && c === LB.cat ? ' on' : ''); b.textContent = c; const n = c === '★ お気に入り' ? lbFav().length : c === '最近' ? lbRec().length : lbAll().filter(x => x.cat === c).length, i = document.createElement('i'); i.textContent = n || ''; b.appendChild(i); b.onclick = () => { LB.cat = c; LB.q = ''; $('#lbQ').value = ''; lbDraw(); S.scrollTop = 0; }; C.appendChild(b); }
  const R = lbRows(), cur = lbCur(), F_ = lbFav(); if (!R.length) { const d = document.createElement('div'); d.className = 'lbe'; d.textContent = LB.st !== 2 && sndMac() ? 'ロジックの音を読み込んでいます…（Mac の「メロディー帳」が動いていないと出ません）' : !sndMac() ? 'ロジックの音は、Mac の Chrome で開いた時に使えます' : LB.cat === '★ お気に入り' ? '音の右の ☆ を押すと、ここに集まります' : LB.cat === '最近' ? '選んだ音が、ここに並びます' : '見つかりません'; S.appendChild(d); }
  for (const x of R) { const d = document.createElement('div'); d.className = 'lbs' + (x.tok === cur ? ' on' : ''); d.tabIndex = 0; d.dataset.tok = x.tok; const n = document.createElement('b'); n.textContent = x.name; const t = document.createElement('span'); t.textContent = (LB.q ? x.cat + '　' : '') + (x.tags || []).join('・'); const f = document.createElement('u'); f.textContent = F_.includes(x.tok) ? '★' : '☆'; f.className = F_.includes(x.tok) ? 'on' : ''; f.onclick = e => { e.stopPropagation(); const L = lbFav(), on = L.includes(x.tok); localStorage.setItem('sndFav', JSON.stringify(on ? L.filter(y => y !== x.tok) : [x.tok, ...L])); lbDraw(); }; d.append(n, t, f); d.onclick = () => lbPick(x.tok, d); S.appendChild(d); }
  S.scrollTop = top;
}
let lbSeq = 0;
async function lbPick(tok, el) {
  const my = ++lbSeq, q = sndP(tok); audio(); if (ctx.state !== 'running') ctx.resume(); if (LB.part < 0) setPlan({ snd: tok }); else { ED.snd[LB.part] = tok; ED.sd = true; edKeep(); if (LB.part === 0) setPlan({ snd: tok }); }
  localStorage.setItem('sndRec', JSON.stringify([tok, ...lbRec().filter(x => x !== tok)].slice(0, 16))); se('snd', { part: LB.part, name: sndName(tok) });
  for (const e of document.querySelectorAll('.lbs')) e.classList.toggle('on', e.dataset.tok === tok); $('#lbNow').textContent = sndName(tok); sndLabels(); if (el) { el.focus({ preventScroll: true }); el.classList.add('ld'); }
  const ok = q ? await smLoad(q.id) : true; if (el) el.classList.remove('ld'); if (!ok) { toast('この音を読み込めませんでした（Mac の「メロディー帳」が動いているか確かめてください）'); return; } if (my === lbSeq && !(T.on && T.mode !== 'play') && !pressed.size) lbDemo(tok);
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
function se(k, o) { if (SE.on) { SE.ev.push({ t: seNow(), k, ...o }); SE.last = performance.now(); } }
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
  if (SE.on || !seCan()) return; Object.assign(SE, { on: true, sid: newId('s'), t0: performance.now(), ev: [], en: 0, seg: -1, last: performance.now(), mic: 'open', vt: 0 }); localStorage.setItem('seOpen', JSON.stringify({ sid: SE.sid, n: 0 })); se('start', { at: localIso(), bpm: bpmVal(), snd: sndName(P.snd) }); seUI(); seMic();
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
async function seEnd(auto) {
  if (!SE.on) return; if (T.on && (T.mode === 'rec' || T.mode === 'edit')) { if (T.mode === 'rec') stopAll(true); else edStop(); }
  const sid = SE.sid, dur = seNow(); se('end', { auto: !!auto }); SE.on = false; const mr = SE.mr; SE.mr = null; const nev = SE.ev; SE.ev = nev; seEvents();
  if (mr && mr.state !== 'inactive') await new Promise(r => { const p = mr.onstop; mr.onstop = () => { if (p) p(); setTimeout(r, 60); }; mr.stop(); setTimeout(r, 2500); }); if (SE.stream) for (const t of SE.stream.getTracks()) { t.onended = null; t.stop(); } SE.stream = null; SE.mic = '';
  await sePut(sid, 'z', new Blob([JSON.stringify({ dur, at: localIso(), auto: !!auto })], { type: 'application/json' })); localStorage.removeItem('seOpen'); seUI(); toast(auto ? 'しばらく音が無かったので、セッションを終わりにして Claude に渡しました' : 'Claude に渡しました。聞き直して、良かった所をまとめます'); SEL.unshift({ sid, at: localIso(), dur, state: 'wait' }); seList();
}
function seChip() {          // 画面の上：まとめ中／できた
  const b = $('#seW'); if (!b) return; const w = SEL.find(x => x.state !== 'done'), seen = localStorage.getItem('seSeen') || '', d = SEL.find(x => x.state === 'done'); if (SE.on || !w && (!d || d.sid <= seen)) { b.hidden = true; return; }
  b.hidden = false; b.classList.toggle('done', !w); b.textContent = w ? (w.state === 'seen' ? 'Claude が聞き直しています… ' : 'Claude に渡しました… ') + mmss(Math.max(0, (Date.now() - new Date(w.at)) / 1000)) : `セッションのまとめができました（${(d.items || []).length}本）→ 見る`;
}
function seSee() { if (edOpenNow()) return toast('整える画面を閉じると、「弾く」の下に出ています'); if (curTab !== 'play') document.querySelector('nav [data-tab=play]').click(); const d = SEL.find(x => x.state === 'done'); if (d && !SEL.some(x => x.state !== 'done')) localStorage.setItem('seSeen', d.sid); seChip(); requestAnimationFrame(() => $('#sess').scrollIntoView({ behavior: 'smooth', block: 'start' })); }
function seUI() {
  const p = $('#sePill'); if (!p) return; p.hidden = !SE.on; $('#seGo').hidden = SE.on || !seCan(); $('#seVo').checked = localStorage.getItem('seVoice') !== '0'; $('#seVoW').hidden = !seCan(); $('#seHint').hidden = !seCan(); if (!SE.on) return;
  $('#seT').textContent = 'セッション ' + mmss(seNow() / 1000); const m = { on: '声も録っています', open: 'マイクを開いています…', off: '声は録っていません', deny: '声は録れていません（マイクの許可なし）', none: '声は録れていません（マイクなし）', lost: 'マイクが外れました。つなぎ直しています…' }[SE.mic] || ''; $('#seM').textContent = SE.bad > 3 ? '控えは画面の中に残っています（Mac に届いていません）' : m; $('#seM').className = /録れて|外れ|届いて/.test($('#seM').textContent) ? 'ng' : ''; $('#seL').hidden = SE.mic !== 'on'; p.title = SE.micName || '';
}
setInterval(() => { seChip(); if (SE.on) { seUI(); if (T.on || pressed.size) SE.last = performance.now(); if (performance.now() - SE.last > 8 * 60000) seEnd(true); } }, 1000);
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
  const h = document.createElement('div'); h.className = 'seh'; h.textContent = 'セッションのまとめ'; box.appendChild(h);
  L.forEach((x, k) => {
    const d = document.createElement('details'); d.className = 'ses'; d.open = k === 0 || x.state !== 'done'; const s = document.createElement('summary'), t = new Date(x.at); s.textContent = `${t.getMonth() + 1}/${t.getDate()} ${pad2(t.getHours())}:${pad2(t.getMinutes())}　${mmss((x.dur || 0) / 1000)}` + (x.state === 'done' ? `　${(x.items || []).length}本` : ''); d.appendChild(s);
    if (x.state !== 'done') { const w = document.createElement('div'); w.className = 'sew'; w.dataset.w = x.sid; w.textContent = seWaitT(x); d.appendChild(w); } else {
      const y = document.createElement('div'); y.className = 'sey'; y.textContent = x.say || ''; d.appendChild(y); const g = document.createElement('div'); g.className = 'seg2'; d.appendChild(g);
      for (const i of x.items || []) { const c = document.createElement('div'); c.className = 'sei'; const b = document.createElement('div'); b.className = 'sein'; const n = document.createElement('b'); n.textContent = i.title || ''; b.appendChild(n); if (i.quote) { const q = document.createElement('span'); q.className = 'seq'; q.textContent = `${i.at || ''}「${i.quote}」`; b.appendChild(q); } if (i.note) { const q = document.createElement('p'); q.textContent = i.note; b.appendChild(q); } c.appendChild(b); const ph = LIB.find(p => p.id === i.id); if (ph) c.appendChild(card(ph, {})); else { const q = document.createElement('div'); q.className = 'hint show'; q.textContent = '読み込んでいます…（捨てた場合は出ません）'; c.appendChild(q); } g.appendChild(c); }
    } box.appendChild(d);
  });
  if (wasDone && L.some(x => x.state === 'done' && !wasDone.includes(x.sid))) { toast('Claude がセッションをまとめました'); $('#seDot').hidden = curTab === 'play' && !edOpenNow(); seChip(); }
}
const seWaitT = x => { const s = Math.max(0, Math.round((Date.now() - new Date(x.at)) / 1000)); return x.state === 'seen' ? `Claude が聞き直しています…（${mmss(s)}）` : s > 120 ? `Claude に渡してあります（${mmss(s)}）。Claude のアプリが閉じているか、別の作業中です。開いたら、まとめ始めます` : `Claude に渡しました…（${mmss(s)}）`; };
// 前のセッションの途中で画面が閉じていたら、終わりの印を付けて渡す
(async () => { const o = JSON.parse(localStorage.getItem('seOpen') || 'null'); if (o && o.sid) { localStorage.removeItem('seOpen'); await sePut(o.sid, 'z', new Blob([JSON.stringify({ dur: 0, at: localIso(), auto: true, broke: true })], { type: 'application/json' })); } setTimeout(() => { seFlush(); sePull(); lbLoad(); }, 600); })();

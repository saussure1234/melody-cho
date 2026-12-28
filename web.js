'use strict';
// ネットに置いた版の保存先：この機器の中（IndexedDB）。Mac の Chrome で開いた時は、Mac のメロディー帳（127.0.0.1:8765）にも同時に入れる。
// 録音はどこにも公開しない。サーバーは無い。
(() => {
  const DB = 'melody-cho', MAC = 'http://127.0.0.1:8765', voice = n => ((CH[n] || {}).voice || []);
  const onMac = /Mac/.test(navigator.platform || '') && !(navigator.maxTouchPoints > 1), st = { mac: null };
  window.SNDBASE = onMac ? MAC : 'https://127.0.0.1:1'; window.SNDOPT = { targetAddressSpace: 'loopback' };
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((ok, ng) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => { for (const n of ['phrases', 'trash', 'tomac']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; ng(r.error); }; }));
  // 書き込みは「終わった」と確かめてから成功を返す
  const tx = async (names, mode, fn) => { const db = await open(); return new Promise((ok, ng) => { const t = db.transaction(names, mode); let out; Promise.resolve(fn(n => t.objectStore(n))).then(v => { out = v; }, ng); t.oncomplete = () => ok(out); t.onerror = t.onabort = () => ng(t.error || new Error('保存できませんでした')); }); };
  const rq = r => new Promise((ok, ng) => { r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); });
  const all = n => tx([n], 'readonly', s => rq(s(n).getAll()));

  // ---- Mac のメロディー帳へも同じ物を送る（届くまで控えておく） ----
  async function toMac(path, body) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 5000), o = { signal: c.signal, targetAddressSpace: 'loopback' };
    if (body) Object.assign(o, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    try { const r = await fetch(MAC + path, o); return (await r.json()).ok === true; } catch (e) { return false; } finally { clearTimeout(t); }
  }
  let busy = false;
  async function flushMac() {
    if (!onMac || busy) return; busy = true;
    try {
      const w = await all('tomac');
      if (!w.length && st.mac !== null) return;
      st.mac = await toMac('/api/ping'); show();
      if (st.mac) for (const q of w) { const ph = await tx(['phrases'], 'readonly', s => rq(s('phrases').get(q.id))); if (!ph || await toMac('/api/save', ph)) await tx(['tomac'], 'readwrite', async s => { const now = await rq(s('tomac').get(q.id)); if (now && now.rev === q.rev) s('tomac').delete(q.id); }); else break; }
    } finally { busy = false; show(); }
  }
  // Mac に Claude が置いた「整えた物」を受け取る（この機器の中にも入れる）
  async function inbox() {
    if (!onMac || !st.mac) return [];
    const c = new AbortController(), t = setTimeout(() => c.abort(), 3500);
    try { const l = await (await fetch(MAC + '/api/inbox', { signal: c.signal, targetAddressSpace: 'loopback' })).json(); for (const ph of l) await tx(['phrases', 'trash'], 'readwrite', async s => { const cur = await rq(s('phrases').get(ph.id)), gone = await rq(s('trash').get(ph.id)); if (!gone && (!cur || (cur.crev || 0) < (ph.crev || 1))) s('phrases').put(ph); }); return l; } catch (e) { return []; } finally { clearTimeout(t); }
  }
  async function show() {
    const el = document.querySelector('#where'); if (!el) return;
    if (!onMac) { el.textContent = '録音はこの機器の中に残ります'; return; }
    const n = (await all('tomac')).length; el.textContent = st.mac && !n ? '録音はこの画面の中と、Mac のメロディー帳に残ります' : st.mac === false ? `録音はこの画面の中に残ります（Mac のメロディー帳にはまだ届いていません${n ? '：' + n + '件' : ''}）` : '録音はこの画面の中に残ります';
  }

  // ---- MIDI を書く（server.py と同じ形） ----
  const vlq = n => { const o = [n & 127]; n >>= 7; while (n) { o.push((n & 127) | 128); n >>= 7; } return o.reverse(); };
  const chunk = (id, b) => [...[...id].map(c => c.charCodeAt(0)), b.length >>> 24 & 255, b.length >>> 16 & 255, b.length >>> 8 & 255, b.length & 255, ...b];
  const trk = ev => { ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const b = []; let last = 0; for (const [t, , e] of ev) { b.push(...vlq(t - last), ...e); last = t; } b.push(...vlq(0), 255, 47, 0); return chunk('MTrk', b); };
  const nm = s => { const b = [...new TextEncoder().encode(s)]; return [255, 3, ...vlq(b.length), ...b]; };
  function mid(bpm, parts) {
    const us = Math.round(6e7 / bpm), tr = [trk([[0, 0, nm('テンポ')], [0, 1, [255, 81, 3, us >> 16 & 255, us >> 8 & 255, us & 255]], [0, 2, [255, 88, 4, 4, 2, 24, 8]]])];
    for (const [name, ch, ns] of parts) { const ev = [[0, 0, nm(name)], [0, 1, [176 | ch, 7, 100]]]; for (const [s, d, p, v] of ns) { const a = Math.max(0, Math.round(s * 480)), b = Math.max(a + 1, Math.round((s + d) * 480)); ev.push([a, 3, [144 | ch, p & 127, Math.max(1, Math.min(127, v | 0))]], [b, 2, [128 | ch, p & 127, 0]]); } tr.push(trk(ev)); }
    return new Uint8Array([...chunk('MThd', [0, 1, 0, tr.length, 1, 224]), ...tr.flat()]);
  }
  const chords = (prog, off = 0) => { const o = []; let b = off; for (const c of prog || []) { for (const p of voice(c.chord)) o.push([b, c.bars * 4, p, 70]); b += c.bars * 4; } return o; };
  const phraseMid = ph => mid(ph.bpm || 125, [['メロディー', 0, ph.notes.map(n => [n.s, n.d, n.p, n.v])], ...(ph.bas ? [['ベース', 2, ph.bas.map(n => [n.s, n.d, n.p, n.v || 90])]] : []), ...(ph.chn ? [['コード（伴奏）', 1, ph.chn.map(n => [n.s, n.d, n.p, n.v || 80])]] : ph.prog ? [['コード（伴奏）', 1, chords(ph.prog)]] : [])]);
  function songMid(items, by, bpm) {
    const mel = [], ch = []; let pos = 0;
    for (const it of items) {
      const ph = by.get(it.id); if (!ph) continue;
      if (ph.prog && it.seg != null) { const a = ph.prog.slice(0, it.seg).reduce((x, c) => x + c.bars * 4, 0), b = a + ph.prog[it.seg].bars * 4; for (const n of ph.notes) if (n.s >= a - .01 && n.s < b) mel.push([pos + n.s - a, Math.min(n.d, b - n.s), n.p, n.v]); ch.push(...chords([ph.prog[it.seg]], pos)); pos += b - a; }
      else { for (const n of ph.notes) mel.push([pos + n.s, n.d, n.p, n.v]); ch.push(...(ph.chn ? ph.chn.map(n => [pos + n.s, n.d, n.p, n.v || 80]) : chords(ph.prog, pos))); pos += (ph.bars || 8) * 4; }
    }
    return mid(bpm, [['メロディー', 0, mel], ['コード（伴奏）', 1, ch]]);
  }
  async function give(data, name, type) {          // スマホは共有の画面、パソコンはダウンロード
    const f = new File([data], name, { type });
    if (navigator.maxTouchPoints > 1 && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  const put = ph => tx(['phrases', 'tomac'], 'readwrite', async s => {
    const cur = await rq(s('phrases').get(ph.id));
    if (cur && (cur.rev || 0) > (ph.rev || 0)) return;          // 古い版が後から来ても、新しい版を消さない
    const o = { star: false, memo: '', ...ph }; if (cur) for (const k of ['star', 'memo']) if (!(k in ph)) o[k] = cur[k];
    s('phrases').put(o); if (onMac) s('tomac').put({ id: ph.id, rev: ph.rev || 0 });
  });
  window.WEBAPI = async (path, body) => {
    if (path === '/api/list') return (await all('phrases')).sort((a, b) => (b.created || '').localeCompare(a.created || ''));
    if (path === '/api/save') { await put(body); setTimeout(flushMac, 0); return { ok: true, id: body.id }; }
    if (path === '/api/update') { const ph = await tx(['phrases'], 'readonly', s => rq(s('phrases').get(body.id))); if (!ph) return { ok: false }; for (const k of ['star', 'memo']) if (k in body) ph[k] = body[k]; ph.rev = (ph.rev || 0) + 1; await put(ph); setTimeout(flushMac, 0); return { ok: true }; }
    if (path === '/api/trash') { await tx(['phrases', 'trash', 'tomac'], 'readwrite', async s => { const ph = await rq(s('phrases').get(body.id)); if (ph) s('trash').put(ph); s('phrases').delete(body.id); s('tomac').delete(body.id); }); return { ok: true }; }
    if (path === '/api/reveal') { const ph = await tx(['phrases'], 'readonly', s => rq(s('phrases').get(body.id))); if (ph) await give(phraseMid(ph), ph.id + '.mid', 'audio/midi'); return { ok: true }; }
    if (path === '/api/export') { const by = new Map((await all('phrases')).map(p => [p.id, p])); await give(songMid(body.items || [], by, +body.bpm || 125), ((body.name || '曲の下書き').replace(/[\/\\:]/g, '')) + '.mid', 'audio/midi'); return { ok: true }; }
    if (path === '/api/inbox') return inbox();
    if (path.startsWith('/api/ask')) {
      if (!onMac) return { ok: false, error: 'Claude とのやり取りは、Mac の Chrome で開いた時に使えます。スマホでは、Claude のアプリのチャットに書いてください' };
      const c = new AbortController(), t = setTimeout(() => c.abort(), 5000), o = { signal: c.signal, targetAddressSpace: 'loopback' }; if (body) Object.assign(o, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      try { return await (await fetch(MAC + path, o)).json(); } catch (e) { return body ? { ok: false } : null; } finally { clearTimeout(t); }
    }
    if (path === '/api/hum/scan') return { ok: true, added: 0, waiting: 0 };
    return { ok: true };
  };
  window.addEventListener('DOMContentLoaded', () => {
    const hs = document.querySelector('#humScan'); if (hs) { const h = hs.nextElementSibling; hs.remove(); if (h) h.remove(); }
    const bar = document.querySelector('#lib .bar'), mk = (t, f) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; bar.appendChild(b); return b; };
    mk('全部を1つに書き出す', async () => give(JSON.stringify({ melody: 1, phrases: await all('phrases') }), 'メロディー帳_' + new Date().toISOString().slice(0, 10) + '.json', 'application/json'));
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.hidden = true; bar.appendChild(inp);
    mk('読み込む', () => inp.click());
    inp.onchange = async () => { try { const d = JSON.parse(await inp.files[0].text()); let n = 0; for (const ph of d.phrases || []) if (ph && /^[\w-]+$/.test(ph.id || '') && Array.isArray(ph.notes)) { await put(ph); n++; } libDirty = true; await loadLib(); toast(n + ' 本を読み込みました'); setTimeout(flushMac, 0); } catch (e) { toast('読み込めませんでした'); } inp.value = ''; };
    show(); if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    if (onMac) { setTimeout(flushMac, 1500); setInterval(async () => { if ((await all('tomac')).length) flushMac(); }, 15000); }
  });
  window.__web = { phraseMid, all, flushMac, st };
})();

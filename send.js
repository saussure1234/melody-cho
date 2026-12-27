'use strict';
// スマホへ送る：メロディー（コード・ベースごと）を小さく固めて、リンクの # の後ろに入れる。# の後ろはどこのサーバーにも送られない
const b64u = { enc: a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) };
const pipe = async (u8, S) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(S)).arrayBuffer());
const PUB = 'https://saussure1234.github.io/melody-cho/';
async function sendLink(ph) {
  const q = ns => { let t = 0; return (ns || []).slice().sort((a, b) => a.s - b.s || a.p - b.p).map(n => { const s = Math.round(n.s * 100), r = [n.p, s - t, Math.round(n.d * 100), n.v || 90]; t = s; return r; }); };
  const o = [2, ph.id, (ph.final && ph.final.name) || ph.title || '', ph.bpm, ph.bars, ph.key || '', (ph.prog || []).map(c => [c.chord, c.bars]), q(ph.notes), q(ph.chn), q(ph.bas), ph.beat || 'house', ph.final ? 1 : 0];
  return PUB + '#m=' + b64u.enc(await pipe(new TextEncoder().encode(JSON.stringify(o)), new CompressionStream('deflate-raw')));
}
async function readLink(h) {
  const o = JSON.parse(new TextDecoder().decode(await pipe(b64u.dec(h), new DecompressionStream('deflate-raw')))); if (o[0] !== 2 || !/^[\w-]+$/.test(o[1])) throw 0; const N = (a, d) => Math.max(0, +a || d), q = a => { let t = 0; return a.map(([p, s, d, v]) => { t += +s; return { p: Math.max(0, Math.min(127, p | 0)), s: Math.max(0, t / 100), d: Math.max(0.03, d / 100), v: Math.max(1, Math.min(127, v | 0)) }; }); };
  const ph = { id: o[1], created: localIso(), source: '鍵盤', title: String(o[2]).slice(0, 80), bpm: Math.max(40, Math.min(220, N(o[3], 124))), bars: Math.max(1, Math.min(64, N(o[4], 8))), key: o[5] || null, prog: o[6].length ? o[6].map(([chord, bars]) => ({ chord: String(chord).slice(0, 8), bars: Math.max(1, bars | 0) })) : null, notes: q(o[7]), beat: BEATS[o[10]] ? o[10] : 'house', star: true, memo: 'Mac から送った物', rev: 1 };
  ph.progName = ph.prog ? ph.prog.map(c => c.chord).join('→') : 'コードなし'; if (o[8].length) ph.chn = q(o[8]); if (o[9].length) ph.bas = q(o[9]); return ph;
}
// QR コード（文字→白黒のマス）。誤り訂正 L
function qrMake(text) {
  const D = [...new TextEncoder().encode(text)], E = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], B = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];
  const raw = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; }, cap = v => Math.floor(raw(v) / 8) - E[v] * B[v];
  let v = 1; while (v <= 40 && 4 + (v < 10 ? 8 : 16) + D.length * 8 > cap(v) * 8) v++; if (v > 40) return null; const n = v * 4 + 17, bits = [], put = (x, l) => { for (let i = l - 1; i >= 0; i--) bits.push(x >>> i & 1); };
  put(4, 4); put(D.length, v < 10 ? 8 : 16); D.forEach(b => put(b, 8)); const C = cap(v) * 8; put(0, Math.min(4, C - bits.length)); while (bits.length % 8) bits.push(0); for (let p = 0xEC; bits.length < C; p ^= 0xEC ^ 0x11) put(p, 8); const cw = []; for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = z << 1 ^ (z >>> 7) * 0x11D; z ^= (y >>> i & 1) * x; } return z; }, deg = E[v], g = Array(deg).fill(0); g[deg - 1] = 1; for (let i = 0, r = 1; i < deg; i++) { for (let j = 0; j < deg; j++) { g[j] = mul(g[j], r); if (j + 1 < deg) g[j] ^= g[j + 1]; } r = mul(r, 2); }
  const nb = B[v], tot = Math.floor(raw(v) / 8), sh = nb - tot % nb, sl = Math.floor(tot / nb), bl = []; for (let i = 0, k = 0; i < nb; i++) { const d = cw.slice(k, k += sl - deg + (i < sh ? 0 : 1)), r = Array(deg).fill(0); for (const b of d) { const f = b ^ r.shift(); r.push(0); g.forEach((c, j) => { r[j] ^= mul(c, f); }); } if (i < sh) d.push(null); bl.push(d.concat(r)); }
  const out = []; for (let i = 0; i < bl[0].length; i++) for (const b of bl) if (b[i] !== null) out.push(b[i]);
  const M = [...Array(n)].map(() => Array(n).fill(0)), F_ = [...Array(n)].map(() => Array(n).fill(false)), set = (x, y, b) => { M[y][x] = b ? 1 : 0; F_[y][x] = true; };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); } for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4); }
  const al = []; if (v > 1) { const k = Math.floor(v / 7) + 2, st = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (k * 2 - 2)) * 2; for (let p = n - 7; al.length < k - 1; p -= st) al.unshift(p); al.unshift(6); } al.forEach((x, i) => al.forEach((y, j) => { if (!((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0))) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  const fmt = m => { const d = 1 << 3 | m; let r = d; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >>> 9) * 0x537; const b = (d << 10 | r) ^ 0x5412, G = i => b >>> i & 1; for (let i = 0; i <= 5; i++) set(8, i, G(i)); set(8, 7, G(6)); set(8, 8, G(7)); set(7, 8, G(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, G(i)); for (let i = 0; i < 8; i++) set(n - 1 - i, 8, G(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, G(i)); set(8, n - 8, 1); }; fmt(0);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >>> 11) * 0x1F25; const b = v << 12 | r; for (let i = 0; i < 18; i++) { const x = n - 11 + i % 3, y = Math.floor(i / 3); set(x, y, b >>> i & 1); set(y, x, b >>> i & 1); } }
  let i = 0; for (let r = n - 1; r >= 1; r -= 2) { if (r === 6) r = 5; for (let q = 0; q < n; q++) for (let j = 0; j < 2; j++) { const x = r - j, y = (r + 1 & 2) === 0 ? n - 1 - q : q; if (!F_[y][x] && i < out.length * 8) { M[y][x] = out[i >>> 3] >>> 7 - (i & 7) & 1; i++; } } }
  const mk = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2], ap = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F_[y][x] && mk[m](x, y) === 0) M[y][x] ^= 1; };
  const pen = () => { let s = 0, dk = 0; for (const T_ of [0, 1]) for (let y = 0; y < n; y++) { let c = -1, l = 0; for (let x = 0; x < n; x++) { const b = T_ ? M[x][y] : M[y][x]; if (!T_) dk += b; if (b === c) { l++; if (l === 5) s += 3; else if (l > 5) s++; } else { c = b; l = 1; } } } for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) if (M[y][x] === M[y][x + 1] && M[y][x] === M[y + 1][x] && M[y][x] === M[y + 1][x + 1]) s += 3; return s + Math.floor(Math.abs(dk * 20 / (n * n) - 10)) * 10; };
  let bm = 0, bp = 1e9; for (let m = 0; m < 8; m++) { fmt(m); ap(m); const p = pen(); if (p < bp) { bp = p; bm = m; } ap(m); } fmt(bm); ap(bm); return M;
}
async function sendOpen(ph) {
  const url = await sendLink(ph), M = qrMake(url), bx = $('#send'); bx.hidden = false; $('#sendT').textContent = (ph.final && ph.final.name) || ph.title || 'メロディー'; bx._url = url;
  const cv = $('#sendQ'); if (M && M.length <= 137) { const n = M.length + 8, k = Math.max(3, Math.floor(560 / n)); cv.hidden = false; cv.width = cv.height = n * k; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n * k, n * k); g.fillStyle = '#000'; M.forEach((r, y) => r.forEach((b, x) => { if (b) g.fillRect((x + 4) * k, (y + 4) * k, k, k); })); $('#sendM').textContent = 'iPhone のカメラで読むと、メロディー・コード・ベースごと開いて、すぐ聴けます。'; }
  else { cv.hidden = true; $('#sendM').textContent = '長いので QR には入りません。「リンクをコピー」して、iPhone のメモやメッセージに貼って開いてください。'; }
}
$('#sendX').onclick = () => { $('#send').hidden = true; }; $('#send').onclick = e => { if (e.target === $('#send')) $('#send').hidden = true; };
$('#sendC').onclick = async () => { try { await navigator.clipboard.writeText($('#send')._url); toast('リンクをコピーしました（iPhone でもそのまま貼り付けられます）'); } catch (e) { toast('コピーできませんでした'); } };
// リンクで開かれた時：中身を取り出して、この機器に入れて、すぐ聴ける所に出す
async function openLink() {
  const m = /^#m=([\w-]+)$/.exec(location.hash); if (!m) return; history.replaceState(null, '', location.pathname + location.search);
  try { const ph = await readLink(m[1]); await loadLib(); const have = LIB.find(p => p.id === ph.id); if (!have) await push(ph); else if (window.WEBAPI && !have.final) { ph.rev = (have.rev || 0) + 1; await push(ph); } libDirty = true; await loadLib(); const x = LIB.find(p => p.id === ph.id) || ph, box = $('#got'); $('#gotB').innerHTML = ''; $('#gotB').appendChild(card(x)); box.hidden = false; toast('メロディーが届きました'); } catch (e) { toast('このリンクは読めませんでした'); }
}
$('#gotX').onclick = () => { stopAll(); $('#got').hidden = true; };
window.addEventListener('hashchange', openLink); setTimeout(openLink, 300);

// 受け入れ条件の実測。画面のコードは使わず、farms.json から計算し直して DOM と突き合わせる。
// Chrome の DevTools Protocol を直接使うので追加パッケージは不要（Node 22 以上）。
// node scripts/verify.mjs <html のパスまたは URL> <farms.json> [スクリーンショットの保存先]
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [target, dataPath, shots] = process.argv.slice(2);
const base = /^https?:/.test(target) ? target : pathToFileURL(resolve(target)).href;
const D = JSON.parse(readFileSync(dataPath, 'utf8'));
const cache = join(homedir(), 'Library/Caches/ms-playwright');
const findBin = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) {
  const p = join(d, e.name);
  if (e.isDirectory()) { const r = findBin(p); if (r) return r; } else if (/^(chrome-)?headless[-_]shell$/.test(e.name)) return p; } };
const bin = process.env.CHROME || findBin(join(cache, readdirSync(cache).find((n) => n.startsWith('chromium_headless_shell'))));
const proc = spawn(bin, ['--remote-debugging-port=0', '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'bm-')), 'about:blank']);
const wsUrl = await new Promise((ok) => { let s = ''; proc.stderr.on('data', (b) => { s += b; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); });
const port = new URL(wsUrl).port;
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0; const wait = new Map(), jsErrors = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data);
  if (m.id) { wait.get(m.id)(m.result ?? m.error); wait.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') jsErrors.push(m.params.exceptionDetails.text); };
const cdp = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => (await cdp('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result.value;
const size = (w, h = 900) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
const go = async (hash) => {
  await cdp('Page.navigate', { url: 'about:blank' });
  await cdp('Page.navigate', { url: base + '#' + hash });
  for (let i = 0; i < 100; i++) { if (await ev(`location.href!=='about:blank' && !!document.querySelector('#view')?.children.length`)) return; await new Promise((r) => setTimeout(r, 50)); }
  throw new Error('描画されない: ' + hash);
};
const shot = async (name) => { if (!shots) return;
  const h = await ev('document.documentElement.scrollHeight');
  const r = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: await ev('innerWidth'), height: h, scale: 1 } });
  writeFileSync(join(shots, name + '.png'), Buffer.from(r.data, 'base64')); };
await cdp('Page.enable'); await cdp('Runtime.enable');

const result = {}; const add = (k, ok, msg) => { const r = (result[k] ??= { n: 0, ng: [] }); r.n++; if (!ok) r.ng.push(msg); };
const num = (s) => Number(s.replace(/[^\d.\-]/g, ''));
const expected = (v, i) => Number((i.pct ? v * 100 : v).toFixed(i.dec));
const text = [];
const overflow = `document.documentElement.scrollWidth - document.documentElement.clientWidth`;

for (const f of D.farms) {
  await size(1200); await go(f.code);
  const cards = await ev(`[...document.querySelectorAll('.ind')].map(c=>({k:c.dataset.ind,val:c.querySelector('.val').childNodes[0].textContent,text:c.innerText,
    me:c.querySelector('.pt.me')?.style.left, pts:[...c.querySelectorAll('.pt:not(.me)')].map(p=>p.style.left), tips:[...c.querySelectorAll('.pt:not(.me)')].map(p=>p.title), ends:[...c.querySelectorAll('.ends span')].map(s=>s.textContent)}))`);
  add('0 指標が9枚', cards.length === 9, f.code);
  for (const i of D.indicators) {
    const c = cards.find((x) => x.k === i.k), v = f[i.k], where = `${f.code} ${i.k}`;
    if (v === null) add('2 欠測', c.val === 'この期は出せません' && !c.me, where);
    else add('1 生産者向けの値', num(c.val) === expected(v, i), `${where} ${c.val}`);
    if (f['note' + i.no]) add('6b 注記の本文', c.text.includes(f['note' + i.no]), where);
    const peers = D.farms.filter((o) => o.group === f.group && o[i.k] !== null);
    if (v === null) continue;
    if (peers.length < 2) { add('4 ものさしを描かない', !c.me && c.text.includes('並べられません'), where); continue; }
    const vs = peers.map((o) => o[i.k]), lo = Math.min(...vs), hi = Math.max(...vs), w = hi - lo || Math.abs(hi) * 0.1 || 1;
    const a = lo - w * 0.18, b = hi + w * 0.18, pos = (x) => (x - a) / (b - a) * 100;
    add('4 ものさしの位置', Math.abs(parseFloat(c.me) - pos(v)) < 0.011, `${where} ${c.me}`);
    const got = c.pts.map(parseFloat).sort((x, y) => x - y), want = peers.filter((o) => o !== f).map((o) => pos(o[i.k])).sort((x, y) => x - y);
    add('4 ものさしの位置', got.length === want.length && got.every((g, n) => Math.abs(g - want[n]) < 0.011), where + ' ほかの農場');
    add('4 ものさしの両端', num(c.ends[0]) === expected(lo, i) && num(c.ends.at(-1)) === expected(hi, i), where);
    add('5 ツールチップ', c.tips.every((t) => t === 'ほかの農場'), where);
  }
  if (f.i5 !== null) add('3 指標5＝3÷4', Math.abs(num(cards[4].val) - num(cards[2].val) / num(cards[3].val)) <= 0.00051, f.code);
  const dom = await ev('document.documentElement.outerHTML');
  for (const o of D.farms) if (o !== f) add('5 ほかの農場名・コードがDOMにない', !dom.includes(o.name) && !dom.includes(o.code), `${f.code} に ${o.code}`);
  const t = await ev('document.body.innerText'); text.push(t);
  for (const k of ['period', 'src', 'note_period', 'note_head']) if (f[k]) add('J-5 期間・出所・注記', t.includes(f[k]), `${f.code} ${k}`);
  await shot('farm_' + f.code);
  await size(400); await go(f.code); add('7 幅400px', (await ev(overflow)) <= 0, f.code); await shot('farm400_' + f.code);
}
await size(1200); await go('office');
const rows = await ev(`[...document.querySelectorAll('tr[data-code]')].map(r=>({code:r.dataset.code,text:r.innerText,cells:Object.fromEntries([...r.querySelectorAll('td[data-ind]')].map(c=>[c.dataset.ind,{v:c.childNodes[0].textContent,tip:c.querySelector('.flag')?.title ?? null}]))}))`);
add('0 事務局向けの行数', rows.length === D.farms.length, String(rows.length));
for (const f of D.farms) for (const i of D.indicators) {
  const c = rows.find((r) => r.code === f.code).cells[i.k], where = `${f.code} ${i.k}`;
  if (f[i.k] === null) add('2 欠測', c.v === '—', where); else add('1 事務局向けの値', num(c.v) === expected(f[i.k], i), where);
  add('6 ▲', c.tip === (f['note' + i.no] ?? null), where);
}
add('0 データの警告なし', !(await ev(`!!document.querySelector('.error')`)), 'farms.json の警告が出ている');
text.push(await ev('document.body.innerText')); await shot('office');
await ev(`(()=>{const w=document.querySelector('.tablewrap');w.scrollLeft=400;w.scrollTop=120})()`);
const stick = await ev(`(()=>{const w=document.querySelector('.tablewrap').getBoundingClientRect(),n=document.querySelector('tbody .namecol').getBoundingClientRect(),h=document.querySelector('thead th:nth-child(5)').getBoundingClientRect();return [n.left-w.left,h.top-w.top]})()`);
add('J-3 名前の列と見出し行が残る', stick.every((x) => Math.abs(x) <= 2), stick.join());
await size(400); await go('office'); add('7 幅400px', (await ev(overflow)) <= 0, 'office'); await shot('office400');
await go(''); add('7 幅400px', (await ev(overflow)) <= 0, '選択画面'); await shot('choose400'); text.push(await ev('document.body.innerText'));

const all = text.join('\n');
const ascii = [...new Set(all.match(/[A-Za-z]{2,}/g) ?? [])].filter((w) => !['kg', 'AI', 'FAX', 'OCR'].includes(w));
add('8 文字化け', !/[가-힯ᄀ-ᇿ㄰-㆏�]/.test(all), 'ハングル・置換文字');
add('8 意図しない英単語', ascii.length === 0, ascii.join(' '));
add('0 スクリプトのエラーなし', jsErrors.length === 0, jsErrors.join());

let bad = 0;
for (const [k, r] of Object.entries(result).sort()) { bad += r.ng.length; console.log(`${r.ng.length ? 'NG' : 'OK'}  ${k}  ${r.n - r.ng.length}/${r.n}${r.ng.length ? '  ' + r.ng.slice(0, 5).join(' | ') : ''}`); }
ws.close(); proc.kill(); process.exit(bad ? 1 : 0);

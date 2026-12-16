// 手元で開く1ファイル版を作る。実データはリポジトリに入れず、この引数で渡す。
// node scripts/build_single.mjs <farms.json> <出力.html>
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error('使い方: node scripts/build_single.mjs <farms.json> <出力.html>');
if (resolve(out).startsWith(root + sep)) throw new Error('公開リポジトリの中には書き出せません');

const read = (p) => readFileSync(resolve(root, p), 'utf8');
const data = JSON.stringify(JSON.parse(readFileSync(src, 'utf8'))).replace(/</g, '\\u003c');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="assets/style.css">', () => `<style>\n${read('assets/style.css')}</style>`)
  .replace('<script src="assets/app.js"></script>', () =>
    `<script>window.BENCH_DATA=${data};document.currentScript.remove();</script>\n<script>\n${read('assets/app.js')}</script>`);
writeFileSync(out, html, { mode: 0o600 });
console.log(out);

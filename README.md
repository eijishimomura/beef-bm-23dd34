# 肉牛ベンチマーク 成績表（試作）

9指標の成績表を出す静的サイト。**このリポジトリは公開されているため、入れてよいのは架空データだけ。**
実在の農場名・実データはコミットしない。

## 構成

- `index.html` / `assets/` … 画面。`data/farms.json` の中身だけから描く
- `data/farms.json` … 指標の定義と農場ごとの値（いまは架空の8農場）
- `scripts/build_single.mjs` … 実データを組み込んだ、手元で開く1ファイル版を作る
- `scripts/verify.mjs` … 受け入れ条件の実測

```
python3 -m http.server 8642 --bind 127.0.0.1
node scripts/build_single.mjs <実データのfarms.json> <リポジトリの外の出力先.html>
node scripts/verify.mjs <html のパスまたは URL> <farms.json>
```

## farms.json の決まり

- 出せない指標は `null`。`0` は「0だった」という意味になる
- `note<指標番号>` は指標の注記、`note_head` は農場全体、`note_period` は期間の注記
- `meta.policy` を入れると、ヘッダーの説明文がその文になる。無ければ `index.html` に書いた既定文が出る
- `src` と `period` は必須。書き間違いは事務局向け画面の上に出る

## 画面の決まり

- A〜C などの判定は付けない（各区分に並ぶ農場が10を超えてから検討）
- 欠測を推定値・前年値・平均で埋めない
- 生産者向け画面の DOM には、選んだ農場以外の名前とコードを入れない。農場を選ぶ一覧は、選んだ時点で消える
- これは表示上の匿名化で、読み込んだ JSON には全農場が入っている。生産者へ配るときは、ほかの農場の名前を落とした別ファイルが要る

以前の枝肉販売額ツリーなどは、タグ `g-series-final` に残している。

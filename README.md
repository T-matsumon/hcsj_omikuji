# 2027 放置少女おみくじ

モバイルファースト・X（旧Twitter）シェア最適化の、ビルド不要な静的おみくじWebアプリ（HTML / CSS / ES Modules）です。

## 公開・ローカルプレビュー・テスト

ビルド工程なしで、リポジトリ全体をそのまま GitHub Pages 等の静的ホスティングへ公開できます。

```bash
npm test                                    # 抽選ロジック・X文字数制御の単体テスト（Node.js 組み込み）
python3 -m http.server 4173 --bind 127.0.0.1 # ローカルプレビュー（http://127.0.0.1:4173/）
```

> **画像保存エンジンについて**  
> 外部ライブラリに依存しない純粋な Canvas 2D 高精細レンダラーで結果カードを PNG 化します。副将アイコンは `wsrv.nl` / `images.weserv.nl` プロキシ経由の CORS 安全な `fetch` で読み込み、取得できない場合のみ頭文字モノグラム枠へフォールバックします。

## データ・設定の編集箇所

### 1. 副将データ差し替え: `data/characters.json`
アバターを除外し、初登場レアリティのみで管理するJSON配列です。

```json
[
  {
    "id": "char_001",
    "name": "キャラ名",
    "rarity": "MR",
    "url": "https://game8.jp/houchishoujo/XXXXXX",
    "image": "https://img.game8.jp/XXXXXX/YYYY.webp/show",
    "votes": null
  }
]
```

- `votes`: 人気投票の得票数（数値または `null`）。正の数を入れると自動で `Math.log10(votes + 10)` の対数重み付け非復元抽出が有効になります。
- `image`: Game8 のキャラアイコンURL（PNG保存時は `config/settings.js` の `corsImageProxy` 経由でCORS安全に読み込み、取得失敗時は頭文字モノグラム枠へフォールバック）。
- Game8 統合一覧（`https://game8.jp/houchishoujo/208518`）から実データを取得・検証するスクリプトを用意しています:
  ```bash
  npm run fetch:characters                                  # オンライン取得・data/characters.json再生成・検証
  node scripts/fetch-characters.mjs --html saved_208518.html # 保存済みHTML / .webarchive から再生成・検証
  npm run verify:characters                                 # 現在のdata/characters.jsonを検証
  ```
- 現在は `.webarchive` から抽出した実データ **433件**（EX:21 / MR:116 / UR閃:107 / UR:83 / SSR:92 / SR:12 / R:2［黄月英・張星彩］、アバター・非副将・コラボ44件［`src/tools/collabCharacters.js`］除外、全件画像URLあり）を収録しています。
- Xポストには共有用クエリ `?r=v1....` を付与するため、リンクを開いた人も同じ結果カードを閲覧でき、「自分もおみくじを引く」ボタンから引けます。

### 2. 配分・URL・運勢項目・重み設定: `config/settings.js`
- `appUrl`: 公開先URL（初期値 `''` のときは実行時のクリーンURL `origin + pathname` を自動使用）
- `hashtag`: ポスト末尾のハッシュタグ（初期値 `'#放置占い2027'`）
- `quoteTweetUrl`: Xポスト末尾に付与して引用ポスト化する元ポストURL（空文字 `''` で無効化）
- `raritySlots`: レアリティごとの表示順・排出人数（初期値: EX 1 / MR 4 / UR閃 2 / UR 2 / SSR 1 / SR・R共有 1、計11人）
- `exportImage.corsImageProxy`: PNG保存時に外部画像をCORS安全に取得するプロキシURLテンプレート（初期値: `wsrv.nl`）
- `fortunes`: 総合運の種類・重み・一言メッセージ（初期値で **1%激レア「張角大吉」**［`［お正月］張角` イラスト付き・オール◎・`大吉`朱印］を収録。外したい場合は `weight: 0` に変更）
- `subFortunes`: 放置少女運勢の項目名・数（カード表示は `label`、Xポスト文は `shortLabel` に自動反映）
- `voteWeight`: 対数重み付けの係数・オフセット（`logOffset: 10`, `coefficient: 1`）

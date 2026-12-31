# BskyStar

日本語圏の Bluesky 人気ポストを **いいね数順** で毎日自動集計・表示する静的サイトです。
認証不要の Bluesky 公開 API（`public.api.bsky.app`）と GitHub Actions / GitHub Pages のみで完結します。

## 主な仕組み

- **データ収集 (`scripts/collect.ts`)**:
  - `scripts/config/feeds.json` に定義された複数の日本語人気フィードから `app.bsky.feed.getFeed` で候補投稿を収集
  - 日本語判定・重複排除・オプトアウト除外に加え、Bluesky 公式ラベラー（`atproto-accept-labelers`）とローカル ONNX 画像判定（`onnx-community/nsfw-classifier-ONNX` + `deepghs/anime_rating`）により、センシティブ・きわどい画像を自動でぼかし表示に対応
  - いいね数順（同数時はリポスト数→新着順）で日次・週次・月次の上位30件を生成し、`public/data/` と `public/data/archive/` に保存
  - 週次・月次は過去アーカイブの候補を `app.bsky.feed.getPosts` で最新メトリクスに更新して集計
- **完全ルールベース分類 (`scripts/lib/classify.ts`, `scripts/config/categories.json`)**:
  - ハッシュタグ・外部リンクドメイン・取得元フィード種別・キーワード辞書・画像メディア有無による加点方式で `技術` / `写真` / `エンタメ` / `くらし` / `日常` の5カテゴリに自動分類
- **自動更新＆公開 (`.github/workflows/deploy.yml`)**:
  - 毎日 `06:00 JST`（`21:00 UTC`）に自動収集 → `public/data/` をコミット → Vite ビルド → GitHub Pages へデプロイ

## ローカル実行

前提: [Bun](https://bun.sh/) をインストールしておいてください。

```bash
# 依存インストール
bun install

# Bluesky 公開APIから最新ランキングを収集・生成
bun run collect

# 開発サーバー起動
bun run dev

# 型チェック・本番ビルド
bun run lint
bun run build
```

## GitHub Pages 初回公開手順

1. このリポジトリを GitHub の `main` ブランチへ push します。
2. GitHub リポジトリ画面で **Settings → Pages → Build and deployment → Source** を **`GitHub Actions`** に設定します。
3. **Actions** タブから `Collect Ranking & Deploy to GitHub Pages` を手動実行（Run workflow）するか、次回の定期実行（毎日 06:00 JST）を待つと `https://<username>.github.io/BlueskyStar/` に公開されます。

## カスタマイズ

- **対象フィード・取得件数**: `scripts/config/feeds.json`
- **カテゴリ分類ルール・辞書**: `scripts/config/categories.json`
- **集計除外アカウント（オプトアウト）**: `scripts/config/opt-out.json`

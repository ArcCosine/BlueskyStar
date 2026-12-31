# BskyStar プロジェクト運用ルール

## 1. 修正開始前の事前 `git pull`（必須）
- このリポジトリは GitHub Actions（`.github/workflows/deploy.yml`）によって `public/data/` 配下が毎日自動更新・コミットされます。
- コードや設定の修正作業を開始する前に、**必ず最初に `origin/main` から最新を取得（`git pull --ff-only origin main`）**してから作業に着手してください。
  - ローカルに未コミットの変更がある場合は `git status` を確認し、安全に取り込んでから編集を開始してください。

## 2. プロジェクトの基本方針
- **パッケージ管理・実行**: `npm` ではなく **Bun**（`bun install` / `bun run ...`）を使用する。
- **ランキング基準**: **いいね数順**のみ。重み付きスコア関連のフィールドや計算ロジックは追加しない。
- **カテゴリ分類**: `scripts/config/categories.json` と `scripts/lib/classify.ts` による**完全ルールベース**のみ（外部 AI API や `GEMINI_API_KEY` は使用しない）。
- **公開先**: GitHub Pages（`VITE_BASE_PATH` / `import.meta.env.BASE_URL` 前提の相対パス運用を維持する）。

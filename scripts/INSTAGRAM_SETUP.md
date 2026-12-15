# Instagram 自動反映セットアップ手順（Photo 欄）

`photo.html` の「Photo Works」に Instagram（`@carameltp_cam`）の最新投稿を自動反映させるための初期設定手順です。
**Behold.so（無料・クレカ不要）＋ GitHub Actions** を使うことで、**Facebook アカウント不要・電話番号登録不要・閲覧数制限なし・トークン更新不要**で自動運用できます。

---

## 仕組みの概要

- `.github/workflows/update-instagram.yml` が **6時間おき**（および手動実行時）に `scripts/update-instagram.mjs` を実行します。
- Behold.so の JSON フィードから最新投稿（無料プランは最大 6 投稿、複数枚投稿・動画サムネ対応）を取得し、画像ファイルごとリポジトリ内（`assets/data/instagram-photos.js` と `assets/images/instagram/`、`docs/` 側）へ保存します。
- サイト閲覧者は GitHub Pages 上の画像を直接読み込むため、Behold 無料プランの「月 1,200 ビュー上限」をほぼ消費せず（GitHub Actions の月約 120 回分のみ）安定稼働します。

---

## 手順 1：Instagram をプロアカウント（クリエイター）にする

Instagram の仕様上、外部連携にはプロアカウント（無料）が必要です。すでに切り替え済みの場合は手順 2 へ進んでください。

1. Instagram アプリで `@carameltp_cam` にログイン
2. プロフィール右上メニュー `≡` → **「アカウントの種類とツール」** → **「プロアカウントに切り替える」**
3. カテゴリ（フォトグラファー等）を選び、種類は **「クリエイター」** を選択

> ※ Facebook ページとの連携画面が出たらスキップして問題ありません。

---

## 手順 2：Behold.so で JSON Feed URL を発行する（約 3 分）

1. [Behold.so](https://behold.so/) を開き、無料アカウントを作成（クレジットカード不要）
2. ダッシュボードの **「Sources」** → **「+ Add source」** をクリック
3. **「Basic Source」** を選び、`@carameltp_cam` で Instagram にログインして接続を許可
   - ※ Facebook ログインは不要です
4. ダッシュボードの **「Feeds」** → **「+ Add Feed」** をクリック
5. 出力形式で **「JSON」** を選択し、手順 2-3 で追加したソースを選んで **「Create feed」**
6. 作成されたフィードを開き、**JSON Feed URL**（`https://feeds.behold.so/xxxxxxxx` の形式）をコピーします

---

## 手順 3：GitHub Secrets に登録する

1. GitHub でこのリポジトリ（`caRamelTp_HP`）を開く
2. **Settings** → **Secrets and variables** → **Actions** → **New repository secret**
3. 以下を入力して **Add secret** をクリック：
   - **Name**: `BEHOLD_FEED_URL`
   - **Secret**: 手順 2 でコピーした `https://feeds.behold.so/...` の URL

---

## 手順 4：初回同期を実行して確認する

1. まずローカルの変更を GitHub へプッシュしておきます
2. GitHub リポジトリの **Actions** タブを開く
3. 左の一覧から **「Update Instagram Photos」** を選択
4. 右側の **「Run workflow」** → **「Run workflow」** をクリック
5. 数十秒で完了し、`chore: update instagram photos` のコミットが作成され、数分後に公開ページの `photo.html` に横スクロールの写真一覧が表示されます

---

## ローカル実行・カスタマイズ

- **ローカルから手動テストする場合**:
  ```powershell
  $env:BEHOLD_FEED_URL="https://feeds.behold.so/xxxxxxxx"
  node scripts/update-instagram.mjs
  ```
- **保存済み画像を強制的に再取得する場合**:
  GitHub Actions の `Run workflow` で「保存済みの画像もすべて再ダウンロードする」にチェックを入れて実行するか、`node scripts/update-instagram.mjs --force` を実行します。

---

## （参考）将来的に 7 投稿以上表示したくなった場合

`scripts/update-instagram.mjs` は Instagram 公式 API（`IG_ACCESS_TOKEN`）にも対応しています。
もし将来的に 12 投稿など 7 枚以上を表示したくなった場合は、`BEHOLD_FEED_URL` を削除して代わりに Meta for Developers で発行した長期トークンを `IG_ACCESS_TOKEN`（および任意でトークン自動更新用の `GH_SECRETS_PAT`）として Secrets に登録すれば、コード変更なしでそのまま切り替わります。

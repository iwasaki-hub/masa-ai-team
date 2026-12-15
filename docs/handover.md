# ローカル開発の引き継ぎ

Node.js 26 と npm 11 で検証。リポジトリ直下から次の順で起動する。

```powershell
Set-Location dashboard
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --strictPort
```

http://127.0.0.1:5173/ を開く。同じブラウザでも localhost や別ポートでは保存領域が異なる。終了時は Ctrl+C。

## 再検証

別のターミナルでリポジトリ直下から実行する。ブラウザテストは上記開発サーバーとインストール済みの Google Chrome を使い、独立したブラウザコンテキストで動作する。

```powershell
python check_team.py
node --test demo/filter.test.mjs
Set-Location dashboard
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run test:browser
```

初回検証ではチーム6設定、既存テスト6件、Vitest 7件、Lint、型検査、ビルドが合格。Chrome で1440pxと375pxの全画面、デスクトップでタスク操作、再読込、履歴、初期化、2タブ競合を確認。設定検査には Python 3.11 以上が必要。

## 保存と復旧

設定画面から確認後に初期化すると、このオリジンの masa-team-v1 の内容がサンプルに置き換わる。元に戻せないため、必要なデータは先に退避する。競合時は入力を控え、再読み込みして最新内容を確認する。保存不可の場合はブラウザ設定と空き容量を確認する。

開発を戻す場合はサーバーを停止し、新規の dashboard/ と docs/ の5文書をブランチ上でコミットするか未追跡ファイルを含めて退避してから main に切り替える。デプロイや外部DBの切り戻しは不要。

## Phase 4-1　Codex App Server の接続確認

Windows で Codex CLI が PATH にあることを確認し、上記手順で開発サーバーを起動する。ブラウザの「設定」→「接続を確認」を1回押す。127.0.0.1 のポート5173専用。公開ビルドには含まれない。CLI 単体で確認する場合は dashboard で以下を実行する。

```powershell
codex --version
codex login status
npm.cmd run check:codex
```

- chatgpt は認証方式の確認成功。windows は利用枠ごとの時間（分）と使用率（%）。空配列なら利用枠は未確認。トークン数や料金、担当別の使用量は算出しない。
- signedOut は未ログイン。必要に応じて codex login で ChatGPT を選ぶ。apiKey / unsupported は対象外の認証方式。自動で切り替えない。
- offline / failed / timeout は起動終了、RPC失敗、時間切れ。CLI のバージョンと PATH、ログイン状態を確認する。秘密値や認証ファイルは共有しない。
- 起動ごとに stdio で initialize → initialized → account/read → ChatGPT の場合のみ account/rateLimits/read。待ち時間は合計15秒。認証確認済みで利用枠の読取だけ失敗した場合も chatgpt を返す。再試行・常駐・モデル呼び出し・タスク変更なし。CLI 本体の通常の認証処理や通信は発生しうる。
- チームの「稼働中」は引き続きデモ表示。DineStory など別フォルダーの読み書きは対象外。
- Linux の未ログイン専用環境で実 CLI と Chromium の経路を確認。ChatGPT 認証時の利用枠と API キー分岐は模擬応答で検証。Windows の認証済み環境での確認を残す。

[Codex App Server 公式仕様](https://developers.openai.com/codex/app-server/)

## Phase 4-2　利用枠と Eco モード

開発版の「設定」で「接続を確認」を押す。取得した利用枠の期間、使用率、残り、リセット予定（端末の現地時刻）を表示する。日時が欠けている場合は「未取得」と表示する。結果は手動更新時点のスナップショットで、自動通信は行わない。

Eco は初期値 ON。ブラウザに設定のみ保存する（masa:eco:v1）。通常の同時実行目安は ON で1名、OFF で2名。取得した枠のうち最大使用率が80%以上なら1名、90%以上なら新規実行を保留。未取得・期限切れは再確認が必要。利用枠はトークン数や請求額の推計には使わない。

現在は判定表示まで。外部の Codex の実行は制御しない。将来の実行サーバーは依頼直前に最新の枠を取得し、サーバー側でも判定すること。ブラウザテストの使用率は模擬値。

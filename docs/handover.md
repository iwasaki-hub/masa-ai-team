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

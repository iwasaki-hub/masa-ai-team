# アーキテクチャ

dashboard/ 内で独立した Vite アプリを構成する。既存の demo/ や .codex/ をブラウザから読み込まない。

| ファイル | 責務 |
|---|---|
| src/main.tsx | React の起点、画面遷移、案件絞り込み、詳細と設定 |
| src/Overview.tsx | 稼働状況、担当一覧、履歴と集計 |
| src/Board.tsx | カンバン、検索、状態変更 |
| src/Editor.tsx | 共通ダイアログ、入力、削除・初期化の確認 |
| src/agents.ts | 公開可能な6担当の固定ID、職種と担当業務 |
| src/store.ts | Zustand、Zod検証、デモ初期値、変更処理、保存 |
| src/style.css | Tailwind CSS と画面固有のスタイル |

## 保存モデル

同一オリジンの localStorage の masa-team-v1 に version 1 の JSON を保存する。初回はメモリ上にサンプルを生成し、最初の変更時に保存する。

- Task は id、title、description、status、agent、project を持つ。未割当・未設定は空文字列。
- Project は id、name を持つ。改名後もID参照を維持する。
- Activity は id、time（ミリ秒）、message を持つ。成功時にスナップショットへ追加する。

画面 → useTeam の操作 → update → persist → Zod検証 → 読込値との比較 → 保存 → 状態更新の順で処理する。初期化は直接 persist へ進む。読み書きは同期処理で、複数タブの完全な排他制御は保証しない。

## 将来のAPI接続

画面は useTeam を窓口とする。接続時はストア内の初期読込と persist を非同期リポジトリに分離し、担当一覧を固定定義から取得結果に切り替える。タスク・案件の更新にはサーバー側の認可、バージョン競合検出と履歴生成を組み合わせる。送信中、失敗、再試行のUIを追加し、デモと実データの保存領域を分離する。現版はAPIキーも接続先も使わない。

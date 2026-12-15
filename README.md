# Masa AI Team

Codex の親セッションが専門担当に作業を割り振るための開発リポジトリです。チーム設定と練習用のタスク検索関数を管理します。

## Windows で始める

1. GitHub Desktop で File → Clone repository → URL を開き、`https://github.com/iwasaki-hub/masa-ai-team.git` を指定します。すでにクローン済みなら main を選び、Fetch origin → Pull origin で更新します。
2. Codex でリポジトリ直下を開きます。設定は同梱済みです。以前の Setup.cmd の実行は不要です。内容を確認し、信頼できる場合のみプロジェクト設定を有効にしてください。
3. カスタムエージェントに対応する Codex の新しいセッションで、次の確認文を送ります。各担当の起動は利用枠を消費します。

> チームで起動確認をしてください。product、architect、ux、builder、quality、reviewer を指定のカスタムエージェントとして最大3名ずつ起動し、各自が demo/filter.mjs について担当の視点から確認事項を1つ返してください。全員読み取り専用。全員の応答を待ち、担当ごとに成功・失敗・未確認と回答を表にしてください。代役は使わず、編集や外部操作はしないでください。

## 担当と権限

| 担当 | 役割 | ファイル操作 |
|---|---|---|
| product | 要件と受入条件 | 読み取り |
| architect | 技術設計と影響調査 | 読み取り |
| ux | 操作性とアクセシビリティ | 読み取り |
| builder | 実装 | 指定した実装ファイルを編集 |
| quality | テスト設計と検証 | 指定したテストを編集 |
| reviewer | 差分の独立レビュー | 読み取り |

編集担当のファイル範囲は運用上の指示です。詳細は [TEAM.md](TEAM.md) と [.codex/agents](.codex/agents) を参照してください。

## ローカル検証

リポジトリ直下で実行します。外部パッケージは不要です。

- Python 3.11 以上で設定を検査する場合は `python check_team.py`（Windows では `py -3 check_team.py`）
- Node.js 20 以上で練習用の検索処理を検査する場合は `node --test demo/filter.test.mjs`

設定検査の対象はファイルの構文、担当名、権限、指示の有無です。実際の委任は上の起動確認で検証します。

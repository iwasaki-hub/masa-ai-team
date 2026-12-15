import {
  Compass,
  Blocks,
  PenTool,
  CodeXml,
  FlaskConical,
  ScanEye,
} from 'lucide-react'

export const agents = [
  {
    id: 'product',
    name: 'Product',
    role: 'プロダクトマネージャー',
    job: '要件定義・優先順位の整理・受入条件の策定',
    icon: Compass,
    color: '#ac91ff',
  },
  {
    id: 'architect',
    name: 'Architect',
    role: 'アーキテクト',
    job: '技術設計・データモデル設計・影響調査',
    icon: Blocks,
    color: '#6bb6ff',
  },
  {
    id: 'ux',
    name: 'UX',
    role: 'UI/UXデザイナー',
    job: '画面設計・操作性とアクセシビリティの改善',
    icon: PenTool,
    color: '#f18ebc',
  },
  {
    id: 'builder',
    name: 'Builder',
    role: 'エンジニア',
    job: '環境構築・機能実装・不具合修正',
    icon: CodeXml,
    color: '#50d7b3',
  },
  {
    id: 'quality',
    name: 'Quality',
    role: 'QAエンジニア',
    job: 'テスト設計・自動化・回帰検証',
    icon: FlaskConical,
    color: '#f3b66c',
  },
  {
    id: 'reviewer',
    name: 'Reviewer',
    role: 'コードレビュアー',
    job: '独立レビュー・保守性とセキュリティの確認',
    icon: ScanEye,
    color: '#7ed7ea',
  },
]

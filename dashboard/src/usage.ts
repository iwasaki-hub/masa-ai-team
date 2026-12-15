export type UsageWindow = {
  used: number
  minutes: number | null
  resetsAt: number | null
}

export function usagePolicy(windows: UsageWindow[], eco: boolean, now: number) {
  const peak = Math.max(...windows.map((w) => w.used))
  const stale = windows.some(
    (w) => w.resetsAt !== null && w.resetsAt * 1000 <= now,
  )
  if (!windows.length || stale)
    return { label: '再確認が必要です', maxAgents: 0 }
  if (peak >= 90) return { label: '制限中 · 新規実行を保留', maxAgents: 0 }
  if (peak >= 80)
    return { label: '警告 · 利用枠が残り少なくなっています', maxAgents: 1 }
  return { label: '通常範囲', maxAgents: eco ? 1 : 2 }
}

export function duration(minutes: number | null, index: number) {
  if (!minutes) return '利用枠 ' + (index + 1)
  if (minutes % 1440 === 0) return minutes / 1440 + '日間'
  if (minutes % 60 === 0) return minutes / 60 + '時間'
  return minutes + '分'
}

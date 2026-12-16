import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (req) => {
    if (!req.url().startsWith('http://127.0.0.1:5173/')) errors.push(req.url())
  })
  page.setDefaultTimeout(5000)
  await page.goto('http://127.0.0.1:5173')
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const field = (name) => page.getByLabel(name, { exact: true })
  const visit = async (name) => {
    if (page.viewportSize().width < 1051) await click('メニューを開く')
    await page.locator('nav:visible button').filter({ hasText: name }).click()
    await page.getByRole('heading', { level: 1, name, exact: true }).waitFor()
    assert.ok(await page.getByText('デモ環境・Codex未接続').isVisible())
    assert.ok(
      await page.evaluate(
        () =>
          globalThis.document.documentElement.scrollWidth <=
          globalThis.innerWidth,
      ),
      name,
    )
  }
  const pages = [
    'ダッシュボード',
    'エージェント',
    'タスク',
    'アクティビティ',
    'プロジェクト',
    '設定',
  ]
  for (const name of pages) await visit(name)
  await visit('プロジェクト')
  await visit('エージェント')
  assert.equal(await page.locator('.agent-box .avatar').count(), 6)
  for (const name of ['NAVI', 'ATLAS', 'MUSE', 'BIT', 'PIP', 'SAGE'])
    await page.locator('.agent-box').filter({ hasText: name }).waitFor()
  await visit('プロジェクト')
  const stale = await page.context().newPage()
  await stale.goto('http://127.0.0.1:5173')
  await stale.getByRole('button', { name: '設定', exact: true }).click()
  await click('プロジェクトを追加')
  await field('プロジェクト名').fill('ブラウザ検証')
  await click('保存')
  await stale.getByRole('button', { name: 'デモデータを初期化' }).click()
  await stale.getByRole('button', { name: '初期化する' }).click()
  await stale
    .getByRole('alert')
    .filter({ hasText: '再読み込み' })
    .waitFor({ timeout: 3000 })
  await stale.close()
  await page
    .locator('.project')
    .filter({ hasText: 'ブラウザ検証' })
    .getByRole('button', { name: 'タスクを見る' })
    .click()
  await click('タスクを追加')
  await field('タスク名').fill('検証タスク')
  await page
    .getByRole('combobox', { name: '担当エージェント' })
    .selectOption('builder')
  await click('保存')
  await field('検証タスクの状態').selectOption('進行中')
  await page.reload()
  await visit('エージェント')
  await page.locator('.agent-box').filter({ hasText: 'Builder' }).click()
  await page.locator('.detail').filter({ hasText: '検証タスク' }).click()
  assert.equal(
    await page.getByRole('combobox', { name: 'ステータス' }).inputValue(),
    '進行中',
  )
  await field('タスク名').fill('編集済み')
  await click('保存')
  await visit('タスク')
  await page.locator('.task-edit').filter({ hasText: '編集済み' }).click()
  await field('タスク名').fill('未保存名')
  await click('削除')
  assert.match(await page.locator('dialog p').innerText(), /編集済み/)
  await click('削除する')
  await visit('アクティビティ')
  assert.match(await page.locator('li').first().innerText(), /編集済み.*削除/)
  await visit('プロジェクト')
  await click('ブラウザ検証を編集')
  await click('削除')
  await click('削除する')
  await visit('設定')
  await click('デモデータを初期化')
  await click('初期化する')
  await page.setViewportSize({ width: 375, height: 812 })
  for (const name of pages) await visit(name)
  // Synthetic usage only. Never query the developer's account in the browser suite.
  await visit('設定')
  let requests = 0
  await page.route('**/__masa/check', (route) => {
    requests++
    return route.fulfill({
      json: {
        status: 'chatgpt',
        windows: [
          {
            used: 91,
            minutes: 300,
            resetsAt: Math.floor(Date.now() / 1000) + 3600,
          },
          { used: 23, minutes: 10080, resetsAt: null },
        ],
      },
    })
  })
  const eco = page.getByRole('switch', { name: 'Eco モード' })
  assert.equal(await eco.isChecked(), true)
  await click('接続を確認')
  await page.getByText('残り 9%', { exact: true }).waitFor()
  await page.getByText('残り 77%', { exact: true }).waitFor()
  await page.getByText(/制限中/).waitFor()
  assert.equal(await page.getByRole('progressbar').count(), 2)
  assert.ok(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth <=
        globalThis.innerWidth,
    ),
  )
  await eco.click()
  await page.reload()
  await visit('設定')
  assert.equal(await eco.isChecked(), false)
  assert.equal(requests, 1)
  await click('メニューを開く')
  await click('Codex ライブ')
  const picker = page.getByRole('group', { name: '担当エージェント' })
  assert.equal(await picker.getByRole('button').count(), 6)
  await picker.getByRole('button', { name: /MUSE/ }).click()
  let runs = 0
  let selected
  await page.route('**/__masa/run', (route) => {
    runs++
    selected = route.request().postDataJSON().agentId
    route.fulfill({
      contentType: 'application/x-ndjson',
      body:
        [
          { event: 'progress', text: '確認済み' },
          {
            event: 'delta',
            text: '## 概要\n\n- **テスト回答**\n- `code`\n\n![x](https://example.org/test.png)',
          },
          { event: 'end', status: 'completed' },
        ]
          .map((x) => JSON.stringify(x))
          .join('\n') + '\n',
    })
  })
  await field('Codex への依頼').fill('テスト')
  page.once('dialog', (d) => d.accept())
  await click('送信する')
  await page
    .locator('.live-answer li strong')
    .filter({ hasText: 'テスト回答' })
    .waitFor()
  assert.equal(selected, 'ux')
  assert.equal(await page.locator('.live-answer img').count(), 0)
  assert.equal(await page.locator('.live-answer code').innerText(), 'code')
  assert.ok(
    await page.evaluate(
      () =>
        globalThis.document.documentElement.scrollWidth <=
        globalThis.innerWidth,
    ),
  )
  await page.getByRole('log').getByText('完了').waitFor()
  assert.equal(await field('次の担当者').inputValue(), 'builder')
  await click('引き継ぎ案を作成')
  assert.equal(runs, 1)
  assert.match(await field('Codex への依頼').inputValue(), /テスト回答/)
  assert.equal(await field('実行モード').inputValue(), 'read')
  await field('実行モード').selectOption('edit')
  await page.locator('#file').fill('src/App.tsx')
  await page.route('**/__masa/run', (route) =>
    route.fulfill({
      body:
        JSON.stringify({
          event: 'proposal',
          token: 'mock',
          file: 'src/App.tsx',
          diff: '-before\n+after',
        }) +
        '\n' +
        JSON.stringify({ event: 'end', status: 'completed' }) +
        '\n',
    }),
  )
  await page.route('**/__masa/decision', (route) =>
    route.fulfill({
      json: {
        applied: route.request().postDataJSON().action === 'approve',
        file: 'src/App.tsx',
        at: new Date().toISOString(),
      },
    }),
  )
  page.on('dialog', (d) => d.accept())
  await click('変更案を作成')
  await page.locator('pre').getByText('+after').waitFor()
  await click('却下')
  await page.getByText('変更案を破棄しました。').waitFor()
  assert.equal(await field('次の担当者').count(), 0)
  await click('変更案を作成')
  await click('承認して適用')
  await page.getByText(/変更を適用しました/).waitFor()
  assert.equal(await field('次の担当者').inputValue(), 'quality')
  await click('引き継ぎ案を作成')
  const handoff = await field('Codex への依頼').inputValue()
  assert.match(handoff, /src\/App.tsx/)
  assert.ok(!handoff.includes('テスト回答'))
  await page.route('**/__masa/run', (route) => {
    selected = route.request().postDataJSON().agentId
    return route.fulfill({
      body:
        JSON.stringify({ event: 'delta', text: 'PIPのテスト観点' }) +
        '\n' +
        JSON.stringify({ event: 'end', status: 'completed' }) +
        '\n',
    })
  })
  await click('送信する')
  await page.getByText('PIPのテスト観点').waitFor()
  assert.equal(selected, 'quality')
  assert.equal(await field('次の担当者').inputValue(), 'reviewer')
  await click('引き継ぎ案を作成')
  assert.match(await field('Codex への依頼').inputValue(), /PIPのテスト観点/)
  await page.getByText(/担当別の実行履歴/).click()
  await field('履歴の担当者').selectOption({ label: 'BIT' })
  await page.getByText('変更適用', { exact: false }).first().waitFor()
  const history = await page.evaluate(() =>
    Object.entries(globalThis.localStorage).filter(([k]) =>
      k.startsWith('masa:runs:'),
    ),
  )
  assert.ok(
    history.length > 0 && !JSON.stringify(history).includes('テスト回答'),
  )
  await click('下書きをクリア')
  assert.equal(await field('Codex への依頼').inputValue(), '')
  const calls = []
  let limited = false
  await page.route('**/__masa/run', (route) => {
    const data = route.request().postDataJSON()
    calls.push(data)
    const text =
      data.agentId === 'product'
        ? JSON.stringify([
            { agent: 'ux', task: '画面評価' },
            { agent: 'quality', task: '品質評価' },
          ])
        : data.agentId + 'の見解'
    return route.fulfill({
      body:
        JSON.stringify({ event: 'delta', text }) +
        '\n' +
        JSON.stringify({
          event: 'end',
          status: limited && data.agentId === 'ux' ? 'limited' : 'completed',
        }) +
        '\n',
    })
  })
  await click('NAVI チーム計画')
  await field('チームの目標').fill('検索画面の検証')
  await click('計画を作成')
  await button('計画を承認して実行').waitFor()
  assert.equal(calls.length, 1)
  await click('計画を破棄')
  await click('計画を作成')
  await click('計画を承認して実行')
  await page.getByText('全工程が完了しました。').waitFor()
  assert.deepEqual(
    calls.map((c) => c.agentId),
    ['product', 'product', 'ux', 'quality'],
  )
  assert.match(calls[3].prompt, /uxの見解/)
  assert.ok(calls.every((c) => !c.file && !c.literal))
  limited = true
  await click('新しい計画へ')
  await click('計画を作成')
  await click('計画を承認して実行')
  await page.getByText(/MUSE · 使用率90%以上/).waitFor()
  assert.equal(calls.length, 6)
  assert.deepEqual(errors, [])
  globalThis.console.log(
    'Chrome OK: 6 pages, two widths, CRUD, assignment, status, reload, history, reset',
  )
} finally {
  await browser.close()
}

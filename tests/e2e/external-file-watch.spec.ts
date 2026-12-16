import { test, expect, ElectronApplication, Page } from '@playwright/test'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {
  launchApp,
  closeAppSafely,
  stubMessageBox,
  messageBoxCallCount,
  lastMessageBoxOptions,
  typeInEditor,
  openHamburger
} from './launch'

let app: ElectronApplication
let window: Page
let testFolder: string
let configDir: string

test.beforeEach(async () => {
  testFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-extwatch-e2e-'))
  fs.writeFileSync(path.join(testFolder, 'standalone.md'), '# Standalone\n\nInitial content.')
  configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-extwatch-cfg-'))
})

test.afterEach(async () => {
  await closeAppSafely(app)
  fs.rmSync(testFolder, { recursive: true, force: true })
  fs.rmSync(configDir, { recursive: true, force: true })
})

test('clean standalone file reloads automatically when modified externally', async () => {
  const filePath = path.join(testFolder, 'standalone.md')
  ;({ app, window } = await launchApp(configDir, undefined, undefined, undefined, [filePath]))

  await expect(window.getByRole('tab', { name: 'standalone.md' })).toBeVisible()
  await expect(window.locator('.ProseMirror:visible')).toContainText('Initial content.')
  await expect(window.getByTestId('footer-workspace')).toContainText('No folder open')

  await window.waitForTimeout(300)
  fs.writeFileSync(filePath, '# Standalone\n\nUpdated from outside.')

  await expect(window.locator('.ProseMirror:visible')).toContainText('Updated from outside.', {
    timeout: 10_000
  })
  expect(await messageBoxCallCount(app)).toBe(0)
})

test('dirty standalone file prompts on external edit and reloads when confirmed', async () => {
  const filePath = path.join(testFolder, 'standalone.md')
  ;({ app, window } = await launchApp(configDir, undefined, undefined, undefined, [filePath]))

  await expect(window.locator('.ProseMirror:visible')).toContainText('Initial content.')
  await typeInEditor(window, ' local edit')
  await expect(window.locator('.document-title .footer-dirty')).toBeVisible()

  await stubMessageBox(app, 'Reload from Disk')
  await window.waitForTimeout(300)
  fs.writeFileSync(filePath, '# Standalone\n\nDisk version wins.')

  await expect
    .poll(async () => messageBoxCallCount(app), { timeout: 10_000 })
    .toBeGreaterThanOrEqual(1)
  const last = await lastMessageBoxOptions(app)
  expect(last.message).toContain('standalone.md')

  await expect(window.locator('.ProseMirror:visible')).toContainText('Disk version wins.', {
    timeout: 10_000
  })
  await expect(window.locator('.document-title .footer-dirty')).toBeHidden()
})

test('dirty standalone file keeps local edits when user chooses Keep My Version', async () => {
  const filePath = path.join(testFolder, 'standalone.md')
  ;({ app, window } = await launchApp(configDir, undefined, undefined, undefined, [filePath]))

  await expect(window.locator('.ProseMirror:visible')).toContainText('Initial content.')
  await typeInEditor(window, ' local keep')
  await expect(window.locator('.document-title .footer-dirty')).toBeVisible()

  await stubMessageBox(app, 'Keep My Version')
  await window.waitForTimeout(300)
  fs.writeFileSync(filePath, '# Standalone\n\nIgnored external edit.')

  await expect
    .poll(async () => messageBoxCallCount(app), { timeout: 10_000 })
    .toBeGreaterThanOrEqual(1)
  await expect(window.locator('.ProseMirror:visible')).toContainText('local keep')
  await expect(window.locator('.ProseMirror:visible')).not.toContainText('Ignored external edit.')
  await expect(window.locator('.document-title .footer-dirty')).toBeVisible()
})

test('saving a standalone file inside the app does not trigger an external-change prompt', async () => {
  const filePath = path.join(testFolder, 'standalone.md')
  ;({ app, window } = await launchApp(configDir, undefined, undefined, undefined, [filePath]))

  await expect(window.locator('.ProseMirror:visible')).toContainText('Initial content.')
  await typeInEditor(window, ' saved locally')
  await expect(window.locator('.document-title .footer-dirty')).toBeVisible()

  await openHamburger(window)
  await window.getByRole('menuitem', { name: 'Save', exact: true }).click()
  await expect(window.locator('.document-title .footer-dirty')).toBeHidden()

  await window.waitForTimeout(600)
  expect(await messageBoxCallCount(app)).toBe(0)
  expect(fs.readFileSync(filePath, 'utf-8')).toContain('saved locally')
})

import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { type Browser, chromium, type Page, type Response } from 'playwright'
import type { Site, Theme } from '../src/lib/types'
import { type AppConfig, loadConfig } from './lib/config'
import { hasDarkPreview } from './lib/screenshot'
import { mapConcurr } from './lib/site'

const SITES_FILE: string = path.resolve('src/lib/data/sites.json')
const SCREENSHOTS_DIR: string = path.resolve('static/screenshots')
const SCREENSHOT_CONCURR: number = 3
const { screenshotDelayMS, screenshotThemes }: AppConfig = await loadConfig()
const sites: Site[] = parseSites(await readFile(SITES_FILE, 'utf8'))
let capturedCount: number = 0
let darkCount: number = 0
const DARK_DIR = path.join(SCREENSHOTS_DIR, 'dark')

await mkdir(DARK_DIR, { recursive: true })
if (!sites.length) {
  await removeStaleScreenshots(sites)
  console.log('Captured 0 sites.')
  process.exit(0)
}
const browser: Browser = await chromium.launch({ headless: true })
let results: (Site | null)[]

try {
  results = await mapConcurr(sites, SCREENSHOT_CONCURR, (site: Site) => capture(browser, site))
} finally {
  await browser.close()
}

const retained = results.filter((site): site is Site => site !== null)
const removedCount = sites.length - retained.length
await writeFile(SITES_FILE, `${JSON.stringify(retained, null, 2)}\n`)
await removeStaleScreenshots(retained)
console.log(
  `Captured ${capturedCount} primary preview(s), with ${darkCount} distinct dark preview(s).`,
)
console.log(`Removed ${removedCount} site(s) returning HTTP 404.`)

type CaptureResult = { status: 'ok'; image: Buffer } | { status: 'not-found' | 'failed' }

async function captureTheme(browser: Browser, site: Site, theme: Theme): Promise<CaptureResult> {
  const page: Page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: theme,
    reducedMotion: 'reduce',
  })
  try {
    const res: Response | null = await page.goto(site.siteUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    })
    if (res?.status() === 404) return { status: 'not-found' }
    if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()}`)
    const selector = screenshotThemes[site.fullName.toLowerCase()]?.[theme]
    if (selector) await page.locator(selector).click({ timeout: 10_000 })
    await settle(page)
    const image = await page.screenshot({
      type: 'webp',
      quality: 78,
      fullPage: false,
      animations: 'disabled',
      timeout: 30_000,
    })
    return { status: 'ok', image }
  } catch (error) {
    console.warn(`Could not capture ${theme} preview of ${site.fullName}: ${String(error)}`)
    return { status: 'failed' }
  } finally {
    await page.close()
  }
}

async function capture(browser: Browser, site: Site): Promise<Site | null> {
  const { screenshotDark: _previousDark, ...base } = site
  const filename = path.basename(site.screenshot)
  const lightPath = path.join(SCREENSHOTS_DIR, filename)
  const darkPath = path.join(DARK_DIR, filename)
  const light = await captureTheme(browser, site, 'light')
  if (light.status === 'not-found') {
    await removeIfPresent(lightPath)
    await removeIfPresent(darkPath)
    return null
  }
  if (light.status !== 'ok') return base
  await writeFile(lightPath, light.image)
  capturedCount += 1

  const dark = await captureTheme(browser, site, 'dark')
  if (dark.status !== 'ok') return base
  const comparison = await browser.newPage()
  try {
    const distinct = await comparison.evaluate(hasDarkPreview, {
      light: light.image.toString('base64'),
      dark: dark.image.toString('base64'),
    })
    if (!distinct) return base
    await writeFile(darkPath, dark.image)
    darkCount += 1
    return { ...base, screenshotDark: `screenshots/dark/${filename}` }
  } catch (error) {
    console.warn(`Could not compare previews of ${site.fullName}: ${String(error)}`)
    return base
  } finally {
    await comparison.close()
  }
}

async function settle(page: Page): Promise<void> {
  await page.waitForTimeout(screenshotDelayMS)
  await page.evaluate(async (): Promise<void> => {
    await Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 5_000))])
  })
}

async function removeStaleScreenshots(sites: readonly Site[]): Promise<void> {
  const light = new Set(sites.map((site) => path.basename(site.screenshot)))
  const dark = new Set(
    sites.flatMap((site) => (site.screenshotDark ? [path.basename(site.screenshotDark)] : [])),
  )
  for (const [directory, expected] of [
    [SCREENSHOTS_DIR, light],
    [DARK_DIR, dark],
  ] as const) {
    for (const file of await readdir(directory)) {
      if (file.endsWith('.webp') && !expected.has(file)) await unlink(path.join(directory, file))
    }
  }
}

async function removeIfPresent(file: string): Promise<void> {
  try {
    await unlink(file)
  } catch (err: unknown) {
    if (!hasErrCode(err, 'ENOENT')) throw err
  }
}

function parseSites(source: string): Site[] {
  const value: unknown = JSON.parse(source)
  if (!Array.isArray(value) || !value.every(isSite)) {
    throw new TypeError(`Invalid generated site data in ${SITES_FILE}.`)
  }
  return value
}

function isSite(value: unknown): value is Site {
  if (!isRecord(value)) return false
  return (
    isString(value.name) &&
    isString(value.fullName) &&
    isString(value.description) &&
    isString(value.repoUrl) &&
    isString(value.siteUrl) &&
    typeof value.isPrivate === 'boolean' &&
    typeof value.isFork === 'boolean' &&
    typeof value.isTemplate === 'boolean' &&
    isStringArray(value.topics) &&
    Array.isArray(value.languages) &&
    value.languages.every(isLang) &&
    isFiniteNumber(value.stars) &&
    isFiniteNumber(value.forks) &&
    (value.contributors === null || isFiniteNumber(value.contributors)) &&
    isNullableString(value.createdAt) &&
    isNullableString(value.activityAt) &&
    isString(value.screenshot) &&
    (value.screenshotDark === undefined || isString(value.screenshotDark))
  )
}

function isLang(value: unknown): value is Site['languages'][number] {
  return isRecord(value) && isString(value.name) && isFiniteNumber(value.bytes)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isNullableString(value: unknown): value is string | null {
  return value === null || isString(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function hasErrCode(err: unknown, code: string): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === code
}

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { engLocaleNames } from '#lib/i18n/names.ts'
import {
  optionalString,
  resolveSeoConfig,
  type SeoText,
  type SeoTranslations,
  splitSeoTitle,
} from '#lib/seo.ts'
import { readSiteConfig } from '#lib/server/site-config.ts'
import type { Site } from '#lib/types.ts'

type TranslationInput = {
  description: string
  descriptionTranslations?: Readonly<Record<string, string>>
}

const config = await readSiteConfig()
const raw = config.locales ?? []
if (!Array.isArray(raw)) throw new Error('Expected "locales" to be an array of locale codes.')
const locales = new Set<string>()
for (const value of raw) {
  if (typeof value !== 'string' || !Object.hasOwn(engLocaleNames, value.trim().toLowerCase())) {
    throw new Error(`Unsupported description locale: ${String(value)}`)
  }
  const code = value.trim().toLowerCase()
  if (code === 'mi') {
    if (!process.argv.includes('--enabled')) {
      console.warn('SMaLL-100 does not support Māori; using original text.')
    }
  } else if (code !== 'en') locales.add(code)
}

if (process.argv.includes('--enabled')) process.exit(locales.size ? 0 : 1)

const { title, description } = resolveSeoConfig(config)
const source: SeoText = { title, description }
const titleParts = splitSeoTitle(title, optionalString(config.name, 'name'))
const seoOnly = process.argv.includes('--seo-only')
const output = path.resolve('src/lib/data/sites.json')
const seoOutput = path.resolve('src/lib/data/seo.json')
if (!seoOnly && locales.size && !existsSync(output)) {
  throw new Error('Run the site data collection before translating descriptions.')
}
const sites: Site[] =
  !seoOnly && existsSync(output) ? JSON.parse(await readFile(output, 'utf8')) : []
const cleaned = sites.map(({ descriptionTranslations: _previous, ...site }) => site)

const titleJobs = titleParts
  .filter((part) => part.translate)
  .map((part) => ({ description: part.text }))
const jobs: TranslationInput[] = [...cleaned, ...titleJobs, { description }]
let result: TranslationInput[] = jobs
if (locales.size && jobs.some((job) => job.description.trim())) {
  const binary = process.env.GALLERY_TRANSLATOR_BIN
  const command = binary || 'cargo'
  const args = binary
    ? [...locales]
    : [
        'run',
        '--quiet',
        '--release',
        '--manifest-path',
        'scripts/translator/Cargo.toml',
        '--target-dir',
        '.cache/gallery-translator',
        '--',
        ...locales,
      ]
  const translated = spawnSync(command, args, {
    input: JSON.stringify(jobs),
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
    env:
      binary && process.platform === 'linux'
        ? {
            ...process.env,
            LD_LIBRARY_PATH: [path.dirname(binary), process.env.LD_LIBRARY_PATH]
              .filter(Boolean)
              .join(path.delimiter),
          }
        : process.env,
  })
  if (translated.error && 'code' in translated.error && translated.error.code === 'ENOENT') {
    throw new Error(
      binary
        ? `Prebuilt gallery translator not found: ${binary}`
        : 'Rust/Cargo is required for translations. Install Rust from https://rustup.rs/.',
    )
  }
  if (translated.error) throw translated.error
  if (translated.status !== 0) throw new Error('Gallery translation failed.')
  result = JSON.parse(translated.stdout) as TranslationInput[]
  if (
    !Array.isArray(result) ||
    result.length !== jobs.length ||
    result.some((job, index) => job.description !== jobs[index]?.description)
  ) {
    throw new Error('Unexpected gallery translator output.')
  }
}

const translations: SeoTranslations['translations'] = {}
for (const code of locales) {
  let index = cleaned.length
  let complete = true
  const translatedTitle = titleParts
    .map((part) => {
      if (!part.translate) return part.text
      const translated = result[index++]?.descriptionTranslations?.[code]?.trim()
      if (!translated) complete = false
      return translated || part.text
    })
    .join('')
  const translatedDescription =
    result[cleaned.length + titleJobs.length]?.descriptionTranslations?.[code]?.trim()
  const text: Partial<SeoText> = {}
  if (complete && titleJobs.length) text.title = translatedTitle
  if (translatedDescription) text.description = translatedDescription
  if (text.title || text.description) translations[code] = text
}

if (!seoOnly && existsSync(output)) {
  await writeFile(output, `${JSON.stringify(result.slice(0, cleaned.length), null, 2)}\n`)
}
await mkdir(path.dirname(seoOutput), { recursive: true })
await writeFile(
  seoOutput,
  `${JSON.stringify({ source, translations } satisfies SeoTranslations, null, 2)}\n`,
)
console.log(
  `Generated SEO translations for ${Object.keys(translations).length} of ${locales.size} target locales.`,
)

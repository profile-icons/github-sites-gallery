export interface SeoText {
  title: string
  description: string
}

export interface SeoConfig extends SeoText {
  gaId: string
}

export interface SeoTranslations {
  source: SeoText
  translations: Record<string, Partial<SeoText>>
}

export const DEFAULT_SEO_TITLE = '{name} | Site Gallery'
export const DEFAULT_SEO_DESCRIPTION =
  'A searchable gallery of deployed websites and previews from GitHub repositories.'

export function optionalString(value: unknown, key: string): string {
  if (value === undefined) return ''
  if (typeof value !== 'string') throw new Error(`Expected "${key}" to be a string.`)
  return value.trim()
}

export function resolveSeoConfig(config: Record<string, unknown>): SeoConfig {
  const raw = config.seo
  if (raw !== undefined && (typeof raw !== 'object' || raw === null || Array.isArray(raw))) {
    throw new Error('Expected "seo" in site.config.json to be an object.')
  }
  const seo = (raw ?? {}) as Record<string, unknown>
  return {
    title: optionalString(seo.title, 'seo.title') || DEFAULT_SEO_TITLE,
    description: optionalString(seo.description, 'seo.description') || DEFAULT_SEO_DESCRIPTION,
    gaId: optionalString(seo.gaId, 'seo.gaId') || optionalString(config.gaId, 'gaId'),
  }
}

export function matchingTranslations(
  source: SeoText,
  generated?: SeoTranslations,
): Record<string, Partial<SeoText>> {
  return generated?.source?.title === source.title &&
    generated.source.description === source.description
    ? (generated.translations ?? {})
    : {}
}

export function localizedSeo(
  source: SeoText,
  translations: Record<string, Partial<SeoText>>,
  locale: string,
  name: string,
): SeoText {
  const translated = locale === 'en' ? undefined : translations[locale]
  return {
    title: (translated?.title || source.title).replaceAll('{name}', () => name),
    description: translated?.description || source.description,
  }
}

export function splitSeoTitle(title: string, name = ''): { text: string; translate: boolean }[] {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  const separators = new RegExp(
    `(\\{[A-Za-z0-9_]+\\}|\\|${escapedName ? `|(?<![\\p{L}\\p{N}])${escapedName}(?![\\p{L}\\p{N}])` : ''})`,
    'gu',
  )
  return title
    .split(separators)
    .filter(Boolean)
    .flatMap((part) => {
      if (/^(?:\{[A-Za-z0-9_]+\}|\|)$/u.test(part) || part === name || !part.trim()) {
        return [{ text: part, translate: false }]
      }
      const start = part.match(/^\s*/u)?.[0] ?? ''
      const end = part.match(/\s*$/u)?.[0] ?? ''
      return [
        { text: start, translate: false },
        { text: part.trim(), translate: true },
        { text: end, translate: false },
      ].filter(({ text }) => text !== '')
    })
}

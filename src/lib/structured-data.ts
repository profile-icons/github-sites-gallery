import type { SeoText } from '#lib/seo.ts'
import type { Profile } from '#lib/types.ts'

export function galleryJsonLd(
  canonicalUrl: string,
  name: string,
  profile: Profile,
  seo: SeoText,
  locales: readonly string[],
): string {
  if (!canonicalUrl) return ''
  const identityId = `${canonicalUrl}#publisher`
  const websiteId = `${canonicalUrl}#website`
  const type = profile.type
  const identity = type
    ? {
        '@type': type,
        '@id': identityId,
        name,
        ...(profile.avatarUrl ? { image: profile.avatarUrl } : {}),
        ...(profile.login && profile.profileUrl ? { sameAs: [profile.profileUrl] } : {}),
      }
    : undefined
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      ...(identity ? [identity] : []),
      {
        '@type': 'WebSite',
        '@id': websiteId,
        url: canonicalUrl,
        name: seo.title,
        description: seo.description,
        ...(identity ? { publisher: { '@id': identityId } } : {}),
        inLanguage: [...new Set(locales.map((code) => (code === 'ns' ? 'nso' : code)))],
      },
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#gallery`,
        url: canonicalUrl,
        name: seo.title,
        description: seo.description,
        isPartOf: { '@id': websiteId },
        ...(identity ? { author: { '@id': identityId } } : {}),
        inLanguage: 'en',
      },
    ],
  }
  const json = JSON.stringify(graph).replaceAll('<', '\\u003c')
  return `<script type="application/ld+json">${json}</script>`
}

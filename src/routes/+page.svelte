<script lang="ts">
  import { onMount } from 'svelte'
  import Gallery from '#lib/components/Gallery.svelte'
  import { metadata, sites } from '#lib/data/index.ts'
  import { locale, supLocales, t } from '#lib/i18n/index.ts'
  import { resolveProfile } from '#lib/profile.ts'
  import { DEFAULT_SEO_TITLE, localizedSeo } from '#lib/seo.ts'
  import { galleryJsonLd } from '#lib/structured-data.ts'
  import type { PageProps } from './$types'

  let { data }: PageProps = $props()
  const titleName = $derived(
    data.name ||
    (data.profile && data.profile.toLowerCase() !== metadata.profile.login.toLowerCase() ? data.profile : '') ||
    metadata.profile.name || metadata.profile.login || data.profile || 'GitHub'
  )
  const seo = $derived(localizedSeo(data.seo, data.seo.translations, $locale, titleName))
  const pageTitle = $derived(seo.title)
  const pageDescription = $derived(seo.description)
  const headingTitle = $derived(
    $locale !== 'en' && data.seo.title === DEFAULT_SEO_TITLE && !data.seo.translations[$locale]?.title
      ? $t('pageTitle', { name: titleName })
      : pageTitle
  )
  const sourceSeo = $derived(localizedSeo(data.seo, {}, 'en', titleName))
  const siteName = $derived(sourceSeo.title)
  const canonicalUrl = $derived(data.canonicalUrl)
  const profile = $derived(resolveProfile(data.profile, metadata.profile, titleName))
  const displayMetadata = $derived({ ...metadata, profile })
  const imageAlt = $derived(`${profile.name || profile.login || titleName}'s GitHub avatar`)
  const jsonLd = $derived(galleryJsonLd(canonicalUrl, titleName, profile, sourceSeo, supLocales))

  onMount(() => {
    if (!data.gaId) return
    const analytics = window as Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }
    const dataLayer = (analytics.dataLayer ??= [])
    function gtag(..._args: unknown[]): void {
      dataLayer.push(arguments)
    }
    analytics.gtag = gtag
    gtag('js', new Date())
    gtag('config', data.gaId)
    const script = document.createElement('script')
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(data.gaId)}`
    document.head.append(script)
  })
</script>

<svelte:head>
  <title>{pageTitle}</title>
  {#if data.name || profile.login}
    <meta name="author" content={titleName} />
  {/if}
  {#if profile.login}
    <link rel="me" href={profile.profileUrl} />
  {/if}
  {#if profile.avatarUrl}
    <link rel="icon" href={profile.avatarUrl} />
    <link rel="apple-touch-icon" href={profile.avatarUrl} />
    <meta property="og:image" content={profile.avatarUrl} />
    <meta property="og:image:alt" content={imageAlt} />
    <meta name="twitter:image" content={profile.avatarUrl} />
    <meta name="twitter:image:alt" content={imageAlt} />
  {/if}
  <meta name="description" content={pageDescription} />
  {#if canonicalUrl}
    <link rel="canonical" href={canonicalUrl} />
    <meta property="og:url" content={canonicalUrl} />
    <meta name="twitter:url" content={canonicalUrl} />
  {/if}
  <meta property="og:type" content="website" />
  <meta property="og:title" content={pageTitle} />
  <meta property="og:description" content={pageDescription} />
  <meta property="og:site_name" content={siteName} />
  <meta name="twitter:title" content={pageTitle} />
  <meta name="twitter:description" content={pageDescription} />
  {@html jsonLd}
</svelte:head>

<Gallery {sites} metadata={displayMetadata} pageTitle={headingTitle} siteLinks={data.siteLinks} />

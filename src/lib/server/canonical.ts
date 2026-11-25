export function resolveCanonicalUrl(deployment = ''): string {
  const raw = deployment.trim()
  if (!raw) return ''
  const url = new URL(raw)
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      'Expected GALLERY_URL to be an absolute HTTP(S) page URL without credentials, query or fragment.',
    )
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return url.href
}

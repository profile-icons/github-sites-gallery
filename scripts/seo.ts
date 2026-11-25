import { mkdir, rm, writeFile } from 'node:fs/promises'
import { resolveCanonicalUrl } from '#lib/server/canonical.ts'

const canonicalUrl = resolveCanonicalUrl(process.env.GALLERY_URL)
const sitemapPath = 'static/sitemap.xml'
const robotsPath = 'static/robots.txt'
if (canonicalUrl) {
  await mkdir('static', { recursive: true })
  const loc = canonicalUrl.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  await writeFile(
    sitemapPath,
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${loc}</loc></url>
</urlset>
`,
  )
  if (new URL(canonicalUrl).pathname === '/') {
    await writeFile(
      robotsPath,
      `User-agent: *
Allow: /

Sitemap: ${new URL('sitemap.xml', canonicalUrl).href}
`,
    )
  } else {
    await rm(robotsPath, { force: true })
  }
} else {
  await rm(sitemapPath, { force: true })
  await rm(robotsPath, { force: true })
}

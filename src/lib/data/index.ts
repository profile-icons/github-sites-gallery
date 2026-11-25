import type { GalleryMetadata, Site } from '#lib/types.ts'

const generatedMetadata = import.meta.glob<GalleryMetadata>('./metadata.json', {
  eager: true,
  import: 'default',
})
const generatedSites = import.meta.glob<readonly Site[]>('./sites.json', {
  eager: true,
  import: 'default',
})

export const metadata: GalleryMetadata = generatedMetadata['./metadata.json'] ?? {
  profile: { login: '', name: null, avatarUrl: '', profileUrl: '' },
  srcRepoUrl: null,
}
export const sites: readonly Site[] = generatedSites['./sites.json'] ?? []

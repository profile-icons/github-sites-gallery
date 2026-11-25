import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { GalleryMetadata, Lang, Profile, Site } from '../src/lib/types'
import { type AppConfig, loadConfig } from './lib/config'
import {
  type Account,
  GitHubAPI,
  type Repo,
  type RepoActivity,
  type RepoTraffic,
  type ResSite,
  repoOwner,
} from './lib/github'
import { dscrSiteUrl, latestDate, mapConcurr, screenshotName, stripSiteUrl } from './lib/site'

type PrequalifiedRepo = { repo: Repo; descriptionUrl: string | null }
type SiteResolution = { repo: Repo; site: ResSite | null }
type SiteCandidate = { repo: Repo; site: ResSite }

const SITES_OUTPUT: string = path.resolve('src/lib/data/sites.json')
const METADATA_OUTPUT: string = path.resolve('src/lib/data/metadata.json')

const config: AppConfig = await loadConfig()
const gh: GitHubAPI = new GitHubAPI(config)

try {
  await sync()
} finally {
  gh.meter.print()
}

async function sync(): Promise<void> {
  if (!config.logins.length) {
    console.log('No GitHub username could be determined; generating an empty gallery.')
    await Promise.all([
      writeJson(SITES_OUTPUT, []),
      writeJson(METADATA_OUTPUT, {
        profile: await buildProfile(new Map()),
        srcRepoUrl: config.srcRepoUrl,
      } satisfies GalleryMetadata),
    ])
    return
  }

  const { repos, accounts }: Awaited<ReturnType<GitHubAPI['collectRepos']>> = await gh.collectRepos(
    config.logins,
  )
  const profile: Profile = await buildProfile(accounts)
  console.log(`Header profile: ${profile.login}.`)
  const metadata: GalleryMetadata = {
    profile,
    srcRepoUrl: config.srcRepoUrl,
  }
  console.log(
    `Gallery source repository: ${config.srcRepoUrl ? config.srcRepoUrl : '(not detected)'}.`,
  )

  const prequal: PrequalifiedRepo[] = repos
    .map(
      (repo: Repo): PrequalifiedRepo => ({
        repo,
        descriptionUrl: dscrSiteUrl(repo.description || ''),
      }),
    )
    .filter(
      ({ repo, descriptionUrl }: PrequalifiedRepo): boolean | string | null =>
        repo.has_pages || descriptionUrl,
    )
  console.log(`Found ${prequal.length} repositories with GitHub Pages or site URL in description.`)
  const res: SiteResolution[] = await mapConcurr(
    prequal,
    5,
    async ({ repo, descriptionUrl }: PrequalifiedRepo): Promise<SiteResolution> => ({
      repo,
      site: await gh.resolveSite(repo, descriptionUrl),
    }),
  )

  const candidates: SiteCandidate[] = res.filter(
    (entry: SiteResolution): entry is { repo: Repo; site: NonNullable<typeof entry.site> } =>
      Boolean(entry.site),
  )

  const sites: Site[] = await mapConcurr(
    candidates,
    4,
    async ({ repo, site }: SiteCandidate): Promise<Site> => buildSite(repo, site),
  )
  sites.sort(
    (a: Site, b: Site): number =>
      b.stars - a.stars ||
      compareOptionalDates(b.activityAt, a.activityAt) ||
      a.fullName.localeCompare(b.fullName, undefined, { sensitivity: 'base', numeric: true }),
  )

  await Promise.all([writeJson(SITES_OUTPUT, sites), writeJson(METADATA_OUTPUT, metadata)])
  console.log(`Wrote ${sites.length} deployed sites to ${SITES_OUTPUT}.`)
}

async function buildSite(repo: Repo, deployed: ResSite): Promise<Site> {
  const owner: string = repoOwner(repo)
  const [langs, activity, traffic]: [Lang[], RepoActivity, RepoTraffic] = await Promise.all([
    gh.langs(repo),
    gh.activity(repo),
    gh.traffic(repo),
  ])

  return {
    name: repo.name,
    fullName: repo.full_name,
    description: stripSiteUrl(repo.description || ''),
    repoUrl: repo.html_url,
    siteUrl: deployed.siteUrl,
    isPrivate: Boolean(repo.private),
    isFork: Boolean(repo.fork),
    isTemplate: Boolean(repo.is_template),
    topics: [...(repo.topics || [])]
      .slice(0, 20)
      .sort((a: string, b: string): number => a.localeCompare(b)),
    languages: langs,
    stars: repo.stargazers_count ?? 0,
    forks: repo.forks_count ?? 0,
    contributors: activity.contributors,
    trafficViews: traffic.views,
    trafficClones: traffic.clones,
    createdAt: repo.created_at || null,
    activityAt: latestDate(repo.pushed_at, activity.latestReleaseAt, activity.latestIssueAt),
    screenshot: `screenshots/${screenshotName(owner, repo.name)}`,
  }
}

async function buildProfile(accounts: ReadonlyMap<string, Account>): Promise<Profile> {
  const login: string = config.primaryLogin || config.logins[0] || ''
  const account: Account | undefined =
    accounts.get(login.toLowerCase()) ?? (login ? await gh.account(login) : undefined)
  return {
    login: account?.login || login,
    name: account?.name || null,
    ...(account?.type === 'Organization'
      ? { type: 'Organization' as const }
      : account?.type === 'User'
        ? { type: 'Person' as const }
        : {}),
    avatarUrl: account?.avatar_url || (login ? `https://github.com/${login}.png?size=96` : ''),
    profileUrl: account?.html_url || (login ? `https://github.com/${login}` : 'https://github.com'),
  }
}

function compareOptionalDates(left: string | null, right: string | null): number {
  const leftTime: number = left ? Date.parse(left) : 0
  const rightTime: number = right ? Date.parse(right) : 0
  return leftTime - rightTime
}

async function writeJson(file: string, val: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, `${JSON.stringify(val, null, 2)}\n`)
}

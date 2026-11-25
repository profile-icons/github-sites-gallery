import { optionalString } from '#lib/seo.ts'
import type { Profile } from '#lib/types.ts'

export function readProfileUsername(value: unknown): string {
  const login = optionalString(value, 'profile')
  if (login && !/^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/iu.test(login)) {
    throw new Error('Expected "profile" to be a GitHub username, not a URL.')
  }
  return login
}

export function resolveProfile(login: string, fallback: Profile, name: string): Profile {
  if (!login) return fallback
  const sameAccount = login.toLowerCase() === fallback.login.toLowerCase()
  const profileUrl = `https://github.com/${login}`
  return {
    login,
    name,
    profileUrl,
    avatarUrl: `${profileUrl}.png`,
    ...(sameAccount && fallback.type ? { type: fallback.type } : {}),
  }
}

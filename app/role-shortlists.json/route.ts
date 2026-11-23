import {getAllTitleSuggestions} from '../data/titles'
import starters from '../../data/featured-starters.json'
import {programmeRoster} from '../../lib/tester/board-programme'
import {literaryChallenge} from '../../lib/tester/books'
import {roleKey, type RoleShortlists} from '../../lib/tester/suggestions'

export const dynamic = 'force-static'

// Build once so the browser and the Worker both use the same catalogue shortlists.
export function GET() {
  const index: RoleShortlists = {}
  for (const [slug, roles] of Object.entries(getAllTitleSuggestions())) {
    index[slug] = Object.fromEntries(Object.entries(roles).map(([name, actors]) => [roleKey(name), actors]))
  }
  const actors: Record<string, {name: string}> = starters.actors
  for (const [key, casts] of Object.entries(starters.slates)) {
    const roster = key.startsWith('free:') ? literaryChallenge(key.slice(5))
      : programmeRoster(key.startsWith('stunt:') ? key : 'stunt:' + key)
    if (!roster) continue
    const roles = index[key] ??= {}
    roster.roles.forEach((role, i) => {
      const names = casts.map(cast => actors[cast.picks[i]]?.name).filter(Boolean)
      const name = roleKey(role.name)
      roles[name] = [...new Set([...names, ...(roles[name] ?? [])])]
    })
  }
  return Response.json(index)
}

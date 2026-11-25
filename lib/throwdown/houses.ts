import starters from '../../data/featured-starters.json'
import {programmeRoster, weeklySource} from '../tester/board-programme'
import {literaryChallenge} from '../tester/books'
import {challengeActorIds} from '../tester/casting-pool'
import {fitsEditorialRole, reviewedPicks} from '../tester/editorial-casting'
import {houseCastId} from '../tester/house-cast-id'
import type {Catalogue, Challenge, TesterActor, TesterRole} from '../tester/model'

type Slate = {picks: string[]; pitch: string}
export type HouseCast = {id: string; picks: {role: string; actor: string; image: string}[]; pitch: string}
const slates: Record<string, Slate[]> = starters.slates
// Three old West Wing suggestions lack a confirmed Lorre credit.
const lorreAlternates: Record<string, string> = {
  '1:Josh Lyman': 'tmdb:208099', // Kunal Nayyar
  '2:Josh Lyman': 'tmdb:440306', // Adhir Kalyan
  '2:Donna Moss': 'tmdb:120831', // Annaleigh Ashford
}
const approaches = [
  {tags: ['understated', 'drama', 'quiet'], pitch: 'Play the biggest moments quietly. Let the audience catch what the characters are trying to hide.'},
  {tags: ['comedy', 'wit', 'warmth'], pitch: 'Let the humour come from how well these people know one another.'},
  {tags: ['intensity', 'menace', 'thriller'], pitch: 'Give every conversation the tension of a scene where somebody might walk out.'},
]

function startingIndex(key: string, size: number) {
  let value = 2166136261
  for (const ch of key) value = Math.imul(value ^ ch.charCodeAt(0), 16777619)
  return (value >>> 0) % size
}

function sourceFor(challenge: Challenge) {
  const key = challenge.id.startsWith('weekly:') ? weeklySource(challenge.id, new Date(challenge.id.slice(7) + 'T00:00:00Z')) : challenge.id
  if (!key || !Object.hasOwn(slates, key)) return
  const source = key.startsWith('free:') ? literaryChallenge(key.slice(5))
    : programmeRoster(key.startsWith('stunt:') ? key : 'stunt:' + key)
  if (!source) return
  return {slates: slates[key], positions: new Map(source.roles.map((role, i) => [role.name, i]))}
}

export function buildHouseCasts(challenge: Challenge, catalogue: Catalogue): HouseCast[] {
  const allowed = new Set(challengeActorIds(catalogue, challenge))
  const pool = catalogue.actors.filter(actor => allowed.has(actor.id))
  if (!pool.length || !challenge.roles.length) return []
  const byId = new Map(pool.map(a => [a.id, a]))
  const originals = new Map(catalogue.actors.map(a => [a.name, a]))
  const source = sourceFor(challenge)
  const identity = challenge.id === 'custom' ? JSON.stringify([challenge.title, challenge.season, challenge.roles.map(r => r.name)]) : challenge.id
  const usedForRole = new Map<string, Set<string>>()
  const signatures = new Set<string>()
  const casts: HouseCast[] = []

  for (const [slot, approach] of approaches.entries()) {
    const slate = source?.slates[slot]
    const assigned = new Map<string, TesterActor>()
    const taken = new Set<string>()
    function assign(role: TesterRole, actor: TesterActor) {
      assigned.set(role.id, actor)
      taken.add(actor.id)
    }

    // Reserve the reviewed choices before allocating replacements to other roles.
    if (slate && source) {
      for (const role of challenge.roles) {
        const index = source.positions.get(role.name)
        const alternate = challenge.id === 'stunt:the-west-wing' ? lorreAlternates[slot + ':' + role.name] : undefined
        const actor = index === undefined ? undefined : byId.get(alternate ?? slate.picks[index])
        if (actor && !taken.has(actor.id) && actor.name !== role.originalActor &&
          fitsEditorialRole(reviewedPicks(challenge.title, role.name), actor.name, actor.ethnicity)) assign(role, actor)
      }
    }
    const intact = assigned.size === challenge.roles.length && slate?.picks.length === assigned.size

    // Cast the constrained roles first so an unrestricted role cannot take the only eligible actor.
    const needs = challenge.roles.filter(role => !assigned.has(role.id)).map(role => {
      const original = originals.get(role.originalActor)
      const rule = reviewedPicks(challenge.title, role.name) ?? (/\bblack\b/i.test(original?.ethnicity ?? '') ? [] : undefined)
      return {role, original, rule}
    }).sort((a, b) => Number(!!b.rule) - Number(!!a.rule))

    for (const {role, original, rule} of needs) {
      const previous = usedForRole.get(role.id)
      const start = startingIndex(identity + '/' + slot + '/' + role.id, pool.length)
      const traits = new Set([...(original?.descriptionTags ?? []), ...role.description.toLowerCase().split(/\W+/)])
      let best: TesterActor | undefined, bestScore = -Infinity, candidates = 0
      for (let i = 0; i < pool.length; i++) {
        const actor = pool[(start + i) % pool.length]
        if (taken.has(actor.id) || actor.name === role.originalActor || !fitsEditorialRole(rule, actor.name, actor.ethnicity)) continue
        const tags = actor.descriptionTags ?? []
        const score = tags.filter(tag => traits.has(tag)).length * 3 + tags.filter(tag => approach.tags.includes(tag)).length +
          Number(!!actor.image) - (previous?.has(actor.id) ? 100 : 0)
        if (score > bestScore) { best = actor; bestScore = score }
        if (++candidates >= 96 && bestScore >= 0) break
      }
      if (best) assign(role, best)
    }
    const picks = challenge.roles.flatMap(role => {
      const actor = assigned.get(role.id)
      return actor ? [{role: role.name, actor: actor.name, image: actor.image}] : []
    })
    const signature = JSON.stringify(picks.map(p => [p.role, p.actor]))
    if (!picks.length || signatures.has(signature)) continue
    signatures.add(signature)
    for (const [roleId, actor] of assigned) {
      const previous = usedForRole.get(roleId) ?? new Set<string>()
      previous.add(actor.id)
      usedForRole.set(roleId, previous)
    }
    casts.push({id: houseCastId('throwdown:' + identity, slot), picks, pitch: intact && slate ? slate.pitch : approach.pitch})
  }
  return casts
}

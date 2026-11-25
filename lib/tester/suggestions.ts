import {fitsEditorialRole, reviewedPicks} from './editorial-casting'
import {performanceStyles} from './description-search'
import type {Challenge, TesterActor, TesterRole} from './model'

// A stable shuffle keeps the grid still while typing, casting or loading more.
// Change the seed on entry; give each role its own mix. Never mutate the catalogue.
export function shuffleSuggestions<T>(items:readonly T[],seed:number):T[]{
 const result=[...items];let state=seed>>>0
 function random(){state+=0x6D2B79F5;let n=state;n=Math.imul(n^(n>>>15),n|1);n^=n+Math.imul(n^(n>>>7),n|61);return ((n^(n>>>14))>>>0)/4294967296}
 for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]]}
 return result
}


export type RoleShortlists = Record<string, Record<string, string[]>>
export const roleKey = (value:string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().replace(/['’.]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')

const snlPicks: Record<string,string[]> = {
  'walter-white': ['Bill Hader','Will Forte','Adam Sandler','Bill Murray'],
  'jesse-pinkman': ['Pete Davidson','Andy Samberg','Jay Pharoah','Kyle Mooney', 'Chris Redd'],
  'skyler-white': ['Julia Louis-Dreyfus','Kristen Wiig','Tina Fey','Maya Rudolph','Amy Poehler'],
}

// Use only performance traits. A character's name alone does not describe a performance.
const styleForTag = new Map(Object.entries(performanceStyles).flatMap(([style, tags]) =>
  tags.map(tag => [tag, style] as const)))

export function suggestForRole(
  mix: readonly TesterActor[], challenge: Challenge, role: TesterRole, picks: readonly string[],
  shortlists: RoleShortlists | null, original?: TesterActor,
) {
  const roleName = roleKey(role.name)
  const title = roleKey(challenge.title)
  const sources = challenge.id === 'custom' ? [] : [
    ...(challenge.id === 'breaking-bad-three-v1' ? snlPicks[roleName] ?? [] : []),
    ...[challenge.id, challenge.id.replace(/^(free|stunt):/, ''), title]
      .flatMap(key => shortlists?.[key]?.[roleName] ?? []),
  ]
  const reviewed = challenge.id === 'custom' ? undefined : reviewedPicks(challenge.title, role.name)
  const listed = new Set([...sources, ...(reviewed ?? [])].map(roleKey))
  const roleStyles = new Set((role.description.toLowerCase().match(/[a-z]+(?:-[a-z]+)*/g) ?? [])
    .map(word => styleForTag.get(word)).filter(Boolean))
  const originalStyles = new Set(original?.descriptionTags?.map(tag => styleForTag.get(tag)).filter(Boolean))
  const unavailable = new Set(picks)
  const originalName = roleKey(role.originalActor)
  const matches = []
  for (const actor of mix) {
    if (unavailable.has(actor.id) || roleKey(actor.name) === originalName) continue
    if (!fitsEditorialRole(reviewed, actor.name, actor.ethnicity)) continue
    const curated = listed.has(roleKey(actor.name))
    const styles = new Set(actor.descriptionTags?.map(tag => styleForTag.get(tag)).filter(Boolean))
    const direct = [...styles].filter(style => roleStyles.has(style))
    const similar = [...styles].filter(style => originalStyles.has(style))
    if (!curated && !direct.length && similar.length < 2) continue
    const score = (curated ? 100 : 0) + direct.length * 4 + similar.length
    const reason = direct.length ? 'Performance style: ' + direct.join(', ')
      : curated ? actor.knownFor?.split(';')[0] || 'Suggested for ' + role.name : 'Similar performance style: ' + similar.slice(0,2).join(', ')
    matches.push({actor, score, reason})
  }
  // Ties retain the provided mix order, including on an explicit reshuffle.
  return matches.sort((a,b) => b.score - a.score).slice(0,5)
}

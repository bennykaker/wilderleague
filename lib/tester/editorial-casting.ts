import type {CastSnapshot} from './model'

// Review the character in the source material. An original performer's background
// alone can't establish a character's identity (for example, Worf is Klingon).
// Named picks also cover gaps in the catalogue's actor background field.
const blackCharacterPicks: Record<string, Record<string, string[]>> = {
  '30 Rock': {
    'Tracy Jordan': ['D.L. Hughley', 'Dulé Hill', 'Yahya Abdul-Mateen II', 'Sam Richardson', 'Donald Glover', 'Keegan-Michael Key'],
  },
  'The Good Place': {
    'Chidi Anagonye': ['Sterling K. Brown', 'Richard Ayoade', 'Sam Richardson'],
  },
  'The Wire': {
    'Stringer Bell': ['Sterling K. Brown', 'Chiwetel Ejiofor', 'Mahershala Ali'],
    'Omar Little': ['Aldis Hodge', 'Daniel Kaluuya', 'Michael B. Jordan'],
    'Bunk Moreland': ['Craig Robinson', 'Laurence Fishburne', 'Colman Domingo'],
    'Lester Freamon': ['Jeffrey Wright', 'Denzel Washington', 'Giancarlo Esposito'],
    'Cedric Daniels': ['Forest Whitaker', 'Sterling K. Brown', 'Courtney B. Vance'],
    'Kima Greggs': ['Regina King', 'Jurnee Smollett', 'Teyonah Parris'],
    'Bubbles': ['LaKeith Stanfield', 'Brian Tyree Henry', 'Colman Domingo'],
  },
  'Star Trek: The Next Generation': {
    'Geordi La Forge': ['John Boyega', 'Daniel Kaluuya', 'Donald Glover'],
  },
  'The West Wing': {'Charlie Young': ['Tyler James Williams', 'Justice Smith', 'Caleb McLaughlin']},
  'The Matrix': {
    Morpheus: ['Denzel Washington', 'Idris Elba', 'Mahershala Ali'],
    Oracle: ['Alfre Woodard', 'Viola Davis', 'Regina King'],
    Tank: ['Anthony Mackie', 'John Boyega', 'Winston Duke'],
    Dozer: ['Winston Duke', 'Brian Tyree Henry', 'Mike Colter'],
  },
  'Pulp Fiction': {
    'Jules Winnfield': ['Sterling K. Brown', 'Giancarlo Esposito', 'David Oyelowo'],
    'Marsellus Wallace': ['Winston Duke', 'Idris Elba', 'Delroy Lindo'],
  },
  'The Hunger Games': {Rue: ['Leah Sava Jeffries', 'Demi Singleton'], Thresh: ['Caleb McLaughlin', 'Micheal Ward']},
}

const byTitle = new Map(Object.entries(blackCharacterPicks).flatMap(([title, roles]) => [
  [title, roles] as const, [title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), roles] as const,
]))

export function reviewedPicks(title: string, role: string): readonly string[] | undefined {
  const roles = byTitle.get(title) ?? byTitle.get(title.toLowerCase())
  return roles && Object.hasOwn(roles, role) ? roles[role] : undefined
}

export function fitsEditorialRole(picks: readonly string[] | undefined, name: string, background?: string) {
  return !picks || picks.includes(name) || /\bblack\b/i.test(background ?? '')
}

export function fitsEditorialCast({challenge, actors}: CastSnapshot) {
  return challenge.roles.every((role, i) => {
    const actor = actors[i]
    return actor && fitsEditorialRole(reviewedPicks(challenge.title, role.name), actor.name, actor.ethnicity)
  })
}

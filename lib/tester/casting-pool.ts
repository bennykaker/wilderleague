import credits from '../../data/house-casting-credits.json'
import type {Catalogue,Challenge,TesterActor} from './model'

const creatorPools = new Map(Object.entries(credits).map(([pool,works])=>[
  pool, {
    byActor:new Map(Object.entries(works).flatMap(([title,cast])=>Object.keys(cast).map(id=>[id,title] as const))),
    titles:new Set(Object.keys(works)),
  }
]))

export function starterCreatorIds(actors:TesterActor[],pool:string) {
  const confirmed=creatorPools.get(pool)?.byActor
  return actors.filter(actor=>confirmed?.has(actor.id)).map(actor=>actor.id)
}

export function qualifyingCredit(pool:string, actor:TesterActor) {
  if (pool==='snl') return 'Saturday Night Live'
  if (pool==='british') return actor.nationality
  const works=creatorPools.get(pool)
  if (!works) return
  return works.byActor.get(actor.id) || actor.knownFor.split(';').map(title=>title.trim()).find(title=>works.titles.has(title))
}

function creditedIds(cat:Catalogue, pool:string, ids:string[]) {
  if (!creatorPools.has(pool)) return ids
  const members=new Set(ids)
  return cat.actors.filter(actor=>members.has(actor.id) && qualifyingCredit(pool,actor)).map(actor=>actor.id)
}

export function challengeActorIds(cat:Catalogue, challenge:Challenge):string[] {
  if (challenge.pool==='all') return cat.actors.map(actor=>actor.id)
  const ids=cat.pools[challenge.poolSourceId || challenge.id] || []
  return creditedIds(cat,challenge.pool,ids)
}

// The bundled directory and older cached directories can still contain legacy universe tags.
export function creditedDirectory(cat:Catalogue):Catalogue {
  const pools={...cat.pools}
  for (const [id,pool] of Object.entries({
    'mad-men-chuck-lorre':'LorreVerse','lorre-gladiator':'LorreVerse','sorkin-pulp-fiction':'SorkVerse',
  })) {
    if (pools[id]) pools[id]=creditedIds(cat,pool,pools[id])
  }
  return {...cat,pools}
}

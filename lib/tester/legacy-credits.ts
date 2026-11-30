import {getRolesForTitle} from '../../app/data/titles'
import type {Pick as CastPick} from '../throwdown/model'

type Saved={title_slug:string;selections:Record<string,string>}

// Older casts store character and actor names only. Resolve credits against that title.
export async function withLegacyCredits<T extends Saved>(casts:T[]){
  const slugs=[...new Set(casts.map(c=>c.title_slug))]
  const rosters=new Map(await Promise.all(slugs.map(async slug=>[slug,await getRolesForTitle(slug)] as const)))
  return casts.map(cast=>{
    const roster=rosters.get(cast.title_slug)??[]
    const credits:CastPick[]=Object.entries(cast.selections).map(([role,actor])=>{
      const original=roster.find(r=>r.role_name.trim().toLowerCase()===role.trim().toLowerCase())
      return {role,actor,image:'',originalActor:original?.original_actor||'',originalImage:original?.original_actor_image||''}
    })
    return {...cast,credits}
  })
}

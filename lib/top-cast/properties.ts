import {getCloudflareContext} from '@opennextjs/cloudflare'
import {unstable_cache} from 'next/cache'
import {starterCatalogue} from '../tester/starter-catalogue'
import {createServiceClient} from '../supabase/service'
import {getCastingDirectory} from '../tester/catalogue'
import {programmeRoster, weeklyReboot, pastReboots, houseId} from '../tester/board-programme'
import {featuredSpecs,fetchLibraryChallenge} from '../tester/library'
import {coreRosters} from '../tester/challenges'
import {roleKey,suggestForRole,type RoleShortlists} from '../tester/suggestions'
import {reviewedPicks,fitsEditorialRole} from '../tester/editorial-casting'
import type {TesterActor,TesterRole} from '../tester/model'
import {completeOpeningLineup} from './opening-lineup'
import {hearMeOut} from './hear-me-out'
import type {Pick,Property} from './model'

const compact=(a:TesterActor):Pick=>({id:a.id,name:a.name,image:a.image})
export function allowedActor(title:string,role:TesterRole,actor:TesterActor,original?:TesterActor) {
  const criteria=reviewedPicks(title,role.name) ?? (/\bblack\b/i.test(original?.ethnicity??'')?[]:undefined)
  return roleKey(role.originalActor)!==roleKey(actor.name) && fitsEditorialRole(criteria,actor.name,actor.ethnicity)
}

async function readShortlists():Promise<RoleShortlists>{
  if(process.env.WL_CLOUDFLARE==='1'){
    const response=await getCloudflareContext().env.ASSETS!.fetch('https://assets.local/role-shortlists.json')
    if(!response.ok)throw Error('Could not load the role shortlists.')
    return response.json()
  }
  const {GET}=await import('../../app/role-shortlists.json/route')
  return GET().json()
}

async function publishedPicks(ids:string[]) {
  const client=createServiceClient()
  const result:{user_id:string; roles:{name:string}[]; actors:{id:string}[]}[]=[]
  type Row=typeof result[number]
  for(let from=0;;from+=200){
    const {data,error}=await client.from('wl_beta_casts').select('user_id,roles:snapshot->challenge->roles,actors:snapshot->actors')
      .eq('published',true).in('challenge_id',ids).order('id').range(from,from+199)
    if(error)throw Error('Could not read published casts.')
    result.push(...data as unknown as Row[])
    if(data.length<200)return result
  }
}
function characterKey(slug:string,name:string){
  const key=roleKey(name)
  if(slug==='the-west-wing'){
    if(['josiah-jed-bartlet','josiah-bartlet'].includes(key))return 'president-josiah-bartlet'
    if(key==='matthew-santos')return 'matt-santos'
  }
  if(slug==='waiting-for-godot'&&key==='a-boy')return 'boy'
  return key
}

export async function topRoster(slug:string){
  const programme=programmeRoster('stunt:'+slug)
  const roster=await fetchLibraryChallenge(slug,Infinity).catch((error:Error)=>{
    if(programme)return programme
    throw error
  })
  // Some challenge ensembles include leads that the main catalogue roster omits.
  const ordered=[...(programme?.roles??[]),...roster.roles]
  const seen=new Set<string>()
  const roles=ordered.filter(role=>{
    const key=characterKey(slug,role.name)
    if(!key||['production-not-found','unknown','n-a','not-found'].includes(key)||seen.has(key))return false
    seen.add(key);return true
  })
  return {...roster,roles}
}

async function buildProperty(slug:string):Promise<Property> {
  const roster=await topRoster(slug)
  const bookKeys=roster.literary?.books?.map(b=>'free:'+b.slug)??[]
  const ids=['free:'+slug,'stunt:'+slug,...bookKeys,...featuredSpecs.filter(s=>s.slug===slug).map(s=>s.id),
    ...coreRosters.filter(c=>c.title===roster.title).map(c=>c.id),
    ...[weeklyReboot(),...pastReboots()].filter(w=>w.slug===slug).map(w=>w.id)]
  const [directory,shortlists,casts]=await Promise.all([getCastingDirectory(),readShortlists(),publishedPicks(ids)])
  const byId=new Map(directory.actors.map(a=>[a.id,a]))
  const byName=new Map(directory.actors.map(a=>[roleKey(a.name),a]))
  const members=new Map<string,Map<string,Set<string>>>(),house=new Map<string,Set<string>>()
  for(const {user_id,roles,actors} of casts){
    roles.forEach((role,i)=>{
      const id=characterKey(slug,role.name),actor=actors[i]
      if(!actor)return
      if(user_id===houseId){
        const picks=house.get(id)??new Set<string>()
        picks.add(actor.id);house.set(id,picks)
      }else{
        const picks=members.get(id)??new Map<string,Set<string>>()
        const people=picks.get(actor.id)??new Set()
        people.add(user_id);picks.set(actor.id,people);members.set(id,picks)
      }
    })
  }
  const fallback=starterCatalogue.actors.flatMap(a=>byId.get(a.id)??[])
  const roles=roster.roles.map(role=>{
    const id=characterKey(slug,role.name)
    const counts=members.get(id)??new Map<string,Set<string>>()
    const popular=[...counts.keys()].sort((a,b)=>counts.get(b)!.size-counts.get(a)!.size || a.localeCompare(b))
    const names=[...(reviewedPicks(roster.title,role.name)??[]),...(shortlists[slug]?.[id]??[]),...(shortlists['free:'+slug]?.[id]??[]),...bookKeys.flatMap(key=>shortlists[key]?.[id]??[]),
      ...(hearMeOut.find(c=>c.slug===slug)?.picks.filter(p=>characterKey(slug,p.role)===id).map(p=>p.name)??[])]
    const original=byName.get(roleKey(role.originalActor))
    const ordered=new Set([...popular,...names.flatMap(n=>byName.get(roleKey(n))?.id??[]),...(house.get(id)??[])])
    const choices=[...ordered].flatMap(key=>{
      const actor=byId.get(key)
      return actor&&allowedActor(roster.title,role,actor,original)?[compact(actor)]:[]
    })
    if(choices.length<2 && (role.description || original?.descriptionTags?.length)){
      const matches=suggestForRole(fallback,roster,role,choices.map(p=>p.id),null,original)
      for(const {actor} of matches)if(allowedActor(roster.title,role,actor,original))choices.push(compact(actor))
    }
    return {id,name:role.name,choices}
  })
  const source=new Map(roster.roles.map(role=>[characterKey(slug,role.name),role]))
  return {slug,title:roster.title,roles:completeOpeningLineup(slug,roster.title,roles,source,directory.actors)}
}
const localProperty=unstable_cache(buildProperty,['top-cast-property-v2'],{revalidate:60})
export async function getProperty(slug:string):Promise<Property>{
  if(process.env.WL_CLOUDFLARE!=='1')return localProperty(slug)
  // Cache only public candidate lists. Votes and viewer identity always come from live storage.
  const cache=await caches.open('top-cast-candidates-v2')
  const key=new Request('https://www.wilderleague.com/__worker-cache/top-cast/'+slug)
  const hit=await cache.match(key)
  if(hit)return hit.json() as Promise<Property>
  const property=await buildProperty(slug)
  await cache.put(key,Response.json(property,{headers:{'Cache-Control':'public, max-age=60'}}))
  return property
}

export async function nomination(slug:string,roleId:string,actorId:string) {
  const [roster,directory]=await Promise.all([topRoster(slug),getCastingDirectory()])
  const role=roster.roles.find(r=>characterKey(slug,r.name)===roleId)
  const actor=directory.actors.find(a=>a.id===actorId)
  const original=role&&directory.actors.find(a=>roleKey(a.name)===roleKey(role.originalActor))
  return role&&actor&&allowedActor(roster.title,role,actor,original)?compact(actor):null
}

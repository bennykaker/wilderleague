import {createServiceClient} from '../supabase/service'
import type {LibraryTitle,Challenge,TesterRole} from './model'
import {literaryChallenge,mergeLibrary} from './books'
import {programmeRoster,weeklySource} from './board-programme'
import {unstable_cache} from 'next/cache'
export type {LibraryTitle} from './model'
export const featuredSpecs=[
 {id:'snl-brooklyn-99',slug:'brooklyn-nine-nine',pool:'snl',rule:'SNL cast members only.'},
 {id:'snl-good-place',slug:'the-good-place',pool:'snl',rule:'SNL cast members only.'},
 {id:'snl-fellowship',slug:'lotr-fellowship-of-the-ring',pool:'snl',rule:'SNL cast members only.'},
 {id:'lorre-gladiator',slug:'gladiator',pool:'LorreVerse',rule:'Actors tagged in the catalogue’s Chuck Lorre ensemble.'},
 {id:'sorkin-pulp-fiction',slug:'pulp-fiction',pool:'SorkVerse',rule:'Actors tagged in the catalogue’s Aaron Sorkin ensemble.'},
 {id:'gilligan-star-trek',slug:'star-trek-tng',pool:'BreakingBadVerse',rule:'Actors from the catalogue’s Breaking Bad and Better Call Saul ensemble.'},
 {id:'who-star-wars',slug:'star-wars-a-new-hope',pool:'WhoVerse',rule:'Actors tagged in the catalogue’s Doctor Who ensemble.'},
 {id:'whedon-saul',slug:'better-call-saul',pool:'WhedonVerse',rule:'Actors tagged in the catalogue’s Whedon ensemble.'},
 {id:'tolkien-andor',slug:'andor',pool:'TolkienVerse',rule:'Actors tagged in the catalogue’s Tolkien adaptations.'},
]
export function rebootSlug(slug:string){
 if(slug.startsWith('stunt:'))return slug.slice(6)
 if(slug.startsWith('weekly:'))return weeklySource(slug)??slug
 const legacy:Record<string,string>={'breaking-bad-three-v1':'breaking-bad','mad-men-british-s1-v1':'mad-men','mad-men-chuck-lorre':'mad-men','west-wing-s4-v1':'the-west-wing'}
 return (Object.hasOwn(legacy,slug)?legacy[slug]:null)??featuredSpecs.find(s=>s.id===slug)?.slug??slug
}
export async function fetchLibraryTitles():Promise<LibraryTitle[]>{
 const db=createServiceClient(),titles:LibraryTitle[]=[]
 for(let from=0;;from+=1000){const {data,error}=await db.from('titles').select('slug,title,type,year').order('title').range(from,from+999);if(error)throw new Error('Could not load titles.');titles.push(...data);if(data.length<1000)break}
 return titles
}
const getTitles=unstable_cache(fetchLibraryTitles,['tester-title-list-v1'],{revalidate:3600})
export async function getLibraryIndex(cached=true) {
 return mergeLibrary(await (cached?getTitles:fetchLibraryTitles)())
}
export async function fetchLibraryChallenge(slug:string,roleLimit=30):Promise<Challenge>{
 if(!/^[a-z0-9-]{1,150}$/.test(slug))throw new Error('Unknown title.')
 const literary=literaryChallenge(slug)
 if(literary)return literary
 const db=createServiceClient()
 const [title,roles]=await Promise.all([db.from('titles').select('slug,title,type,year').eq('slug',slug).single(),db.from('roles').select('role_name,original_actor,original_actor_image,role_description,display_order,tier').eq('title_slug',slug).order('display_order')])
 if(title.error||roles.error||!roles.data?.length)throw new Error('This title has no casting roles yet. Use “Add your own title” to enter them.')
 const screen=['tv','film','movie'].includes(title.data.type)
 const seen=new Set<string>()
 const mapped:TesterRole[]=roles.data.flatMap((r,i)=>{
   if(screen&&!['first_lead','second_lead','third_lead','lead','main','principal','1'].includes(String(r.tier).toLowerCase()))return []
   const name=r.role_name.trim().toLowerCase()
   if(!name||seen.has(name))return []
   seen.add(name)
   // Keep original role IDs for old drafts and casts even when a supporting role is skipped.
   return [{id:'r'+(i+1),name:r.role_name,originalActor:r.original_actor||'',originalImage:r.original_actor_image||'',description:r.role_description||''}]
 })
 const roster=mapped.length?mapped:(screen?programmeRoster('stunt:'+slug)?.roles:undefined)
 if(!roster?.length)throw new Error('This title has no main roles listed yet.')
 return{id:'free:'+slug,title:title.data.title,libraryType:title.data.type,season:screen?'Main cast':title.data.type==='book'?'Book · catalogue characters':'Catalogue ensemble',rule:'Reboot casting with living actors today. All genders welcome for every role. Use each actor once.',pool:'all',source:'',roles:roster.slice(0,roleLimit)}
}
export {customChallenge,withChallenge} from './library-client'

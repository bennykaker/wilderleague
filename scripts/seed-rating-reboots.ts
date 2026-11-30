// Dry-run by default. --apply adds the same labelled House lineups on each run.
import starters from '../data/featured-starters.json'
import {houseId,programmeRoster} from '../lib/tester/board-programme'
import {fitsEditorialCast} from '../lib/tester/editorial-casting'
import {houseCastId} from '../lib/tester/house-cast-id'
import {fetchLibraryChallenge} from '../lib/tester/library'
import {isLaunchRoster} from '../lib/tester/launch-casting'
import type {CastSnapshot,TesterActor} from '../lib/tester/model'
import {createServiceClient} from '../lib/supabase/service'

const tv=['cheers','30-rock','mad-men','the-west-wing'] as const
const movies={
  'jurassic-park':[
    {Grant:'Oscar Isaac',Ellie:'Carrie Coon',Malcolm:'Donald Glover',Hammond:'Stephen Fry'},
    {Grant:'Sterling K. Brown',Ellie:'Rosamund Pike',Malcolm:'Bill Hader',Hammond:'John Lithgow'},
  ],
  'the-matrix':[
    {Neo:'Dev Patel',Trinity:'Rebecca Ferguson',Morpheus:'Mahershala Ali','Agent Smith':'Giancarlo Esposito',Oracle:'Regina King'},
    {Neo:'John Boyega',Trinity:'Gugu Mbatha-Raw',Morpheus:'Denzel Washington','Agent Smith':'Cillian Murphy',Oracle:'Viola Davis'},
  ],
} as const
const actors:Record<string,TesterActor>=starters.actors
const byName=new Map(Object.values(actors).map(actor=>[actor.name,actor.id]))
type Slate={roles:Map<string,string>;pitch:string}
async function seed(){
  const db=createServiceClient()
  const rows=[]
  for(const slug of [...tv,...Object.keys(movies)]){
    const roster=await fetchLibraryChallenge(slug)
    if(!isLaunchRoster(roster)||!['tv','movie','film'].includes(roster.libraryType??''))throw Error('Invalid screen roster for '+slug)
    const slates:Slate[]=[]
    if(Object.hasOwn(movies,slug)){
      for(const picks of movies[slug as keyof typeof movies]){
        const roles=new Map<string,string>()
        for(const [role,name] of Object.entries(picks)){
          const id=byName.get(name)
          if(!id||!roster.roles.some(r=>r.name===role))throw Error('Check '+slug+' / '+role+' / '+name)
          roles.set(role,id)
        }
        slates.push({roles,pitch:''})
      }
    }else{
      const original=programmeRoster('stunt:'+slug)!
      for(const slate of starters.slates[slug as typeof tv[number]]){
        slates.push({roles:new Map(original.roles.map((role,i)=>[role.name,slate.picks[i]])),pitch:slate.pitch})
      }
    }
    for(const [slot,slate] of slates.entries()){
      const roles=roster.roles.filter(role=>slate.roles.has(role.name))
      const picks=roles.map(role=>actors[slate.roles.get(role.name)!])
      const snapshot:CastSnapshot={challenge:{...roster,roles},actors:picks,pitch:roles.length===slate.roles.size?slate.pitch:'',
        ...(roles.length!==roster.roles.length?{rosterRoles:roster.roles}:{})}
      if(roles.length<2||new Set(picks.map(actor=>actor.id)).size!==roles.length||!fitsEditorialCast(snapshot))throw Error('Check House cast '+slug+' / '+slot)
      rows.push({id:houseCastId('rating-reboot:'+slug,slot),user_id:houseId,challenge_id:roster.id,
        published:true,fingerprint:'rating-reboot-v1-'+slot,snapshot})
    }
    console.log(roster.title,slates.length)
  }
  if(!process.argv.includes('--apply'))return
  if(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL??'').hostname!=='ooqaylkombbinowzqmaj.supabase.co')throw Error('Check the Wilder League database binding.')
  const {error}=await db.from('wl_beta_casts').upsert(rows,{onConflict:'id',ignoreDuplicates:true})
  if(error)throw Error('Could not publish House casts: '+error.code)
  const result=await db.from('wl_beta_casts').select('id').eq('user_id',houseId).eq('published',true).in('id',rows.map(r=>r.id))
  if(result.error||result.data.length!==rows.length)throw Error('Could not verify all House casts.')
  console.log('Verified '+rows.length+' public House casts.')
}
seed().catch(e=>{console.error(e.message);process.exitCode=1})

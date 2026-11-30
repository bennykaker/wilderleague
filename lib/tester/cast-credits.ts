import originalPhotos from '../../data/actor-portraits/originals.json'
import type {CastSnapshot,TesterRole} from './model'
import type {Pick as CastPick} from '../throwdown/model'

const cataloguePortraits:Record<string,string>=originalPhotos
export function originalPortrait(name:string){
  return Object.hasOwn(cataloguePortraits,name)?cataloguePortraits[name]:''
}

export function castCredit(role:TesterRole,actor:{name:string;image?:string}):CastPick{
  return {role:role.name,actor:actor.name,image:actor.image||'',
    ...(role.originalActor?{originalActor:role.originalActor,originalImage:role.originalImage||originalPortrait(role.originalActor)}:{})}
}

export function castCredits(snapshot:CastSnapshot){
  return snapshot.challenge.roles.flatMap((role,index)=>{
    const actor=snapshot.actors[index]
    if(!actor)return []
    const full=snapshot.rosterRoles?.find(r=>r.id===role.id&&r.name===role.name)
    const originalActor=role.originalActor||full?.originalActor||''
    const originalImage=role.originalImage||(full?.originalActor===originalActor?full?.originalImage:undefined)
    return [castCredit({...role,originalActor,originalImage},actor)]
  })
}

// Old custom casts can use a different role order or only fill part of a roster.
export function comparisonRows(left:CastPick[],right:CastPick[]){
  const rows=new Map<string,{role:string;original?:CastPick;picks:[CastPick|null,CastPick|null]}>()
  for(const [i,column] of [left,right].entries()){
    for(const pick of column){
      const key=pick.role.normalize('NFKC').toLowerCase().trim()
      const row=rows.get(key)??{role:pick.role,picks:[null,null],original:undefined}
      row.picks[i]=pick
      if(pick.originalActor&&(!row.original||(!row.original.originalImage&&pick.originalImage)))row.original=pick
      rows.set(key,row)
    }
  }
  return [...rows.values()]
}

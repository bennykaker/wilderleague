import type {TesterActor,TesterRole} from '../tester/model'
import {fitsEditorialRole,reviewedPicks} from '../tester/editorial-casting'
import type {Role} from './model'

function seed(text:string) {
  let value=2166136261
  for(const ch of text)value=Math.imul(value^ch.charCodeAt(0),16777619)
  return value>>>0
}

// Fill only the gaps left by published casts and shortlists. Reserve their leads
// and understudies before picking anyone for a role without a submission.
export function completeOpeningLineup(slug:string,title:string,roles:Role[],source:Map<string,TesterRole>,actors:TesterActor[]) {
  const used=new Set<string>(),leads=new Map<string,string>()
  for(const role of roles){
    const lead=role.choices.find(a=>!used.has(a.id))
    if(lead){leads.set(role.id,lead.id);used.add(lead.id)}
  }
  const reserved=new Set(used)
  for(const role of roles){
    const spare=role.choices.find(a=>!reserved.has(a.id))
    if(spare)reserved.add(spare.id)
  }
  const pool=actors.filter(a=>a.image&&a.knownFor)
  const originals=new Map(actors.map(a=>[a.name,a]))
  const year=new Date().getUTCFullYear()
  for(const role of roles){
    const hasLead=leads.has(role.id)
    const spareCount=role.choices.filter(a=>!used.has(a.id)).length
    const needed=(hasLead?0:1)+Math.max(0,2-spareCount)
    if(!needed||!pool.length)continue
    const detail=source.get(role.id)!,original=originals.get(detail.originalActor)
    const rule=reviewedPicks(title,detail.name)??(/\bblack\b/i.test(original?.ethnicity??'')?[]:undefined)
    const tags=new Set([...(original?.descriptionTags??[]),...detail.description.toLowerCase().split(/\W+/)])
    const young=/^(a )?(boy|girl|child)$|^young /i.test(role.name)||/\b(teenager|schoolgirl|schoolboy|twelve-year-old)\b/i.test(detail.description)
    const start=seed(slug+'/'+role.id)%pool.length
    const already=new Set(role.choices.map(p=>p.id))
    const candidates:{actor:TesterActor;match:number}[]=[]
    for(let i=0;i<pool.length&&candidates.length<150;i++){
      const actor=pool[(start+i)%pool.length]
      if(reserved.has(actor.id)||already.has(actor.id)||actor.name===detail.originalActor||!fitsEditorialRole(rule,actor.name,actor.ethnicity))continue
      let match=(actor.descriptionTags??[]).filter(tag=>tags.has(tag)).length
      if(young&&actor.birthYear)match-=Math.abs(year-actor.birthYear-17)/2
      candidates.push({actor,match})
    }
    candidates.sort((a,b)=>b.match-a.match)
    for(const {actor} of candidates.slice(0,needed)){
      role.choices.push({id:actor.id,name:actor.name,image:actor.image})
      reserved.add(actor.id)
      if(!leads.has(role.id)){leads.set(role.id,actor.id);used.add(actor.id)}
    }
  }
  return roles
}

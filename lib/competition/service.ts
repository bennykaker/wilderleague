import {houseId} from '../tester/board-programme'
import {challengeActorIds} from '../tester/casting-pool'
import {fitsEditorialCast} from '../tester/editorial-casting'
import type {HostedStore} from '../tester/hosted-store'
import type {Catalogue,CastRecord} from '../tester/model'
import {StoreError,trophyCast,type TesterStore} from '../tester/store'
import {throwdown} from '../throwdown/storage'
import {pairKey,type BallotAction,type Candidate,type Card,type MatchPage,type Room,type RoomRow} from './model'

type Store=TesterStore|HostedStore
const ballot=(action:BallotAction)=>throwdown({kind:'ratings',action})
const castId=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i
function group(c:Candidate){
  return c.challenge==='custom'?JSON.stringify([c.challenge,c.title.trim().toLowerCase(),c.season.trim().toLowerCase()]):c.challenge
}
function shuffled<T>(items:T[]){
  const result=items.slice()
  for(let i=result.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    const previous=result[i]
    result[i]=result[j]
    result[j]=previous
  }
  return result
}
function* pairs(candidates:Candidate[],seen:Set<string>){
  const groups=new Map<string,Candidate[]>()
  for(const cast of shuffled(candidates)){
    const id=group(cast)
    if(!groups.has(id))groups.set(id,[])
    groups.get(id)!.push(cast)
  }
  // Member casts get first look. House lineups fill out thin fields.
  const fields=shuffled([...groups.values()]).map(field=>({
    entries:field.filter(c=>c.owner!==houseId),houses:field.filter(c=>c.owner===houseId)
  }))
  for(const kind of ['members','mixed','houses'] as const){
    for(const {entries,houses} of fields){
      const left=kind==='houses'?houses:entries, right=kind==='members'?entries:houses
      for(let i=0;i<left.length;i++){
        for(let j=left===right?i+1:0;j<right.length;j++){
          const a=left[i],b=right[j]
          if(a.owner===b.owner&&a.owner!==houseId || seen.has(pairKey(a.id,b.id)))continue
          yield (Math.random()<0.5?[a,b]:[b,a]) as [Candidate,Candidate]
        }
      }
    }
  }
}
function card(c:CastRecord):Card {
  const {picks,pitch}=trophyCast(c.id,c.challengeId,c.createdAt,true,c.snapshot)
  return {id:c.id,name:c.ownerId===houseId?'House cast':c.username,house:c.ownerId===houseId,picks,pitch}
}
export async function openMatch(store:Store,member:string,guest:string,directory:()=>Promise<Catalogue>):Promise<MatchPage>{
  const [entries,history]=await Promise.all([store.competitionCandidates(),member?ballot({type:'history',member}):{seen:[]}])
  const cache=new Map<string,Promise<CastRecord|null>>()
  let catalogue:Promise<Catalogue>|undefined
  function read(id:string){
    if(!cache.has(id))cache.set(id,(async()=>{
      const cast=await store.cast(id)
      if(!cast?.published||cast.ownerId===member||cast.ownerId===guest||!cast.snapshot.actors.length)return null
      if(cast.ownerId===houseId&&!fitsEditorialCast(cast.snapshot))return null
      const challenge=cast.snapshot.challenge
      if(challenge.pool!=='all'){
        catalogue??=directory()
        const allowed=new Set(challengeActorIds(await catalogue,challenge))
        if(!cast.snapshot.actors.every(actor=>allowed.has(actor.id)))return null
      }
      return cast
    })())
    return cache.get(id)!
  }
  for(const [a,b] of pairs(entries.filter(c=>c.owner!==member&&c.owner!==guest),new Set(history.seen))){
    const [left,right]=await Promise.all([read(a.id),read(b.id)])
    if(!left||!right)continue
    const cards:[Card,Card]=[card(left),card(right)]
    const signature=(c:Card)=>JSON.stringify(c.picks.map(p=>[p.role,p.actor]).sort())
    if(signature(cards[0])===signature(cards[1]))continue
    const {ticket,heard}=await ballot({type:'offer',ids:[a.id,b.id],member})
    const challenge=left.snapshot.challenge
    return {signedIn:!!member,match:{title:challenge.title,brief:challenge.season,cards,ticket:ticket!,heard:heard??[]}}
  }
  return {match:null,signedIn:!!member}
}
export async function recordRating(store:Store,member:string,guest:string,body:Record<string,unknown>){
  const {ids,ticket,cast,type,enabled}=body
  if(!Array.isArray(ids)||ids.length!==2||ids.some(id=>typeof id!=='string'||!castId.test(id))||ids[0]===ids[1]||
     typeof ticket!=='string'||ticket.length>100||typeof cast!=='string'||!ids.includes(cast)||
     (type!=='choose'&&type!=='hear')||(type==='hear'&&typeof enabled!=='boolean'))throw new StoreError('Invalid matchup.')
  const entries=await Promise.all(ids.map(id=>store.cast(id)))
  if(entries.some(c=>!c?.published))throw new StoreError('This matchup is no longer public.',409)
  if(entries.some(c=>c!.ownerId===member||c!.ownerId===guest))throw new StoreError('You can only rate other people’s casts.',409)
  const common={ids:ids as [string,string],ticket,cast,member}
  await ballot(type==='choose'?{...common,type}:{...common,type,enabled:enabled as boolean})
  return {saved:true}
}
export async function bestCastRoom(store:Store):Promise<Room>{
  const {ranks}=await ballot({type:'rank'})
  if(!ranks?.length)return {best:[],hear:[],house:[]}
  const entries=await store.competitionCandidates()
  const byId=new Map(entries.map(c=>[c.id,c]))
  const rows:RoomRow[]=(ranks??[]).flatMap(rank=>{
    const entry=byId.get(rank.id)
    if(!entry)return []
    const house=entry.owner===houseId
    return [{...rank,title:entry.title,lead:entry.lead,role:entry.role,name:house?'House cast':entry.name,house}]
  })
  const winners=rows.filter(r=>r.wins>0).sort((a,b)=>b.wins-a.wins||a.played-b.played||a.id.localeCompare(b.id))
  return {
    best:winners.filter(r=>!r.house).slice(0,50),
    house:winners.filter(r=>r.house).slice(0,10),
    hear:rows.filter(r=>r.hear>0).sort((a,b)=>b.hear-a.hear||a.id.localeCompare(b.id)).slice(0,50)
  }
}

import test from 'node:test'
import assert from 'node:assert/strict'
import {programmeRoster,weeklyReboot,weeklySource,pastReboots,tvStunts} from '../lib/tester/board-programme'
import {hasLeaderboard} from '../lib/tester/leaderboard'
import {withChallenge} from '../lib/tester/library-client'
import {TesterStore} from '../lib/tester/store'
import {createTesterApi} from '../lib/tester/api'
import type {Catalogue} from '../lib/tester/model'

test('the weekly reboot changes on Monday UTC and archived boards keep their original roster',()=>{
  const sunday=new Date('2026-11-22T23:59:59.999Z'),monday=new Date('2026-11-23T00:00:00Z')
  const first=weeklyReboot(sunday),next=weeklyReboot(monday)
  assert.equal(first.title,'Cheers')
  assert.notEqual(next.id,first.id)
  assert.equal(weeklySource(first.id,monday),'cheers')
  assert.deepEqual(programmeRoster(first.id,sunday),programmeRoster(first.id,monday))
  assert.equal(programmeRoster(next.id,sunday),undefined)
  assert.equal(programmeRoster('weekly:2026-11-17',monday),undefined)
  assert.equal(pastReboots(monday)[0].id,first.id)
  assert.equal(hasLeaderboard(programmeRoster(first.id,sunday)),false)
})
test('archived TV challenges retain their roster and only books have title leaderboards',()=>{
  assert.equal(new Set(tvStunts.map(s=>s.id)).size,tvStunts.length)
  for(const show of tvStunts){
    const roster=programmeRoster(show.id)!
    assert.ok(roster.roles.length)
    assert.ok(roster.poolSourceId)
    assert.equal(hasLeaderboard(roster),false)
    assert.equal(hasLeaderboard({...roster,id:'free:'+show.id,pool:'all'}),false)
    assert.equal(hasLeaderboard({...roster,id:'free:book',libraryType:'book',pool:'all'}),true)
  }
})
test('a retired stunt board accepts no new entries or votes',async()=>{
  const board=programmeRoster('stunt:cheers')!,store=new TesterStore(':memory:')
  const actors=Array.from({length:board.roles.length+1},(_,i)=>({id:'a'+i,name:'Actor '+i,image:'',knownFor:'',biography:'',nationality:'',gender:''}))
  const picks=actors.slice(0,-1).map(a=>a.id)
  const catalogue:Catalogue={challenges:[],actors,pools:{[board.poolSourceId!]:picks}}
  assert.deepEqual(withChallenge(catalogue,board).pools[board.id],picks)
  try{
    const user=await store.register('editor','test-password'),cookie='wl_tester_session='+store.session(user)
    const handle=createTesterApi(store,async()=>catalogue)
    const save=(ids:string[])=>handle(new Request('http://test/api/preview/save',{method:'POST',headers:{origin:'http://test','content-type':'application/json',cookie},body:JSON.stringify({challengeId:board.id,picks:ids,pitch:'',publish:false})}))
    assert.equal((await save(picks)).status,410)
    assert.equal((await save([...picks.slice(1),actors.at(-1)!.id])).status,410)
    assert.equal((await handle(new Request('http://test/api/preview/board?challenge=stunt%3Acheers&category=best'))).status,410)
  }finally{store.close()}
})

test('featured House casts require a credit in the specified universe, including when loading a saved cast',async()=>{
  const {creditedDirectory,challengeActorIds,qualifyingCredit}=await import('../lib/tester/casting-pool')
  const {validateCast}=await import('../lib/tester/model')
  const actor=(id:string,name:string,knownFor:string)=>({id,name,knownFor,image:'',biography:'',nationality:''})
  const cruise=actor('tmdb:500','Tom Cruise','Top Gun'),guest=actor('tmdb:60632','Rebecca Wisocky','Ghosts (US)')
  const outsider=actor('outsider','Uncredited actor','Ghosts (US)'),newcomer=actor('new-credit','New cast member','Movie; Young Sheldon')
  const actors=[cruise,guest,outsider,newcomer],everyId=actors.map(a=>a.id)
  const sorkin=programmeRoster('stunt:30-rock')!,lorre=programmeRoster('stunt:the-west-wing')!
  const cat:Catalogue={challenges:[],actors,pools:{
    [sorkin.poolSourceId!]:[cruise.id,outsider.id],[lorre.poolSourceId!]:[guest.id,outsider.id,newcomer.id],
    [sorkin.id]:everyId,[lorre.id]:everyId,
  }}
  assert.equal(qualifyingCredit(sorkin.pool,cruise),'A Few Good Men')
  assert.equal(qualifyingCredit(lorre.pool,guest),'United States of Al')
  assert.deepEqual(challengeActorIds(cat,lorre),[guest.id,newcomer.id])
  assert.deepEqual(creditedDirectory(cat).pools[lorre.poolSourceId!],[guest.id,newcomer.id])
  assert.deepEqual(challengeActorIds({...cat,pools:{[lorre.id]:everyId}},lorre),[])
  const board={...sorkin,roles:sorkin.roles.slice(0,1)}
  const current=withChallenge(cat,board),input={challengeId:board.id,picks:[cruise.id],pitch:'',publish:false}
  assert.deepEqual(current.pools[board.id],[cruise.id])
  assert.deepEqual(validateCast(input,current),input)
  assert.throws(()=>validateCast({...input,picks:[outsider.id]},current),/outside this challenge/)
  assert.deepEqual(challengeActorIds(cat,{...board,pool:'all'}),everyId)
})

test('archived House lineups remain readable and are excluded from the voting pool',async()=>{
  const board=programmeRoster('stunt:the-west-wing')!,store=new TesterStore(':memory:')
  const member={id:'tmdb:60632',name:'Rebecca Wisocky',image:'',knownFor:'Ghosts (US)',biography:'',nationality:''}
  const outsider={...member,id:'old-tag',name:'Actor without a Lorre credit'}
  const catalogue:Catalogue={challenges:[],actors:[member,outsider],pools:{[board.poolSourceId!]:[member.id,outsider.id]}}
  try {
    const owner=await store.register('oldercaster','test-password')
    const save=(actor:typeof member)=>store.save(owner,{challenge:board,actors:[actor],pitch:''},true)
    const eligible=save(member),old=save(outsider)
    const api=createTesterApi(store,async()=>catalogue)
    const response=await api(new Request('http://test/api/preview/board?challenge=stunt%3Athe-west-wing&category=best'))
    assert.equal(response.status,410)
    assert.deepEqual(store.competitionCandidates(),[])
    assert.ok(store.cast(eligible.id,owner.id))
    assert.ok(store.cast(old.id,owner.id))
  }finally{store.close()}
})

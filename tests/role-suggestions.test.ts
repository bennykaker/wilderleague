import {test} from 'node:test'
import assert from 'node:assert/strict'
import {GET} from '../app/role-shortlists.json/route'
import {roleKey, suggestForRole} from '../lib/tester/suggestions'
import {coreRosters} from '../lib/tester/challenges'
import {literaryChallenge} from '../lib/tester/books'
import {starterCatalogue} from '../lib/tester/starter-catalogue'
import type {TesterActor} from '../lib/tester/model'

test('opening SNL roles surface different eligible actors and omit occupied slots',()=>{
  const challenge=coreRosters[0]
  const eligible=starterCatalogue.actors.filter(a=>starterCatalogue.pools[challenge.id].includes(a.id))
  const walter=suggestForRole(eligible,challenge,challenge.roles[0],[],null)
  const jesse=suggestForRole(eligible,challenge,challenge.roles[1],[],null)
  assert.ok(walter.some(m=>m.actor.name==='Bill Hader'))
  assert.ok(jesse.some(m=>m.actor.name==='Pete Davidson'))
  assert.notDeepEqual(walter,jesse)
  assert.ok(suggestForRole(eligible,challenge,challenge.roles[0],[walter[0].actor.id],null)
    .every(m=>m.actor.id!==walter[0].actor.id))
})

test('catalogue and featured book picks map to the character name',async()=>{
  const index=await GET().json()
  assert.ok(index['the-matrix'].neo.includes('Andrew Garfield'))
  const book=literaryChallenge('book-terry-pratchett-guards-guards')!
  const vimes=book.roles.find(r=>r.name==='Sam Vimes')!
  assert.ok(index[book.id][roleKey(vimes.name)].includes('Ryan Gosling'))
})

test('uses available performance evidence, omits the original and leaves unknown roles unranked',()=>{
  const challenge=coreRosters[1]
  const role={...challenge.roles[0],description:'A quiet and menacing figure.'}
  const actor=(name:string,tags:string[]):TesterActor=>({name,id:name,descriptionTags:tags,
    knownFor:'',nationality:'',image:'',biography:''})
  const pool=[actor('Warm',['comedy','warmth']),actor(role.originalActor,['quiet','menacing']),
    actor('Match',['understated','menace'])]
  assert.deepEqual(suggestForRole(pool,challenge,role,[],null).map(m=>m.actor.name),['Match'])
  assert.equal(suggestForRole(pool,challenge,{...role,description:'',originalActor:''},[],null).length,0)
})

test('Tracy Jordan suggestions respect the editorial rule before and after shortlists load',async()=>{
  const {programmeRoster}=await import('../lib/tester/board-programme')
  const board=programmeRoster('stunt:30-rock')!,role=board.roles.find(r=>r.name==='Tracy Jordan')!
  const base={image:'',biography:'',nationality:'',knownFor:'Studio 60 on the Sunset Strip',descriptionTags:['comedy','wit']}
  const hughley={...base,id:'tmdb:85931',name:'D.L. Hughley'}
  const rogen={...base,id:'tmdb:19274',name:'Seth Rogen',ethnicity:'white'}
  const index=await GET().json()
  assert.ok(index[board.id]['tracy-jordan'].includes(hughley.name))
  assert.ok(!index[board.id]['tracy-jordan'].includes(rogen.name))
  for(const lists of [null,{[board.id]:{'tracy-jordan':[rogen.name]}}]){
    assert.deepEqual(suggestForRole([rogen,hughley],board,role,[],lists,rogen).map(s=>s.actor.name),[hughley.name])
  }
})

test('all featured TV examples follow the editorial casting rule',async()=>{
  const {fitsEditorialCast}=await import('../lib/tester/editorial-casting')
  const {programmeRoster}=await import('../lib/tester/board-programme')
  const {default: starters}=await import('../data/featured-starters.json')
  const actors:Record<string,TesterActor>=starters.actors
  for(const [id,slates] of Object.entries(starters.slates)){
    if(id.startsWith('free:'))continue
    const challenge=programmeRoster(id.startsWith('stunt:')?id:'stunt:'+id)!
    for(const slate of slates){
      assert.ok(fitsEditorialCast({challenge,actors:slate.picks.map(id=>actors[id]),pitch:slate.pitch}),id)
    }
  }
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {TesterStore,StoreError} from '../lib/tester/store'
import {createTesterApi} from '../lib/tester/api'
import {scoreBoardCast} from '../lib/tester/board-judge'
import {starterCatalogue} from '../lib/tester/starter-catalogue'
import type {Catalogue,Challenge} from '../lib/tester/model'

const challenge:Challenge={id:'partial-test',title:'An ensemble',season:'First season',rule:'All genders',source:'',pool:'test',roles:[
 {id:'lead',name:'Lead',originalActor:'',description:'The leader'},
 {id:'partner',name:'Partner',originalActor:'',description:'The partner'},
 {id:'rival',name:'Rival',originalActor:'',description:'The rival'}
]}
const actors=starterCatalogue.actors.slice(0,3)
const cat:Catalogue={challenges:[challenge],actors,pools:{[challenge.id]:actors.map(a=>a.id)}}
const partial={challengeId:challenge.id,roleIds:['partner'],picks:[actors[0].id],pitch:'A quiet choice.',publish:true}
function setup(judge?:typeof scoreBoardCast){
 const store=new TesterStore(':memory:')
 let calls=0
 const scorer:typeof scoreBoardCast=judge||((s,c)=>scoreBoardCast(s,c,async()=>{calls++;return {scores:{best:78,hear:84},cost:0}}))
 const handle=createTesterApi(store,async()=>cat,async slug=>({...challenge,id:'free:'+slug,pool:'all'}),async()=>cat,async()=>[challenge],scorer)
 const post=(action:string,body:unknown,cookie='',origin='https://release.test')=>handle(new Request('https://release.test/api/preview/'+action,{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)}))
 const get=(action:string,cookie='')=>handle(new Request('https://release.test/api/preview/'+action,{headers:{cookie}}))
 return {store,post,get,calls:()=>calls}
}

test('a guest can share and rate a partial cast, reuse its link and read it without signing in',async()=>{
 const {store,post,get,calls}=setup()
 try{
  const response=await post('save',partial)
  assert.equal(response.status,200)
  const header=response.headers.get('set-cookie')!
  assert.match(header,/^wl_guest_session=/);assert.match(header,/HttpOnly; SameSite=Strict/);assert.match(header,/; Secure$/)
  const cookie=header.split(';')[0],first=await response.json()
  assert.equal(first.judging,'ready');assert.deepEqual(first.cast.scores,{best:78,hear:84})
  assert.equal(first.cast.username,'Guest caster');assert.equal(first.cast.published,true)
  assert.equal(first.cast.snapshot.challenge.roles[0].id,'partner')
  assert.equal(first.cast.snapshot.rosterRoles.length,3)
  assert.deepEqual(await (await get('me',cookie)).json(),{user:null})
  const repeated=await (await post('save',partial,cookie)).json()
  assert.equal(repeated.cast.id,first.cast.id);assert.equal(calls(),1)
  const other=await (await post('save',{...partial,roleIds:['rival']},cookie)).json()
  assert.notEqual(other.cast.id,first.cast.id);assert.equal(calls(),2)
  const publicRead=await (await get('cast?id='+first.cast.id)).json()
  assert.deepEqual(publicRead.cast.scores,{best:78,hear:84})
  assert.equal(publicRead.cast.snapshot.actors[0].id,actors[0].id)
  const text=await (await post('export-analysis',partial)).text()
  assert.match(text,/Partner/);assert.ok(text.includes(actors[0].name));assert.doesNotMatch(text,/1\. Lead/)
  const image=await post('export-image',partial)
  assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/png')
 }finally{store.close()}
})

test('guest cookies cannot access private saves, accounts or voting, including cookie-name swapping',async()=>{
 const {store,post,get}=setup()
 try{
  const response=await post('save',partial),shared=await response.json()
  const guestCookie=response.headers.get('set-cookie')!.split(';')[0]
  for(const cookie of [guestCookie,guestCookie.replace('wl_guest_session=','wl_tester_session=')]){
   assert.equal((await post('save',{...partial,publish:false},cookie)).status,401)
   assert.equal((await get('mine',cookie)).status,401)
   assert.equal((await post('publish',{id:shared.cast.id},cookie)).status,401)
   assert.equal((await post('vote',{id:shared.cast.id,category:'best',direction:1},cookie)).status,401)
   assert.deepEqual(await (await get('me',cookie)).json(),{user:null})
  }
  const account=await store.register('member','password for tests'),memberCookie='wl_tester_session='+store.session(account)
  const mine=await (await post('save',{...partial,publish:false},memberCookie)).json()
  assert.equal((await get('cast?id='+mine.cast.id,guestCookie)).status,404)
  const ownVote=await post('vote',{id:shared.cast.id,category:'best',direction:1},memberCookie+'; '+guestCookie)
  assert.equal(ownVote.status,400);assert.match((await ownVote.json()).error,/own cast/)
 }finally{store.close()}
})

test('invalid and cross-origin shares create no guest identities or paid requests',async()=>{
 const {store,post,calls}=setup()
 try{
  assert.equal((await post('save',partial,'','https://other.test')).status,403)
  for(const body of [{...partial,roleIds:[],picks:[]},{...partial,roleIds:['missing']},{...partial,picks:['outside']},{...partial,roleIds:['partner','partner'],picks:actors.slice(0,2).map(a=>a.id)}])assert.equal((await post('save',body)).status,400)
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM users').get()!.n,0)
  assert.equal(calls(),0)
 }finally{store.close()}
})

test('partial custom and open-film casts receive scores and retain all original roles',async()=>{
 const {store,post,get}=setup()
 try{
  const custom={challengeId:'custom',custom:{title:'An original show',kind:'show',roles:['Lead','Partner','Rival']},roleIds:['r2'],picks:[actors[0].id],pitch:'',publish:true}
  const response=await post('save',custom),shared=await response.json()
  assert.equal(response.status,200);assert.equal(shared.judging,'ready')
  assert.equal(shared.cast.snapshot.challenge.roles[0].name,'Partner')
  assert.deepEqual(shared.cast.snapshot.rosterRoles.map((r:{name:string})=>r.name),['Lead','Partner','Rival'])
  const film=await (await post('save',{...partial,challengeId:'free:film'},response.headers.get('set-cookie')!.split(';')[0])).json()
  assert.deepEqual(film.cast.scores,{best:78,hear:84})
  const owner=await store.register('owner','password for tests'),cookie='wl_tester_session='+store.session(owner)
  const privateCast=await (await post('save',{...custom,publish:false},cookie)).json()
  assert.equal((await get('cast?id='+privateCast.cast.id)).status,404)
  const published=await post('publish',{id:privateCast.cast.id},cookie)
  assert.equal(published.status,200)
  const body=await published.json();assert.equal(body.cast.id,privateCast.cast.id);assert.deepEqual(body.cast.scores,{best:78,hear:84})
 }finally{store.close()}
})

test('clearing guest cookies cannot bypass the sharing rate limit',async()=>{
 const {store,post}=setup()
 try{
  for(let i=0;i<10;i++)assert.equal((await post('save',{...partial,pitch:'Version '+i})).status,200)
  assert.equal((await post('save',{...partial,pitch:'Another browser'})).status,429)
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM users').get()!.n,10)
 }finally{store.close()}
})

test('a shared link remains usable when the rating budget is exhausted',async()=>{
 const {store,post,get}=setup(async()=>{throw new StoreError('The daily AI budget has been reached.',429)})
 try{
  const response=await post('save',partial),body=await response.json()
  assert.equal(response.status,200);assert.equal(body.judging,'budget');assert.equal(body.cast.scores,null)
  assert.ok(response.headers.get('set-cookie'))
  assert.equal((await get('cast?id='+body.cast.id)).status,200)
 }finally{store.close()}
})

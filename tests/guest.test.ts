import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {TesterStore} from '../lib/tester/store'
import {HostedStore} from '../lib/tester/hosted-store'
import {isGuestUsername,publicCastRecord} from '../lib/tester/guest'
import type {CastRecord,CastSnapshot,User} from '../lib/tester/model'

const snapshot:CastSnapshot={
 challenge:{id:'show',title:'A show',season:'First',rule:'Living actors',source:'',pool:'all',roles:[
  {id:'lead',name:'Lead',description:'',originalActor:''},
  {id:'friend',name:'Friend',description:'',originalActor:''},
 ]},
 actors:[{id:'one',name:'One',image:'',knownFor:'',biography:'',nationality:''},{id:'two',name:'Two',image:'',knownFor:'',biography:'',nationality:''}],pitch:'',
}
const hash=(text:string)=>createHash('sha256').update(text).digest('hex')
function partial(role:number):CastSnapshot{return {...snapshot,rosterRoles:snapshot.challenge.roles,challenge:{...snapshot.challenge,roles:[snapshot.challenge.roles[role]]},actors:[snapshot.actors[0]]}}
function rawCast(owner:User,id='cast',castSnapshot=snapshot):CastRecord{return {id,ownerId:owner.id,username:owner.username,challengeId:castSnapshot.challenge.id,snapshot:castSnapshot,published:true,createdAt:'2026-11-23',best:0,hear:0,myBest:false,myHear:false}}

function hostedMock(){
 const store=Object.create(HostedStore.prototype) as HostedStore
 const users=new Map<string,User>(),sessions=new Map<string,User>(),casts=new Map<string,CastRecord>(),calls:{action:string;payload:Record<string,unknown>}[]=[]
 store.rpc=async(action,payload={})=>{
  calls.push({action,payload})
  if(action==='register'){users.set(String(payload.id),{id:String(payload.id),username:String(payload.username)});return null}
  if(action==='session'){sessions.set(String(payload.token),users.get(String(payload.user))!);return null}
  if(action==='user')return sessions.get(String(payload.token))||null
  if(action==='logout'){sessions.delete(String(payload.token));return null}
  if(action==='save'){
   const prior=calls.slice(0,-1).find(call=>call.action==='save'&&call.payload.user===payload.user&&call.payload.challenge===payload.challenge&&call.payload.fingerprint===payload.fingerprint)
   const id=String(prior?.payload.id||payload.id)
   if(!casts.has(id))casts.set(id,rawCast(users.get(String(payload.user))!,id,payload.snapshot as CastSnapshot))
   return id
  }
  if(action==='cast')return casts.get(String(payload.id))||null
  if(action==='mine')return [...casts.values()].filter(cast=>cast.ownerId===payload.viewer)
  throw Error('Unexpected RPC: '+action)
 }
 Object.defineProperty(store,'client',{value:{from:()=>{
   const rows=[...casts.values()].map(c=>({id:c.id,user_id:c.ownerId,challenge_id:c.challengeId,created_at:c.createdAt,snapshot:c.snapshot,account:{username:c.username},up:[{count:0}],down:[{count:0}],best:[{count:0}],hear:[{count:0}],mine:[]}))
   const query={select(){return this},in(){return this},order(){return this},eq(){return this},range(){return this},then(resolve:(value:unknown)=>unknown){return resolve({data:rows,error:null})}}
   return query
 }}})
 return {store,users,sessions,casts,calls}
}

test('guest sessions cannot authenticate as accounts, and normal accounts cannot become guests',async()=>{
 const store=new TesterStore(':memory:')
 try{
  const guest=store.createGuest(),other=store.createGuest(),account=await store.register('reader','reader password')
  assert.ok(isGuestUsername(guest.username));assert.notEqual(guest.id,other.id)
  const row=store.db.prepare('SELECT salt,password_hash FROM users WHERE id=?').get(guest.id)!
  assert.match(String(row.salt),/^[a-f0-9]{32}$/);assert.match(String(row.password_hash),/^[a-f0-9]{128}$/)
  await assert.rejects(store.register(guest.username,'some password'))
  await assert.rejects(store.login(guest.username,'some password'),/Invalid username or password/)
  const guestToken=store.session(guest),accountToken=store.session(account)
  assert.deepEqual(store.guest(guestToken),guest);assert.equal(store.user(guestToken),null)
  assert.deepEqual(store.user(accountToken),account);assert.equal(store.guest(accountToken),null)
  assert.equal(store.guest('forged'),null);assert.equal(store.user(undefined),null)
  store.db.prepare('UPDATE sessions SET expires=0 WHERE user_id=?').run(guest.id)
  assert.equal(store.guest(guestToken),null)
  store.logout(accountToken);assert.equal(store.user(accountToken),null)
 }finally{store.close()}
})

test('guest casts show a public label while preserving ownership and other accounts’ private casts',async()=>{
 const store=new TesterStore(':memory:')
 try{
  const guest=store.createGuest(),account=await store.register('reader','reader password')
  const shared=store.save(guest,snapshot,true),privateCast=store.save(account,snapshot,false)
  assert.equal(shared.username,'Guest caster');assert.equal(shared.ownerId,guest.id)
  assert.equal(store.cast(shared.id)?.username,'Guest caster')
  assert.equal(store.board('show','best')[0].username,'Guest caster')
  assert.equal(store.mine(guest)[0].username,'Guest caster')
  assert.equal(store.cast(privateCast.id,guest.id),null)
  assert.throws(()=>store.publish(guest,privateCast.id),/Cast not found/)
  assert.equal(store.cast(privateCast.id,account.id)?.username,'reader')
 }finally{store.close()}
})

test('hosted guest identity uses existing RPCs and keeps account authentication separate',async()=>{
 const {store,users,calls}=hostedMock()
 const guest=await store.createGuest(),account={id:'registered',username:'Reader'}
 users.set(account.id,account)
 const registration=calls[0]
 assert.equal(registration.action,'register');assert.ok(isGuestUsername(String(registration.payload.username)))
 assert.match(String(registration.payload.salt),/^[a-f0-9]{32}$/);assert.match(String(registration.payload.password_hash),/^[a-f0-9]{128}$/)
 const guestToken=await store.session(guest),accountToken=await store.session(account)
 assert.deepEqual(await store.guest(guestToken),guest);assert.equal(await store.user(guestToken),null)
 assert.deepEqual(await store.user(accountToken),account);assert.equal(await store.guest(accountToken),null)
 assert.equal(await store.guest('forged'),null);assert.equal(await store.user(undefined),null)
 const before=calls.length
 await assert.rejects(store.login(guest.username,'some password'),/Invalid username or password/)
 assert.equal(calls.length,before)
 await store.logout(guestToken);assert.equal(await store.guest(guestToken),null)
})

test('hosted public cast paths normalize guest names without changing records or owners',async()=>{
 const {store,users,casts}=hostedMock(),guest=await store.createGuest(),account={id:'registered',username:'Reader'}
 users.set(account.id,account)
 const shared=await store.save(guest,snapshot,true),regular=await store.save(account,snapshot,true)
 assert.equal(shared.username,'Guest caster');assert.equal(shared.ownerId,guest.id)
 assert.equal((await store.cast(shared.id))?.username,'Guest caster')
 assert.equal((await store.mine(guest))[0].username,'Guest caster')
 const board=await store.board('show','best')
 assert.equal(board.find(cast=>cast.id===shared.id)?.username,'Guest caster')
 assert.equal(board.find(cast=>cast.id===regular.id)?.username,'Reader')
 assert.equal(casts.get(shared.id)?.username,guest.username)
 assert.equal(await store.cast('missing'),null)
 assert.equal(publicCastRecord(regular),regular)
})

test('partial cast fingerprints distinguish role assignments and retain full-cast legacy identity in both stores',async()=>{
 const local=new TesterStore(':memory:'),hosted=hostedMock()
 try{
  for(const store of [local,hosted.store]){
   const guest=await store.createGuest(),one=await store.save(guest,partial(0),true),two=await store.save(guest,partial(1),true)
   assert.notEqual(one.id,two.id)
   assert.equal((await store.save(guest,partial(0),true)).id,one.id)
   const full=await store.save(guest,snapshot,true)
   const expected=hash(JSON.stringify({actors:snapshot.actors.map(actor=>actor.id),pitch:snapshot.pitch}))
   const actual=store===local?local.db.prepare('SELECT fingerprint FROM casts WHERE id=?').get(full.id)!.fingerprint:hosted.calls.find(call=>call.action==='save'&&call.payload.id===full.id)!.payload.fingerprint
   assert.equal(actual,expected)
  }
 }finally{local.close()}
})


test('partial custom casts retain changes to unfilled roles without changing full custom legacy fingerprints',async()=>{
 const local=new TesterStore(':memory:'),hosted=hostedMock()
 try{
  for(const store of [local,hosted.store]){
   const guest=await store.createGuest(),draft=partial(1)
   const first:CastSnapshot={...draft,challenge:{...draft.challenge,id:'custom'}}
   const changed:CastSnapshot={...first,rosterRoles:first.rosterRoles!.map((role,index)=>index===0?{...role,name:'Revised lead'}:role)}
   const one=await store.save(guest,first,true),two=await store.save(guest,changed,true)
   assert.notEqual(one.id,two.id)
   assert.equal(two.snapshot.rosterRoles![0].name,'Revised lead')
   assert.equal((await store.save(guest,changed,true)).id,two.id)
   const fullSnapshot:CastSnapshot={...snapshot,challenge:{...snapshot.challenge,id:'custom'}}
   const full=await store.save(guest,fullSnapshot,true)
   const expected=hash(JSON.stringify({actors:fullSnapshot.actors.map(actor=>actor.id),pitch:fullSnapshot.pitch,custom:fullSnapshot.challenge}))
   const actual=store===local?local.db.prepare('SELECT fingerprint FROM casts WHERE id=?').get(full.id)!.fingerprint:hosted.calls.find(call=>call.action==='save'&&call.payload.id===full.id)!.payload.fingerprint
   assert.equal(actual,expected)
  }
 }finally{local.close()}
})

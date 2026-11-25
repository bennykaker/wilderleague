import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {TesterStore,trophyMember} from '../lib/tester/store'
import {HostedStore} from '../lib/tester/hosted-store'
import {houseId} from '../lib/tester/board-programme'
import type {CastRecord,CastSnapshot} from '../lib/tester/model'

const snapshot:CastSnapshot={
 challenge:{id:'film',title:'The Film',season:'',rule:'',pool:'all',source:'',
  roles:[{id:'r',name:'The lead',description:'',originalActor:''}]},
 actors:[{id:'a',name:'The actor',image:'/portrait.webp',knownFor:'',biography:'',nationality:''}],pitch:''
}

test('Trophy Room returns only visible casts and paginates tied timestamps across the complete history',async()=>{
 const store=new TesterStore(':memory:')
 try{
  const owner=await store.register('TheCaster','a sufficiently long password')
  assert.ok(Math.abs(Date.now()-Date.parse(trophyMember(owner.id,owner.username).since!))<5000)
  const publicEntries=Array.from({length:28},(_,i)=>store.save(owner,{...snapshot,pitch:'Pitch '+i},true))
  const hidden=store.save(owner,{...snapshot,pitch:'Private pitch'},false)
  store.db.prepare('UPDATE casts SET created_at=?').run('2026-11-25T12:00:00.000Z')
  const first=store.trophyPage('thecaster','')!
  const last=first.casts.at(-1)!
  assert.equal(first.member.username,owner.username)
  assert.equal(first.casts.length,24)
  assert.equal(first.more,true)
  const second=store.trophyPage('THECASTER','another member',{id:last.id,at:last.createdAt})!
  assert.equal(second.more,false)
  assert.deepEqual([...first.casts,...second.casts].map(c=>c.id),publicEntries.map(c=>c.id).sort().reverse())
  assert.deepEqual(last.picks,[{role:'The lead',actor:'The actor',image:'/portrait.webp'}])
  const mine=store.trophyPage('TheCaster',owner.id)!
  const lastMine=mine.casts.at(-1)!
  const myEntries=[...mine.casts,...store.trophyPage('TheCaster',owner.id,{at:lastMine.createdAt,id:lastMine.id})!.casts]
  assert.equal(myEntries.find(c=>c.id===hidden.id)?.published,false)
  const guest=store.createGuest()
  assert.equal(store.trophyPage(guest.username,guest.id),null)
  store.db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(houseId,'House','house','x','x')
  assert.equal(store.trophyPage('house',houseId),null)
  assert.equal(trophyMember('c6850c21-385d-44c5-925e-c25ac4032ac4','Old').since,null)
 }finally{store.close()}
})

test('keeping an identical cast private after entry produces one private copy per publication in each store',async()=>{
 const local=new TesterStore(':memory:')
 const hosted=Object.create(HostedStore.prototype) as HostedStore
 const saved=new Map<string,{id:string;published:boolean}>()
 const owner={id:'7e74dd6e-1034-4edf-a415-f55110578695',username:'Alice'}
 hosted.rpc=async(action,payload={})=>{
  if(action==='save'){
   const key=String(payload.fingerprint),row=saved.get(key)||{id:String(payload.id),published:false}
   row.published ||= !!payload.publish
   saved.set(key,row)
   return row.id
  }
  const row=[...saved.values()].find(r=>r.id===payload.id)!
  if(action==='publish'){row.published=true;return}
  assert.equal(action,'cast')
  return {...row,ownerId:owner.id,username:owner.username,snapshot} as CastRecord
 }
 hosted.client=createClient('https://example.invalid','test',{
  global:{fetch:async(input)=>{
   const prefix=new URL(String(input)).searchParams.get('fingerprint')!.slice('like.'.length,-1)
   const key=[...saved.keys()].filter(k=>k.startsWith(prefix)).sort().at(-1)
   return Response.json(key?[{fingerprint:key,published:saved.get(key)!.published}]:[])
  }},
 })
 try{
  local.db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(owner.id,owner.username,'alice','x','x')
  for(const store of [local,hosted]){
   const published=await store.save(owner,snapshot,true)
   const copy=await store.save(owner,snapshot,false)
   assert.equal(copy.published,false)
   assert.notEqual(copy.id,published.id)
   assert.equal((await store.save(owner,snapshot,false)).id,copy.id)
   await store.publish(owner,copy.id)
   const next=await store.save(owner,snapshot,false)
   assert.equal(next.published,false)
   assert.notEqual(next.id,copy.id)
   assert.equal((await store.save(owner,snapshot,true)).id,published.id)
  }
 }finally{local.close()}
})

test('hosted trophy lists filter private casts before pagination and accept microsecond timestamps',async()=>{
 const store=Object.create(HostedStore.prototype) as HostedStore
 const account={id:'c6850c21-385d-44c5-925e-c25ac4032ac4',username:'Alice'}
 const id='d6850c21-385d-44c5-925e-c25ac4032ac4',created_at='2026-11-25T12:00:00.005523+00:00'
 const queries:URL[]=[]
 store.client=createClient('https://example.invalid','test',{global:{fetch:async(input)=>{
  const url=new URL(String(input))
  queries.push(url)
  if(url.pathname.endsWith('wl_beta_users'))return Response.json([account])
  return Response.json([{id,challenge_id:'film',published:true,created_at,snapshot}])
 }}})
 const result=await store.trophyPage('aLIce','visitor',{id,at:created_at})
 assert.equal(result?.casts[0].createdAt,created_at)
 assert.equal(queries[0].searchParams.get('select'),'id,username')
 assert.equal(queries[0].searchParams.get('username_key'),'eq.alice')
 assert.equal(queries[1].searchParams.get('published'),'eq.true')
 assert.equal(queries[1].searchParams.get('limit'),'25')
 assert.equal(queries[1].searchParams.get('order'),'created_at.desc,id.desc')
 assert.equal(queries[1].searchParams.get('or'),`(created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id}))`)
 await store.trophyPage(account.username,account.id)
 assert.equal(queries.at(-1)!.searchParams.has('published'),false)
 await assert.rejects(store.trophyPage('Alice','',{id,at:'x,published.eq.false'}),/Invalid cast history/)
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTesterApi} from '../lib/tester/api'
import {TesterStore} from '../lib/tester/store'
import {HostedStore} from '../lib/tester/hosted-store'
import type {Catalogue} from '../lib/tester/model'

const cat:Catalogue={challenges:[{id:'test',title:'Test show',season:'S1',rule:'Reboot; all genders',source:'',pool:'all',roles:[{id:'r',name:'Lead',description:'A conflicted leader',originalActor:''}]}],actors:[{id:'a',name:'Example Actor',image:'',knownFor:'Example film',biography:'',nationality:''}],pools:{test:['a']}}
const body=JSON.stringify({challengeId:'test',picks:['a'],pitch:'',publish:false})

test('retired review endpoints stop stale requests before any store or catalogue access',async()=>{
 const unavailable=async():Promise<Catalogue>=>{throw Error('No catalogue should load for a retired endpoint')}
 for(const prototype of [TesterStore.prototype,HostedStore.prototype]){
  const store=new Proxy(Object.create(prototype),{get(){throw Error('No account, reservation or stored review should be accessed')}}) as TesterStore|HostedStore
  const api=createTesterApi(store,unavailable)
  for(const action of ['feedback','feedback-status'])for(const method of ['GET','POST']){
   const response=await api(new Request('https://example.test/api/preview/'+action,{method,headers:{cookie:'wl_tester_session=old-session'},...(method==='POST'?{body:'old or malformed body'}:{})}))
   assert.equal(response.status,410)
   assert.match((await response.json()).error,/reviews have been retired/)
   assert.equal(response.headers.get('cache-control'),'no-store')
  }
 }
})

test('retiring reviews leaves historical feedback and shared leaderboard budget records intact',async()=>{
 const store=new TesterStore(':memory:')
 try{
  const insert=store.db.prepare('INSERT INTO feedback VALUES(?,?,?,?,?,?,?,?)')
  insert.run('old-review','ready','2026-11-01','2026-11-01',0.2,'old-model',JSON.stringify({review:'Saved'}),0.1)
  insert.run('board-v1:example','ready','2026-11-01','2026-11-01',0.1,'judge',JSON.stringify({best:75,hear:80}),0.02)
  const before=store.db.prepare('SELECT * FROM feedback ORDER BY key').all()
  const api=createTesterApi(store,async()=>cat)
  for(const action of ['feedback','feedback-status'])assert.equal((await api(new Request('https://example.test/api/preview/'+action,{method:'POST',body}))).status,410)
  assert.deepEqual(store.db.prepare('SELECT * FROM feedback ORDER BY key').all(),before)
 }finally{store.close()}
})

test('preview API still checks browser origin against requested host for active actions',async()=>{
 const store=new TesterStore(':memory:'),api=createTesterApi(store,async()=>cat)
 try{
  const request=(origin:string)=>new Request('http://localhost:4318/api/preview/export-analysis',{method:'POST',headers:{host:'127.0.0.1:4318',origin,'content-type':'application/json'},body})
  assert.equal((await api(request('http://127.0.0.1:4318'))).status,200)
  assert.equal((await api(request('https://another-site.example'))).status,403)
  assert.equal(store.db.prepare('SELECT count(*) AS n FROM feedback').get()!.n,0)
 }finally{store.close()}
})

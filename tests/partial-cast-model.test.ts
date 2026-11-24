import {test} from 'node:test'
import assert from 'node:assert/strict'
import {validateCast,makeSnapshot,type Catalogue,type CastRecord} from '../lib/tester/model'
import {analysisPack} from '../lib/tester/analysis-pack'
import {scoreBoardCast,readCastScores} from '../lib/tester/board-judge'
import {TesterStore} from '../lib/tester/store'
import {HostedStore} from '../lib/tester/hosted-store'

const catalogue:Catalogue={
 challenges:[{id:'custom',title:'Three characters',season:'Your show · custom characters',rule:'All genders; use each actor once.',pool:'all',source:'',roles:[
  {id:'r1',name:'Unfilled lead',description:'A guarded leader.',originalActor:''},
  {id:'r2',name:'The partner',description:'An outspoken ally.',originalActor:''},
  {id:'r3',name:'The rival',description:'An unpredictable rival.',originalActor:''},
 ]}],
 actors:['First','Second','Third'].map((name,i)=>({id:'a'+i,name:name+' performer',image:'',knownFor:'A verified credit',biography:'',nationality:''})),
 pools:{custom:['a0','a1','a2']},
}
const body={challengeId:'custom',picks:['a1','a0'],roleIds:['r3','r2'],pitch:' Two unexpected choices. ',publish:true}

test('partial choices canonicalize role and actor pairs together using the trusted roster',()=>{
 const input=validateCast({...body,rosterRoles:[{id:'invented'}]},catalogue)
 assert.deepEqual(input,{challengeId:'custom',picks:['a0','a1'],roleIds:['r2','r3'],pitch:'Two unexpected choices.',publish:true})
 const snapshot=makeSnapshot(input,catalogue)
 assert.deepEqual(snapshot.challenge.roles.map(role=>role.name),['The partner','The rival'])
 assert.deepEqual(snapshot.actors.map(actor=>actor.name),['First performer','Second performer'])
 assert.deepEqual(snapshot.rosterRoles,catalogue.challenges[0].roles)
 assert.deepEqual(body.roleIds,['r3','r2'])
 assert.deepEqual(body.picks,['a1','a0'])
})

test('legacy full casts and explicit full selections keep complete snapshots without partial markers',()=>{
 const input={challengeId:'custom',picks:['a0','a1','a2'],pitch:'',publish:false}
 assert.deepEqual(validateCast(input,catalogue),input)
 const legacy=makeSnapshot(input,catalogue)
 const explicit=makeSnapshot(validateCast({...input,roleIds:['r3','r1','r2'],picks:['a2','a0','a1']},catalogue),catalogue)
 assert.deepEqual(explicit,legacy)
 assert.equal(legacy.rosterRoles,undefined)
 assert.equal(legacy.challenge.roles.length,3)
})

test('partial validation rejects empty, invented, duplicate and mismatched choices',()=>{
 for(const invalid of [
  {roleIds:[],picks:[]},
  {roleIds:null},
  {roleIds:['r2','r2'],picks:['a0','a1']},
  {roleIds:['unknown'],picks:['a0']},
  {roleIds:['r2'],picks:[]},
  {roleIds:['r2'],picks:['outside']},
  {roleIds:['r2','r3'],picks:['a0','a0']},
  {roleIds:['r2'],picks:['']},
  {roleIds:undefined,picks:['a0']},
 ]) assert.throws(()=>validateCast({...body,...invalid},catalogue))
})

test('partial discussion exports coverage and supplied choices without inventing unfilled characters',()=>{
 const snapshot=makeSnapshot(validateCast({...body,roleIds:['r2'],picks:['a0']},catalogue),catalogue)
 const text=analysisPack(snapshot)
 assert.match(text,/Partial cast: 1 of 3 roles chosen/)
 assert.match(text,/Assess the selected roles only; do not invent or penalize unfilled roles/)
 assert.match(text,/1\. The partner\nOriginal performer: Not supplied\nProposed actor: First performer/)
 assert.doesNotMatch(text,/Unfilled lead|The rival|Second performer/)
 assert.match(text,/Do not output JSON/)
})

function savedCast(){
 const store=new TesterStore(':memory:')
 const owner={id:'owner',username:'owner'}
 store.db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(owner.id,owner.username,owner.username,'test','test')
 return {store,cast:store.save(owner,makeSnapshot(validateCast(body,catalogue),catalogue),true)}
}

test('partial cast scoring includes exact coverage and reads cached scores without ranking or new AI calls',async()=>{
 const {store,cast}=savedCast()
 try{
  let calls=0
  const generate=async(input:string)=>{
   calls++
   const request=JSON.parse(input)
   assert.deepEqual(request.coverage,{selectedRoles:2,totalRoles:3,partial:true})
   assert.deepEqual(request.cast.map((choice:{role:string;actor:string})=>[choice.role,choice.actor]),[['The partner','First performer'],['The rival','Second performer']])
   assert.doesNotMatch(input,/Unfilled lead/)
   return {scores:{best:74,hear:81},cost:0.001}
  }
  assert.equal(await readCastScores(store,cast),null)
  assert.equal(await scoreBoardCast(store,cast,generate),'ready')
  assert.deepEqual(await readCastScores(store,cast),{best:74,hear:81})
  assert.equal(await scoreBoardCast(store,cast,generate),'ready')
  assert.equal(calls,1)
  await assert.rejects(scoreBoardCast(store,{...cast,published:false},generate),/Only published/)
  assert.equal(calls,1)
 }finally{store.close()}
})

test('score reads reject missing, unfinished and invalid local or hosted results and never expose private scores',async()=>{
 const {store,cast}=savedCast()
 const hosted=Object.create(HostedStore.prototype) as HostedStore
 try{
  const cases:[string,unknown,unknown][]=[
   ['pending',{best:70,hear:80},null],
   ['failed',{best:70,hear:80},null],
   ['ready',{best:-1,hear:80},null],
   ['ready',{best:70,hear:101},null],
   ['ready',{best:70.1,hear:80},null],
   ['ready',{best:'70',hear:80},null],
   ['ready',{best:70},null],
   ['ready',null,null],
   ['ready',{best:0,hear:100},{best:0,hear:100}],
  ]
  const insert=store.db.prepare('INSERT OR REPLACE INTO feedback(key,status,created_at,day,reserved,model,result) VALUES(?,?,?,?,?,?,?)')
  for(const [status,result,expected] of cases){
   insert.run('board-v1:'+cast.id,status,'2026-11-23','2026-11-23',0,'test',JSON.stringify(result))
   hosted.rpc=async(action,payload)=>{assert.equal(action,'ai-read');assert.equal(payload?.key,'board-v1:'+cast.id);return {status,result}}
   assert.deepEqual(await readCastScores(store,cast),expected)
   assert.deepEqual(await readCastScores(hosted,cast),expected)
  }
  store.db.prepare('UPDATE feedback SET result=? WHERE key=?').run('malformed json','board-v1:'+cast.id)
  assert.equal(await readCastScores(store,cast),null)
  hosted.rpc=async()=>null
  assert.equal(await readCastScores(hosted,cast),null)
  const unavailable=new Proxy(hosted,{get(){throw Error('Private scores must not access storage')}})
  assert.equal(await readCastScores(unavailable,{...cast,published:false} as CastRecord),null)
 }finally{store.close()}
})

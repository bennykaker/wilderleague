import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {ballot,initialize,type Query} from '../lib/top-cast/ballot'
import {replacementMargin,type Action,type Property,type Direction} from '../lib/top-cast/model'

const pick=(id:string)=>({id,name:id,image:''})
const property:Property={slug:'a',title:'A',roles:[
  {id:'one',name:'One',choices:['A','B','C'].map(pick)},
  {id:'two',name:'Two',choices:['B','C'].map(pick)},
  {id:'three',name:'Three',choices:[]},
]}
function fixture(){
  const db=new DatabaseSync(':memory:')
  const query:Query=(sql,...args)=>db.prepare(sql).all(...args) as ReturnType<Query>
  initialize(query)
  return {db,request:(member='',action?:Action)=>ballot(query,{property,member,action})}
}
const vote=(direction:Direction,actor='A'):Action=>({kind:'vote',role:'one',actor,direction})

test('one ballot per member and pairing, switch, clear and anonymous reads',()=>{
  const {db,request}=fixture()
  try{
    assert.equal(request('',vote(1)).status,401)
    assert.equal(request('a',vote(1)).board.roles[0].up,1)
    assert.equal(request('a',vote(1)).board.roles[0].up,1)
    const switched=request('a',vote(-1)).board.roles[0]
    assert.deepEqual([switched.up,switched.down,switched.mine],[0,1,-1])
    assert.equal(request().board.roles[0].mine,0)
    assert.equal(request('a',vote(0)).board.roles[0].down,0)
  }finally{db.close()}
})

test('net threshold promotes the next unoccupied actor exactly once and rejects stale votes',()=>{
  const {db,request}=fixture()
  try{
    request('support',vote(1))
    for(let i=0;i<replacementMargin;i++)request('down'+i,vote(-1))
    assert.equal(request().board.roles[0].actor?.id,'A')
    const replaced=request('one-more',vote(-1)).board
    assert.deepEqual(replaced.roles.map(r=>r.actor?.id),['C','B',undefined])
    assert.deepEqual([replaced.roles[0].up,replaced.roles[0].down,replaced.roles[0].mine],[0,0,0])
    assert.equal(request('one-more',vote(-1)).status,409)
    assert.equal(request('other',{kind:'nominate',role:'one',pick:pick('A')}).status,409)
    for(let i=0;i<replacementMargin;i++)request('n'+i,vote(-1,'C'))
    assert.equal(request().board.roles[0].actor,null)
    assert.equal(request('new',{kind:'nominate',role:'one',pick:pick('D')}).board.roles[0].actor?.id,'D')
  }finally{db.close()}
})

test('new nominations open empty roles and cannot displace an incumbent before voting',()=>{
  const {db,request}=fixture()
  try{
    assert.equal(request('m',{kind:'nominate',role:'three',pick:pick('D')}).board.roles[2].actor?.id,'D')
    const result=request('m',{kind:'nominate',role:'one',pick:pick('E')})
    assert.deepEqual(result.board.roles.map(r=>r.actor?.id),['A','B','D'])
    assert.equal(result.board.roles[0].next?.id,'E')
    assert.equal(request('m',{kind:'nominate',role:'one',pick:pick('B')}).status,409)
  }finally{db.close()}
})

test('unsubmitted supporting roles get distinct opening actors and backups without taking a curated lead',async()=>{
  const {completeOpeningLineup}=await import('../lib/top-cast/opening-lineup')
  const actors=Array.from({length:30},(_,i)=>({...pick('candidate-'+i),image:'photo',knownFor:'A Film',biography:'',nationality:'',ethnicity:i%2?'Black':'white'}))
  const roles=[{id:'unknown',name:'Supporting role',choices:[]},{id:'tracy',name:'Tracy Jordan',choices:[actors[1]]}]
  const source=new Map(roles.map(r=>[r.id,{id:r.id,name:r.name,description:'',originalActor:''}]))
  completeOpeningLineup('30-rock','30 Rock',roles,source,actors)
  assert.equal(roles[1].choices[0].id,actors[1].id)
  assert.ok(roles.every(r=>r.choices.length>=3))
  assert.ok(!roles[0].choices.some(a=>a.id===actors[1].id))
  assert.ok(roles[1].choices.every(p=>actors.find(a=>a.id===p.id)?.ethnicity==='Black'))
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {initialize,play} from '../lib/throwdown/game'
import {weekOf,type Command} from '../lib/throwdown/model'
import type {Query} from '../lib/top-cast/ballot'
const now=new Date('2026-11-25T12:30:00Z')
const lineup=(id:string)=>({id,picks:[{role:'Chief Brody',actor:'Bill Hader',image:''}],pitch:id})
function setup(){
 const db=new DatabaseSync(':memory:')
 const q:Query=(sql,...args)=>db.prepare(sql).all(...args) as ReturnType<Query>
 initialize(q)
 const run=(cmd:Command,at=now,random=()=>.8)=>play(q,cmd,at,random)
 run({kind:'seed',arena:{id:'jaws',title:'Jaws',label:'Reboot'},houses:['h1','h2','h3'].map(lineup)})
 const add=(id:string,owner:string)=>run({kind:'enter',arena:'jaws',owner,name:owner,cast:lineup(id)})
 const pair=(member:string,at=now)=>run({kind:'pair',arena:'jaws',member},at).pair!
 const record=(owner:string,at=now)=>run({kind:'record',owner,ids:[]},at)
 return {db,run,add,pair,record}
}

test('ballots are private to each voter, reveal no scores until a vote, and persist on refresh',()=>{
 const {db,run,add,pair,record}=setup()
 try{
  add('a','Alice');add('b','Ben');add('c','Carol')
  const first=pair('Alice');assert.ok(first.id);assert.ok(!first.entries.some(e=>e.name==='Alice'));assert.deepEqual(first,pair('Alice'))
  assert.ok(!JSON.stringify(first).includes('votes'));assert.equal(run({kind:'react',member:'Alice',id:first.id,emoji:'👏'}).status,409)
  const chosen=first.entries[0].id
  assert.equal(run({kind:'vote',member:'Ben',id:first.id,choice:chosen}).status,404)
  assert.equal(run({kind:'vote',member:'Alice',id:first.id,choice:'a'}).status,400)
  const vote={kind:'vote' as const,member:'Alice',id:first.id,choice:chosen}
  assert.deepEqual(run(vote).receipt!.votes,[1,0]);assert.deepEqual(run(vote).receipt!.votes,[1,0])
  assert.equal(run({...vote,choice:first.entries[1].id}).status,409)
  assert.equal(record(first.entries[0].name).record?.wins,1)
  assert.equal(record(first.entries[1].name).record?.losses,1)
  assert.equal(run({kind:'react',member:'Alice',id:first.id,emoji:'nope'}).status,400)
  const react=(emoji:string)=>run({kind:'react',member:'Alice',id:first.id,emoji}).receipt!
  assert.deepEqual(react('👏').counts,{'👏':1});assert.deepEqual(react('🎯').counts,{'🎯':1});assert.deepEqual(react('').counts,{})
  const seen=new Set([first.entries.map(e=>e.id).sort().join('/')])
  for(let i=0;i<20;i++){const next=pair('Alice');if(!next)break
    const key=next.entries.map(e=>e.id).sort().join('/');assert.ok(!seen.has(key));seen.add(key)
    assert.ok(!next.entries.some(e=>e.name==='Alice'));run({kind:'vote',member:'Alice',id:next.id,choice:next.entries[0].id})
  }
  assert.equal(seen.size,10);assert.equal(pair('Alice'),null)
  assert.ok(pair('someone else'));assert.equal(record('Alice').record?.wins,0)
 }finally{db.close()}
})

test('House rounds never affect a member record and weekly high fives require a member victory',()=>{
 const {db,run,add,pair,record}=setup()
 try{
  add('a','Alice')
  const exhibition=pair('voter');assert.ok(exhibition.exhibition)
  run({kind:'vote',member:'voter',id:exhibition.id,choice:exhibition.entries[0].id})
  assert.deepEqual(record('Alice').record,{wins:0,losses:0})
  add('b','Ben');add('a2','Alice')
  const matchup=pair('second');assert.equal(matchup.exhibition,false)
  assert.notEqual(matchup.entries[0].name,matchup.entries[1].name)
  const choice=matchup.entries.find(e=>e.name==='Alice')!.id
  run({kind:'vote',member:'second',id:matchup.id,choice})
  assert.deepEqual(record('Alice').awards,[])
  const nextWeek=new Date('2026-11-30T00:00:00Z')
  assert.equal(weekOf(nextWeek),'2026-11-30')
  assert.equal(record('Alice',nextWeek).awards?.[0]?.castId,choice)
  assert.deepEqual(record('Ben',nextWeek).awards,[])
  assert.equal(run({kind:'vote',member:'second',id:matchup.id,choice},nextWeek).status,409)
  assert.ok(pair('second',nextWeek))
 }finally{db.close()}
})

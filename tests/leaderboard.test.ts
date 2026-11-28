import {test} from 'node:test'
import assert from 'node:assert/strict'
import {TesterStore} from '../lib/tester/store'
import {projectVote} from '../lib/tester/leaderboard'
import {scoreBoardCast} from '../lib/tester/board-judge'
import type {CastSnapshot} from '../lib/tester/model'

const snapshot:CastSnapshot={
  challenge:{id:'featured',title:'Pilot',season:'First',rule:'Reboot',source:'',pool:'all',
    roles:[{id:'one',name:'Lead',description:'Lead performer',originalActor:''}]},
  actors:[{id:'a',name:'Performer',image:'',knownFor:'',biography:'',nationality:''}],pitch:''
}
function setup() {
  const store=new TesterStore(':memory:')
  function account(id:string){
    store.db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(id,id,id,'test','test')
    return {id,username:id}
  }
  const owner=account('owner')
  return {store,account,owner,cast:store.save(owner,snapshot,true)}
}
test('optimistic counts match stored votes when switching, repeating and clearing',()=>{
  const {store,account,cast}=setup()
  try{
    const voter=account('reader')
    store.vote(account('earlier'),cast.id,'best',1)
    let tally=store.board('featured','best',voter.id)[0].rating!
    for(const direction of [1,-1,-1,0,0,1] as const){
      const expected=projectVote(tally,direction)
      tally=store.vote(voter,cast.id,'best',direction).rating
      assert.deepEqual(tally,expected)
    }
    assert.deepEqual(store.board('featured','hear',voter.id)[0].rating,{up:0,down:0,mine:0})
  }finally{store.close()}
})

test('scoring honors the existing shared daily feedback budget',async()=>{
  const {store,cast}=setup()
  try {
    store.db.prepare("INSERT INTO feedback(key,status,created_at,day,reserved,model) VALUES('old','pending',datetime('now'),date('now'),2,'test')").run()
    let called=false
    await assert.rejects(scoreBoardCast(store,cast,async()=>{called=true;throw Error()}),/budget/)
    assert.equal(called,false)
  }finally{store.close()}
})

test('both category boards rank all eligible casts before showing their top 50',async()=>{
  const {store,owner,account,cast}=setup()
  try {
    for(let i=0;i<51;i++) store.save(owner,{...snapshot,pitch:'Version '+i},true)
    const late=store.save(owner,{...snapshot,pitch:'Latest'},true)
    await scoreBoardCast(store,cast,async()=>({scores:{best:95,hear:20},cost:0}))
    await scoreBoardCast(store,late,async()=>({scores:{best:95,hear:20},cost:0}))
    const one=account('one'),two=account('two'),three=account('three')
    store.vote(one,late.id,'best',1);store.vote(two,late.id,'best',1);store.vote(three,cast.id,'best',1)
    store.vote(one,cast.id,'hear',1);store.vote(two,cast.id,'hear',1);store.vote(three,late.id,'hear',1)
    const best=store.board('featured','best')
    assert.equal(best.length,50)
    assert.deepEqual(best.slice(0,2).map(row=>row.id),[late.id,cast.id])
    assert.deepEqual(store.board('featured','hear').slice(0,2).map(row=>row.id),[cast.id,late.id])
  } finally {store.close()}
})

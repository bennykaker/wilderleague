import test from 'node:test'
import assert from 'node:assert/strict'
import {MatchQueue} from '../lib/competition/match-queue'
import {matchupKey,type Match,type MatchBatch} from '../lib/competition/model'

function round(id:string):Match {
  const card=(letter:string)=>({id:id+letter,roleCount:1,name:'House cast',house:true,picks:[],pitch:''})
  return {title:id,titleKey:id,mode:'Reboot',brief:'',medium:'show',cards:[card('a'),card('b')],ticket:id}
}
const batch=(...ids:string[]):MatchBatch=>({match:ids.length?round(ids[0]):null,upcoming:ids.slice(1).map(round),signedIn:true,books:[]})

test('the first pair displays while three more load, and buffered votes can advance during refill',async()=>{
  const calls:{count:number;held:string[];resolve:(batch:MatchBatch)=>void}[]=[]
  const queue=new MatchQueue((count,held)=>new Promise(resolve=>calls.push({count,held,resolve})),()=>{})
  const first=queue.next()
  calls[0].resolve(batch('1'))
  assert.equal((await first).match?.title,'1')
  assert.deepEqual(calls.map(c=>c.count),[1,3])
  assert.deepEqual(calls[1].held,[matchupKey(round('1'))])
  const second=queue.next()
  calls[1].resolve(batch('2','3','4'))
  assert.equal((await second).match?.title,'2')
  assert.equal((await queue.next()).match?.title,'3')
  assert.deepEqual(calls[2].held,['3a|3b','4a|4b'])
  assert.equal((await queue.next()).match?.title,'4')
  calls[2].resolve(batch('5'))
  assert.equal((await queue.next()).match?.title,'5')
  assert.equal((await queue.next()).match,null)
})
test('switching voters or filters discards a late preload',async()=>{
  let resolve!: (b:MatchBatch)=>void
  const warmed:Match[][]=[]
  const queue=new MatchQueue(async count=>count===1?batch('opening'):new Promise(r=>{resolve=r}),m=>warmed.push(m))
  await queue.next()
  const pending=queue.next()
  queue.close()
  resolve(batch('old'))
  await assert.rejects(pending,{name:'AbortError'})
  assert.deepEqual(warmed,[])
})

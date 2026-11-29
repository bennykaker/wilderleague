import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {createTesterApi} from '../lib/tester/api'
import {TesterStore} from '../lib/tester/store'
import {houseId} from '../lib/tester/board-programme'
import {starterCatalogue as catalogue} from '../lib/tester/starter-catalogue'
import type {Challenge,User} from '../lib/tester/model'
import type {Match,Room} from '../lib/competition/model'

test('head-to-head ballots and Hear Me Out each feed their own public rankings',async()=>{
  const store=new TesterStore(':memory:'),cwd=process.cwd(),dir=mkdtempSync(path.join(tmpdir(),'wl-ratings-'))
  process.chdir(dir)
  try{
    const api=createTesterApi(store,async()=>catalogue)
    const get=(route:string,cookie='')=>api(new Request('https://test.example/api/preview/'+route,{headers:{cookie}}))
    const post=(body:unknown,cookie='')=>api(new Request('https://test.example/api/preview/rate-casts',{method:'POST',
      headers:{cookie,origin:'https://test.example','content-type':'application/json'},body:JSON.stringify(body)}))
    const match=async(cookie=''):Promise<Match|null>=>(await (await get('rate-casts',cookie)).json()).match
    const room=async():Promise<Room>=>(await (await get('best-cast-room')).json())
    const member=await store.register('Director','a sufficiently long passphrase'),voter=await store.register('MovieFan','another very long passphrase')
    const cookie=(u:User)=>'wl_tester_session='+store.session(u)
    const viewer=cookie(voter),owner=cookie(member)
    const guest=store.createGuest(),guestCookie='wl_guest_session='+store.session(guest)
    const challenge:Challenge={...catalogue.challenges[0],id:'custom',title:'Test movie',season:'Movie',pool:'all',roles:[catalogue.challenges[0].roles[0]]}
    const save=(u:User,n:number,published=true,title=challenge.title)=>store.save(u,{challenge:{...challenge,title},actors:[catalogue.actors[n]],pitch:''},published)
    const a=save(member,0),b=save(guest,1)
    save(voter,2,false);save(guest,3,true,'A different movie')
    assert.equal(await match(owner),null)
    assert.equal(await match(guestCookie),null)
    const offer=(await match())!
    assert.deepEqual(offer.cards.map(c=>c.id).sort(),[a.id,b.id].sort())
    assert.equal(offer.cards.find(c=>c.id===b.id)?.name,'Guest caster')
    const base={ids:offer.cards.map(c=>c.id),ticket:offer.ticket}
    const vote={...base,type:'choose',cast:a.id},hear={...base,type:'hear',cast:b.id,enabled:true}
    assert.equal((await post(vote)).status,401)
    assert.equal((await post(vote,owner)).status,409)
    assert.equal((await post(vote,viewer+'; '+guestCookie)).status,409)
    assert.equal((await post({...vote,ticket:'no-ticket'},viewer)).status,409)
    for(let i=0;i<2;i++)assert.equal((await post(hear,viewer)).status,200)
    assert.equal((await room()).best.length,0)
    assert.deepEqual((await match(viewer))?.heard,[b.id])
    for(let i=0;i<2;i++)assert.equal((await post(vote,viewer)).status,200)
    assert.equal((await post({...vote,cast:b.id},viewer)).status,409)
    assert.equal(await match(viewer),null)
    assert.deepEqual((await room()).best.map(r=>[r.id,r.wins,r.played]),[[a.id,1,1]])
    assert.deepEqual((await room()).hear.map(r=>[r.id,r.hear]),[[b.id,1]])
    assert.equal((await post({...hear,enabled:false},viewer)).status,200)
    assert.deepEqual((await room()).hear,[])
    store.db.prepare("INSERT INTO users VALUES(?,?,?,'','')").run(houseId,'House','house')
    const house=save({id:houseId,username:'House'},4)
    const other=(await match(viewer))!
    assert(other.cards.some(c=>c.id===house.id&&c.house&&c.name==='House cast'))
    const pickHouse={ids:other.cards.map(c=>c.id),ticket:other.ticket,cast:house.id}
    assert.equal((await post({...pickHouse,type:'choose'},viewer)).status,200)
    assert.equal((await post({...pickHouse,type:'hear',enabled:true},viewer)).status,200)
    assert(!(await room()).best.some(c=>c.house))
    assert.deepEqual((await room()).house.map(c=>[c.id,c.wins]),[[house.id,1]])
    assert.equal((await room()).hear[0].house,true)
  }finally{store.close();process.chdir(cwd);rmSync(dir,{recursive:true,force:true})}
})

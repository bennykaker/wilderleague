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

test('head-to-head picks rank public casts and retired reactions cannot count as votes',async()=>{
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
    const save=(u:User,n:number,published=true,title=challenge.title)=>store.save(u,{challenge:{...challenge,title},actors:[catalogue.actors[n]],pitch:u.id===member.id?'Member note':''},published)
    const a=save(member,0),b=save(guest,1)
    save(voter,2,false);save(guest,3,true,'A different movie')
    assert.equal(await match(owner),null)
    assert.equal(await match(guestCookie),null)
    const offer=(await match())!
    assert.deepEqual(offer.cards.map(c=>c.id).sort(),[a.id,b.id].sort())
    assert.equal(offer.cards.find(c=>c.id===b.id)?.name,'Guest caster')
    assert.equal(offer.cards.find(c=>c.id===a.id)?.pitch,'Member note')
    assert.equal(offer.mode,'Reboot')
    assert.equal(offer.cards[0].roleCount,1)
    const base={ids:offer.cards.map(c=>c.id),ticket:offer.ticket}
    const vote={...base,type:'choose',cast:a.id},hear={...base,type:'hear',cast:b.id,enabled:true}
    assert.equal((await post(vote)).status,401)
    assert.equal((await post(vote,owner)).status,409)
    assert.equal((await post(vote,viewer+'; '+guestCookie)).status,409)
    assert.equal((await post({...vote,ticket:'no-ticket'},viewer)).status,409)
    assert.equal((await post(hear,viewer)).status,410)
    assert.equal((await room()).best.length,0)
    for(let i=0;i<2;i++)assert.equal((await post(vote,viewer)).status,200)
    assert.equal((await post({...vote,cast:b.id},viewer)).status,409)
    assert.equal(await match(viewer),null)
    assert.deepEqual((await room()).best.map(r=>[r.id,r.wins,r.played]),[[a.id,1,1]])
    store.db.prepare("INSERT INTO users VALUES(?,?,?,'','')").run(houseId,'House','house')
    const house=store.save({id:houseId,username:'House'},{challenge,actors:[catalogue.actors[4]],pitch:'Legacy House text'},true)
    assert.equal(store.cast(house.id)!.snapshot.pitch,'')
    const other=(await match(viewer))!
    assert(other.cards.some(c=>c.id===house.id&&c.house&&c.name==='House cast'&&c.pitch===''))
    const pickHouse={ids:other.cards.map(c=>c.id),ticket:other.ticket,cast:house.id}
    assert.equal((await post({...pickHouse,type:'choose'},viewer)).status,200)
    assert(!(await room()).best.some(c=>c.house))
    assert.deepEqual((await room()).house.map(c=>[c.id,c.wins]),[[house.id,1]])
  }finally{store.close();process.chdir(cwd);rmSync(dir,{recursive:true,force:true})}
})

test('voters can skip whole titles and select comparable books separately from screen adaptations',async()=>{
  const store=new TesterStore(':memory:'),cwd=process.cwd(),dir=mkdtempSync(path.join(tmpdir(),'wl-format-'))
  process.chdir(dir)
  try{
    const api=createTesterApi(store,async()=>catalogue)
    const users=[store.createGuest(),store.createGuest(),store.createGuest()]
    const add=(id:string,title:string,season:string,kind?:string,published=true,count=2)=>{
      const challenge={...catalogue.challenges[0],pool:'all',id,title,season,libraryType:kind,roles:catalogue.challenges[0].roles.slice(0,1)}
      users.slice(0,count).forEach((user,i)=>store.save(user,{challenge,actors:[catalogue.actors[i]],pitch:''},published))
    }
    add('free:tv-guards','Guards! Guards!','Main cast','tv',true,3)
    add('custom','A film','Your movie · custom characters')
    add('free:book-terry-pratchett-guards-guards','Guards! Guards!','Terry Pratchett · Fantasy')
    add('custom','Another book','Your book · custom characters')
    add('custom','Private book','Your book · custom characters',undefined,false)
    add('custom','Solo book','Your book · custom characters',undefined,true,1)
    const ask=async(format:string,skipped:string[]=[],title?:string,extra:Record<string,unknown>={})=>{
      const response=await api(new Request('https://test.example/api/preview/rate-match',{method:'POST',
        headers:{origin:'https://test.example','content-type':'application/json'},body:JSON.stringify({format,skipped,title,...extra})}))
      assert.equal(response.status,200)
      return await response.json() as import('../lib/competition/model').MatchBatch
    }
    const first=(await ask('screen')).match!
    const second=(await ask('screen',[first.titleKey])).match!
    assert.notEqual(first.title,second.title)
    assert.deepEqual([first.medium,second.medium].sort(),['movie','show'])
    assert.equal((await ask('screen',[first.titleKey,second.titleKey])).match,null)
    const batch=await ask('screen',[],undefined,{count:3})
    const keys=[batch.match!,...batch.upcoming].map(m=>m.cards.map(c=>c.id).sort().join('|'))
    assert.equal(new Set(keys).size,3)
    const rest=await ask('screen',[],undefined,{count:3,excludePairs:keys})
    assert(rest.match&&!keys.includes(rest.match.cards.map(c=>c.id).sort().join('|')))
    assert.deepEqual(rest.upcoming,[])
    const {books}=await ask('books',[first.titleKey,second.titleKey])
    assert.deepEqual(books.map(b=>[b.title,b.author]),[['Another book',''],['Guards! Guards!','Terry Pratchett']])
    const selected=(await ask('books',[],books[1].key)).match!
    assert.equal(selected.title,'Guards! Guards!')
    assert.equal(selected.medium,'book')
    assert.deepEqual((await ask('books',[selected.titleKey])).books.map(b=>b.title),['Another book'])
    assert.equal((await ask('books',[selected.titleKey],selected.titleKey)).match,null)
    assert.equal((await ask('screen',[],selected.titleKey)).match,null)
    assert((await ask('books',[],selected.titleKey)).match)
    const room:Room=await (await api(new Request('https://test.example/api/preview/best-cast-room'))).json()
    assert.deepEqual([room.best,room.house],[[],[]])
  }finally{store.close();process.chdir(cwd);rmSync(dir,{recursive:true,force:true})}
})

test('partial lineups identify originals by role and align both replacement picks by character',async()=>{
  const {castCredits,comparisonRows}=await import('../lib/tester/cast-credits')
  const {customChallenge,customRoleInput}=await import('../lib/tester/library-client')
  const character=(id:string,name:string,originalActor:string,originalImage:string)=>({id,name,originalActor,originalImage,description:''})
  const sam=character('sam','Sam Malone','Ted Danson','/sam.webp'),diane=character('diane','Diane Chambers','Shelley Long','/diane.webp')
  const challenge={...catalogue.challenges[0],roles:[{...diane,originalImage:''}]}
  const [d]=castCredits({challenge,rosterRoles:[sam,diane],actors:[catalogue.actors[0]],pitch:''})
  const [s]=castCredits({challenge:{...challenge,roles:[sam]},actors:[catalogue.actors[1]],pitch:''})
  assert.equal(d.originalImage,'/diane.webp')
  assert.equal(d.originalActor,'Shelley Long')
  const oldRole=character('phil','Phil the Bar Patron','Phil Perlman','')
  const [historical]=castCredits({challenge:{...challenge,roles:[oldRole]},actors:[catalogue.actors[0]],pitch:''})
  assert.ok(historical.originalImage)
  const rows=comparisonRows([d],[s,{...d,actor:'Another pick'}])
  assert.deepEqual(rows.map(r=>[r.role,r.original?.originalActor,r.picks.map(p=>p?.actor??null)]),[
    ['Diane Chambers','Shelley Long',[d.actor,'Another pick']],['Sam Malone','Ted Danson',[null,s.actor]]])
  const custom=customChallenge({title:'Custom show',kind:'show',...customRoleInput('Sam Malone | Ted Danson\nNew character')})
  assert.deepEqual(custom.roles.map(r=>r.originalActor),['Ted Danson',''])
  const novel={...d,originalActor:'',originalImage:''}
  assert.equal(comparisonRows([novel],[novel])[0].original,undefined)
})

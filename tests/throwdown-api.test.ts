import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {TesterStore} from '../lib/tester/store'
import {starterCatalogue} from '../lib/tester/starter-catalogue'
import {createTesterApi} from '../lib/tester/api'
import type {Challenge} from '../lib/tester/model'

test('members can keep a cast private, enter it later, and vote through the actual routes',async()=>{
  const store=new TesterStore(':memory:'),original=process.cwd(),dir=mkdtempSync(path.join(tmpdir(),'wl-throwdown-'))
  // The standalone API preview stores its ballot database under the working directory.
  process.chdir(dir)
  const challenge:Challenge={id:'test-jaws',title:'Jaws',pool:'all',season:'Movie',rule:'Living actors',source:'',roles:[{id:'r1',name:'Chief Brody',originalActor:'',description:''}]}
  const catalogue={...starterCatalogue,challenges:[challenge],pools:{[challenge.id]:starterCatalogue.actors.map(a=>a.id)}}
  const api=createTesterApi(store,async()=>catalogue,async()=>challenge,async()=>catalogue,async()=>[challenge],async()=>'unavailable')
  function get(action:string,cookie=''){return api(new Request('https://test.example/api/preview/'+action,{headers:{cookie}}))}
  function post(action:string,body:unknown,cookie=''){return api(new Request('https://test.example/api/preview/'+action,{method:'POST',headers:{cookie,origin:'https://test.example','content-type':'application/json'},body:JSON.stringify(body)}))}
  const login=async(username:string)=>'wl_tester_session='+store.session(await store.register(username,'a good test passphrase'))
  try{
    const a=await login('Alice'),b=await login('Benjamin'),v=await login('Voter')
    const draft={challengeId:challenge.id,picks:[catalogue.actors[0].id],pitch:'Test these choices.',publish:false}
    assert.equal((await post('save',{...draft,publish:true,throwdown:true})).status,401)
    const save=await post('save',draft,a);assert.equal(save.status,200)
    const {cast}=await save.json()
    const room=async(cookie='')=>(await get('trophy-room?member=Alice',cookie)).json()
    assert.equal((await room()).casts.length,0);assert.equal((await room(a)).casts.length,1)
    assert.equal((await get('cast?id='+cast.id,b)).status,404)
    assert.equal((await post('publish',{id:cast.id,throwdown:true},b)).status,404)
    assert.equal((await post('publish',{id:cast.id,throwdown:true},a)).status,200)
    assert.deepEqual((await room()).entered,[cast.id])
    const entered=await post('save',{...draft,pitch:'Another take.',publish:true,throwdown:true},b)
    assert.equal(entered.status,200)
    const challengeUrl='throwdown?challenge='+challenge.id
    const preview=await (await get(challengeUrl)).json()
    assert.equal(preview.signedIn,false);assert.equal(preview.pair.id,'')
    let matched=false
    for(let i=0;i<10;i++){
      const {pair}=await (await get(challengeUrl,v)).json()
      if(!pair)break
      const choice=pair.entries.find((e:{name:string})=>e.name==='Alice')??pair.entries[0]
      const voted=await post('throwdown',{action:'vote',id:pair.id,choice:choice.id},v)
      assert.equal(voted.status,200);assert.equal((await voted.json()).receipt.votes.reduce((x:number,y:number)=>x+y,0),1)
      assert.equal((await post('throwdown',{action:'react',id:pair.id,emoji:'👏'},v)).status,200)
      if(!pair.exhibition){matched=true;break}
    }
    assert.ok(matched);assert.deepEqual((await room()).record,{wins:1,losses:0})
    const ownPair=await (await get(challengeUrl,a)).json();assert.ok(!ownPair.pair.entries.some((e:{name:string})=>e.name==='Alice'))
    assert.equal((await post('save',draft,a)).status,200)
    assert.equal((await room()).casts.length,1);assert.equal((await room(a)).casts.length,2)
  }finally{process.chdir(original);store.close();rmSync(dir,{recursive:true,force:true})}
})

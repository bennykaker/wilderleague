import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {TesterStore} from '../lib/tester/store'
import {starterCatalogue} from '../lib/tester/starter-catalogue'
import {createTesterApi} from '../lib/tester/api'
import type {Challenge} from '../lib/tester/model'

test('members can keep a cast private, enter it later, and vote on the shared cast',async()=>{
  const store=new TesterStore(':memory:'),original=process.cwd(),dir=mkdtempSync(path.join(tmpdir(),'wl-throwdown-'))
  // The standalone API preview stores its ballot database under the working directory.
  process.chdir(dir)
  const challenge:Challenge={id:'test-jaws',title:'Jaws',pool:'all',season:'Movie',rule:'Living actors',source:'',roles:[{id:'r1',name:'Chief Brody',originalActor:'',description:''}]}
  const catalogue={...starterCatalogue,challenges:[challenge],pools:{[challenge.id]:starterCatalogue.actors.map(a=>a.id)}}
  const api=createTesterApi(store,async()=>catalogue,async()=>challenge,async()=>catalogue,async()=>[challenge])
  function get(action:string,cookie=''){return api(new Request('https://test.example/api/preview/'+action,{headers:{cookie}}))}
  function post(action:string,body:unknown,cookie=''){return api(new Request('https://test.example/api/preview/'+action,{method:'POST',headers:{cookie,origin:'https://test.example','content-type':'application/json'},body:JSON.stringify(body)}))}
  const login=async(username:string)=>'wl_tester_session='+store.session(await store.register(username,'a good test passphrase'))
  try{
    const a=await login('Alice'),b=await login('Benjamin'),v=await login('Voter')
    const draft={challengeId:challenge.id,picks:[catalogue.actors[0].id],pitch:'Test these choices.',publish:false}
    assert.equal((await post('save',{...draft,publish:true,throwdown:true})).status,410)
    const save=await post('save',draft,a);assert.equal(save.status,200)
    const {cast}=await save.json()
    const room=async(cookie='')=>(await get('trophy-room?member=Alice',cookie)).json()
    assert.equal((await room()).casts.length,0);assert.equal((await room(a)).casts.length,1)
    assert.equal((await get('cast?id='+cast.id,b)).status,404)
    assert.equal((await post('publish',{id:cast.id},b)).status,404)
    assert.equal((await post('publish',{id:cast.id},a)).status,200)
    assert.equal((await room()).casts[0].published,true)
    const ballot={id:cast.id,category:'best',direction:1}
    assert.equal((await post('vote',ballot,a)).status,400)
    assert.equal((await post('vote',ballot,v)).status,200)
    assert.deepEqual((await (await get('cast?id='+cast.id,v)).json()).cast.rating,{up:1,down:0,mine:1})
    assert.equal((await get('throwdown')).status,410)
    assert.equal((await post('throwdown',{action:'vote'},v)).status,410)
    assert.equal((await post('save',draft,a)).status,200)
    assert.equal((await room()).casts.length,1);assert.equal((await room(a)).casts.length,2)
  }finally{process.chdir(original);store.close();rmSync(dir,{recursive:true,force:true})}
})

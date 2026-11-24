import {test} from 'node:test'
import assert from 'node:assert/strict'
import {analysisPack} from '../lib/tester/analysis-pack'
import type {CastSnapshot} from '../lib/tester/model'

const snapshot:CastSnapshot={
 challenge:{id:'test-show',title:'A New Ensemble',season:'Season 1',rule:'Living actors, any gender; use each actor once.',pool:'all',source:'https://example.org/roster',roles:[
  {id:'lead',name:'The lead',originalActor:'Original performer',description:'A guarded leader.'},
  {id:'partner',name:'The partner',originalActor:'Another performer',description:'An outspoken ally.'},
 ]},
 actors:[{id:'actor-a',name:'Performer One',image:'',knownFor:'A quiet drama',nationality:'',biography:''},{id:'actor-b',name:'Performer Two',image:'',knownFor:'An ensemble comedy',nationality:'',biography:''}],
 pitch:'Let the guarded leader be funny, and the comic role be serious.',
}

test('portable brief preserves the cast and rationale while requesting four prose perspectives without return metadata',()=>{
 const pack=analysisPack(snapshot,'https://example.org/cast')
 for(const value of [snapshot.challenge.title,snapshot.challenge.rule,snapshot.challenge.source,snapshot.pitch,'https://example.org/cast',...snapshot.challenge.roles.flatMap(r=>[r.name,r.originalActor,r.description]),...snapshot.actors.flatMap(a=>[a.name,a.knownFor])])assert.ok(pack.includes(value))
 for(const speaker of ['Casting director:','Producer:','Director:','Studio head:'])assert.ok(pack.includes(speaker))
 assert.match(pack,/natural prose/)
 assert.match(pack,/Do not output JSON/)
 assert.doesNotMatch(pack,/wilderleague-return-v1|BRING YOUR RESPONSE BACK|RETURN TEMPLATE|castId|roleId|originalActorId/)
 assert.deepEqual(snapshot.actors.map(a=>a.id),['actor-a','actor-b'])
})

test('a partial book cast exports only the selected character and handles missing catalogue context',()=>{
 const partial:CastSnapshot={...snapshot,challenge:{...snapshot.challenge,id:'book',literary:{kind:'book'},source:'',roles:[{...snapshot.challenge.roles[1],originalActor:'',description:''}]},actors:[{...snapshot.actors[1],knownFor:''}],pitch:''}
 const pack=analysisPack(partial)
 assert.match(pack,/1\. The partner\nOriginal performer: Not supplied\nProposed actor: Performer Two/)
 assert.match(pack,/Role brief: Not supplied/)
 assert.match(pack,/Selected catalogue credits: Not available/)
 assert.doesNotMatch(pack,/Performer One|The lead|Original performer\n|https:\/\/example.org/)
 assert.match(pack,/If you cannot research, say so briefly/)
})

import {HostedStore} from './hosted-store'
import {StoreError} from './store'
import type {SearchProvider} from './ai-search'
import type {Catalogue} from './model'
import {actorSearchKey,actorSearchModel,tokenCost} from './ai-models'
const allowed=()=>{if(process.env.WILDERLEAGUE_PUBLIC!=='1')throw new StoreError('Public AI is disabled.',403)}
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
export async function hostedSearch(store:HostedStore,cat:Catalogue,challengeId:unknown,query:unknown,userId:string|undefined,generate:SearchProvider){
 allowed();if(typeof query!=='string'||!query.trim()||query.length>200)throw new StoreError('Enter a description of up to 200 characters.')
 if(typeof challengeId!=='string'||!cat.challenges.some(c=>c.id===challengeId))throw new StoreError('Unknown challenge.')
 const q=query.trim().replace(/\s+/g,' '),key='search:'+actorSearchKey(q);let row=await store.rpc('ai-read',{key});const cached=!!row
 if(!row){
  if(!userId)throw new StoreError(`Sign in for new actor suggestions. Saved searches still work.`,401)
  if(!process.env.ANTHROPIC_API_KEY)throw new StoreError('Actor Type search is unavailable.',503)
  const claim=await store.rpc('ai-reserve',{key,kind:'search',user:userId,reserved:tokenCost(actorSearchModel,12000,actorSearchModel.maxOutputTokens),model:actorSearchModel.id});row=claim.row
  if(claim.claimed){let cost:number|null=null;try{const r=await generate(q);cost=r.cost;const idea=r.idea;if(typeof idea.interpretation!=='string'||idea.interpretation.length>700||!Array.isArray(idea.suggestions)||idea.suggestions.length>24||idea.suggestions.some(s=>typeof s.name!=='string'||typeof s.reason!=='string'||s.name.length>150||s.reason.length>300))throw Error('Invalid output');await store.rpc('ai-finish',{key,status:'ready',result:idea,cost});row={status:'ready',result:idea}}catch{await store.rpc('ai-finish',{key,status:'failed',result:null,cost});throw new StoreError('Actor Type search could not complete. It will not be charged again automatically.',503)}}
 }
 if(row.status!=='ready')throw new StoreError(row.status==='pending'?'This search is already running. Try again shortly.':'This search could not complete. It will not be charged again automatically.',409)
 const idea=row.result as {interpretation:string;suggestions:{name:string;reason:string}[]},pool=new Set(cat.pools[challengeId]),seen=new Set<string>()
 const matches=idea.suggestions.flatMap(s=>{const a=cat.actors.find(a=>pool.has(a.id)&&normalize(a.name)===normalize(s.name));if(!a||seen.has(a.id))return [];seen.add(a.id);return[{id:a.id,reason:s.reason}]})
 return {interpretation:idea.interpretation,matches,cached}
}

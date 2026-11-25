import {clientAddress} from './client-address'
import {fitsEditorialCast} from './editorial-casting'
import {challengeActorIds} from './casting-pool'
import {programmeRoster,houseId} from './board-programme'
import {hasLeaderboard} from './leaderboard'
import {literaryChallenge} from './books'
import {readCastScores,scoreBoardCast} from './board-judge'
import type {CastRecord} from './model'
import {HostedStore} from './hosted-store'
import {aiSearch} from './ai-search'
import {customChallenge,withChallenge,fetchLibraryChallenge,getLibraryIndex} from './library'
import type {Catalogue,Challenge} from './model'
import {makeSnapshot,validateCast} from './model'
import {StoreError,type TesterStore} from './store'
import {analysisPack,castImage} from './exports'
const COOKIE='wl_tester_session',GUEST_COOKIE='wl_guest_session'
function token(req:Request,name=COOKIE){return req.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)}
function json(body:unknown,status=200,headers:Record<string,string>={}){return Response.json(body,{status,headers:{'Cache-Control':'no-store',...headers}})}
export function createTesterApi(store:TesterStore|HostedStore,catalogue:()=>Promise<Catalogue>,resolveTitle=fetchLibraryChallenge,directory=catalogue,rosters:()=>Promise<Challenge[]>=async()=>(await catalogue()).challenges,judgeCast=scoreBoardCast){return async(req:Request)=>{
 try{
  const url=new URL(req.url),action=url.pathname.split('/api/preview/')[1]||''
  // Retire old tabs before reading accounts, catalogues or reserving any AI usage.
  if(action==='feedback'||action==='feedback-status')return json({error:'Built-in written reviews have been retired. Use “Take this cast to your AI” for a discussion in your favourite model.'},410)
  if(req.method==='GET'&&action==='titles')return json({titles:await getLibraryIndex()})
  if(req.method==='GET'&&action==='challenge-rosters')return json({challenges:await rosters()})
  const user=await store.user(token(req))
  const requireUser=()=>{if(!user)throw new StoreError('Sign in to save privately or vote.',401);return user}
  async function withScores(cast:CastRecord){
   try{return {...cast,scores:await readCastScores(store,cast)}}catch{return {...cast,scores:null}}
  }
  async function boardRoster(id:string) {
   if (!id || id==='custom') return
   const programme=programmeRoster(id)
   if(programme)return programme
   if (!id.startsWith('free:')) return (await catalogue()).challenges.find(c=>c.id===id)
   const slug=id.slice(5)
   if (!/^[a-z0-9-]{1,150}$/.test(slug)) return
   const book=literaryChallenge(slug)
   if (book) return book
   // Catalogue books can also have database-backed rosters.
   try {return await resolveTitle(slug)} catch {return}
  }
  if(req.method==='GET'){
   if(action==='title'){try{return json({challenge:await resolveTitle(url.searchParams.get('slug')||'')})}catch(e){throw new StoreError((e as Error).message,404)}}
   if(action==='throwdown'){
    const {openArena}=await import('../throwdown/service')
    return json(await openArena(url.searchParams.get('challenge'),user?.id??'',directory))
   }
   if(action==='trophy-room'){
    const name=url.searchParams.get('member')||requireUser().username
    if(!/^[A-Za-z0-9_]{3,24}$/.test(name))throw new StoreError('Member not found.',404)
    const at=url.searchParams.get('before'),id=url.searchParams.get('id')
    if((at||id)&&(!at||!/^\d{4}-\d{2}-\d{2}T[0-9:.+-]+Z?$/.test(at)||!id||!/^[a-f0-9-]{36}$/i.test(id)))throw new StoreError('Invalid page.')
    const page=await store.trophyPage(name,user?.id??'',at&&id?{at,id}:undefined)
    if(!page)throw new StoreError('Member not found.',404)
    const {throwdown}=await import('../throwdown/storage')
    const stats=await throwdown({kind:'record',owner:page.member.id,ids:page.casts.map(c=>c.id)})
    return json({...page,...stats,own:page.member.id===user?.id,member:{username:page.member.username,since:page.member.since}})
   }
   if(action==='me')return json({user})
   if(action==='catalogue')return json(await catalogue())
   if(action==='mine')return json({casts:await store.mine(requireUser())})
   if(action==='cast'){const cast=await store.cast(url.searchParams.get('id')||'',user?.id);if(!cast)throw new StoreError('Cast not found or not shared.',404);return json({cast:await withScores(cast)})}
   if(action==='board'){
    const id=url.searchParams.get('challenge')||'',category=url.searchParams.get('category')
    const roster=await boardRoster(id)
    if(!['best','hear'].includes(category||'')||!roster||!hasLeaderboard(roster))throw new StoreError('Unknown leaderboard.')
    const read=()=>store.board(id,category as 'best'|'hear',user?.id)
    let casts=await read()
    if(store instanceof HostedStore&&casts.length<50){
      if(await store.seedReviewedExamples(roster,casts))casts=await read()
      else if(id.startsWith('weekly:')&&!casts.some(c=>c.ownerId===houseId)){
        await store.seedWeekly(roster)
        casts=await read()
      }
    }
    casts=casts.filter(c=>c.ownerId!==houseId||fitsEditorialCast(c.snapshot))
    if(roster.pool!=='all' && casts.length){
      const allowed=new Set(challengeActorIds(await directory(),roster))
      casts=casts.filter(c=>c.snapshot.actors.every(actor=>allowed.has(actor.id)))
    }
    return json({casts})
   }
   throw new StoreError('Not found.',404)
  }
  if(req.method!=='POST')return json({error:'Method not allowed.'},405)
  if(req.headers.get('origin')!==`${url.protocol}//${req.headers.get('host')||url.host}`)throw new StoreError('Reload this preview page before trying again.',403)
  if(!req.headers.get('content-type')?.includes('application/json'))throw new StoreError('JSON required.',415)
  const raw=await req.text();if(raw.length>20000)throw new StoreError('Request too large.',413)
  let body:Record<string,unknown>;try{body=JSON.parse(raw)}catch{throw new StoreError('Invalid request.')}
  if(!body||typeof body!=='object'||Array.isArray(body))throw new StoreError('Invalid request.')
  // This local preview is not behind a trusted proxy. Ignore caller-supplied IP headers.
  const visitor=store instanceof HostedStore?(clientAddress(req)):'local-preview'
  const cookie=(value:string,age:number,name=COOKIE)=>`${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${url.protocol==='https:'?'; Secure':''}`
  if(action==='register'||action==='login'){
   await store.limit('auth:'+visitor,30,15*60000)
   if(action==='register')await store.limit('register:'+visitor,15,3600000)
   else await store.limit('login:'+String(body.username).toLowerCase(),10,15*60000)
   const account=action==='register'?await store.register(body.username,body.password):await store.login(body.username,body.password)
   return json({user:account},200,{'Set-Cookie':cookie(await store.session(account),14*86400)})
  }
  if(action==='logout'){await store.logout(token(req));return json({user:null},200,{'Set-Cookie':cookie('',0)})}
  async function castCatalogue(candidate:Record<string,unknown>=body){
   const programme=typeof candidate.challengeId==='string' && programmeRoster(candidate.challengeId)
   if(programme)return withChallenge(await directory(),programme)
   const freeCast=typeof candidate.challengeId==='string'&&candidate.challengeId.startsWith('free:')
   let cat=await (freeCast||candidate.challengeId==='custom'?directory:catalogue)()
   try{if(candidate.challengeId==='custom')cat=withChallenge(cat,customChallenge(candidate.custom));else if(typeof candidate.challengeId==='string'&&candidate.challengeId.startsWith('free:'))cat=withChallenge(cat,await resolveTitle(candidate.challengeId.slice(5)))}catch(e){throw new StoreError((e as Error).message)}
   return cat
  }
  if(action==='ai-search')return json(await aiSearch(store,await castCatalogue(),body.challengeId,body.query,user?.id))
  async function saved(cast:CastRecord|null,submitted:boolean,headers:Record<string,string>={}){
   if(!cast || !submitted)return json({cast},200,headers)
   // Sharing succeeds even if the daily AI budget is used up or judging fails.
   let judging:string
   try {judging=await judgeCast(store,cast)}
   catch(error){judging=error instanceof StoreError && error.status===429?'budget':'unavailable'}
   return json({cast:await withScores(cast),judging},200,headers)
  }
  if(action==='throwdown'){
   const voter=requireUser()
   if(typeof body.id!=='string'||body.id.length!==36)throw new StoreError('Select a current matchup.')
   const {throwdown}=await import('../throwdown/storage')
   await store.limit('throwdown:'+voter.id,180,60000)
   if(body.action==='vote'&&typeof body.choice==='string'&&body.choice.length<=64)return json(await throwdown({kind:'vote',member:voter.id,id:body.id,choice:body.choice}))
   if(body.action==='react'&&typeof body.emoji==='string')return json(await throwdown({kind:'react',member:voter.id,id:body.id,emoji:body.emoji}))
   throw new StoreError('Choose a cast or a reaction.')
  }
  async function enterIfRequested(roster:Challenge,write:()=>Promise<CastRecord|null>|CastRecord|null,submitted:boolean,headers:Record<string,string>={}){
   if(body.throwdown!==true)return saved(await write(),submitted,headers)
   requireUser()
   if(!submitted)throw new StoreError('Choose Throw it down to publish this cast.')
   const {prepareEntry,enterCast}=await import('../throwdown/service')
   const arena=await prepareEntry(roster,directory)
   const cast=await write()
   if(!cast)throw new StoreError('Cast not found.',404)
   await enterCast(arena,cast)
   return saved(cast,true,headers)
  }
  if(action==='save'){
   if(body.throwdown===true)requireUser()
   // Only public sharing can use a guest identity. It never grants account access.
   if(!user && body.publish!==true)requireUser()
   if(!user)await store.limit('guest-share:'+visitor,10,3600000)
   const cat=await castCatalogue();let input;try{input=validateCast(body,cat)}catch(e){throw new StoreError((e as Error).message)}
   let owner=user
   const headers:Record<string,string>={}
   if(!owner){
    owner=await store.guest(token(req,GUEST_COOKIE))
    if(!owner){
     await store.limit('guest-create:'+visitor,10,86400000)
     await store.limit('guest-create:site',500,86400000)
     owner=await store.createGuest()
     headers['Set-Cookie']=cookie(await store.session(owner),14*86400,GUEST_COOKIE)
    }
   }
   await store.limit('save:'+owner.id,30,3600000)
   const snapshot=makeSnapshot(input,cat),member=owner
   return await enterIfRequested(cat.challenges.find(c=>c.id===input.challengeId)!,()=>store.save(member,snapshot,input.publish),input.publish,headers)
  }
  if(action==='publish'){
   const owner=requireUser();if(typeof body.id!=='string')throw new StoreError('Invalid cast.')
   const existing=await store.cast(body.id,owner.id);if(!existing||existing.ownerId!==owner.id)throw new StoreError('Cast not found.',404)
   const c=existing.snapshot.challenge,candidate={challengeId:c.id,roleIds:c.roles.map(r=>r.id),picks:existing.snapshot.actors.map(a=>a.id),pitch:existing.snapshot.pitch,publish:true,custom:{title:c.title,kind:c.season.split(' ')[1],roles:(existing.snapshot.rosterRoles||c.roles).map(r=>r.name)}}
   const cat=await castCatalogue(candidate);try{validateCast(candidate,cat)}catch{throw new StoreError('This saved cast has choices that are no longer eligible. Open it and choose replacements before sharing.')}
   const id=body.id
   return await enterIfRequested(cat.challenges.find(r=>r.id===c.id)!,()=>store.publish(owner,id),true)
  }
  if(action==='vote'){
   const voter=requireUser();await store.limit('vote:'+voter.id,120,60000)
   const value=body.direction===undefined && typeof body.enabled==='boolean'?Number(body.enabled):body.direction
   if(typeof body.id!=='string'||!['best','hear'].includes(String(body.category))||(value!==-1 && value!==0 && value!==1))throw new StoreError('Invalid vote.')
   const entry=await store.cast(body.id,voter.id)
   if(!entry?.published)throw new StoreError('Cast not found.',404)
   const guest=await store.guest(token(req,GUEST_COOKIE))
   if(guest?.id===entry.ownerId)throw new StoreError('You cannot vote for your own cast.')
   const roster=entry.snapshot.challenge
   const legacyTitle=roster.id.startsWith('free:') && !roster.literary && !roster.libraryType
   if(!hasLeaderboard(legacyTitle?await boardRoster(roster.id):roster))
    throw new StoreError('This cast does not have a leaderboard.')
   return json({cast:await store.vote(voter,body.id,body.category as 'best'|'hear',value)})
  }
  if(action==='export-image'||action==='export-analysis'){
   await store.limit('export:'+(user?.id||visitor),30,600000)
   const cat=await castCatalogue();let input;try{input=validateCast({...body,publish:false},cat)}catch(e){throw new StoreError((e as Error).message)}
   const snapshot=makeSnapshot(input,cat),filename=input.challengeId
   if(action==='export-analysis')return new Response(analysisPack(snapshot),{headers:{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':`attachment; filename="${filename}-analysis.txt"`,'Cache-Control':'no-store'}})
   const png=await castImage(snapshot)
   return new Response(new Uint8Array(png),{headers:{'Content-Type':'image/png','Content-Disposition':`attachment; filename="${filename}-cast.png"`,'Cache-Control':'no-store'}})
  }
  throw new StoreError('Not found.',404)
 }catch(error){if(error instanceof StoreError)return json({error:error.message},error.status);console.error('Tester API failed:',error instanceof Error?error.name:'Error');return json({error:'The preview could not complete that request. Please try again.'},500)}
}}

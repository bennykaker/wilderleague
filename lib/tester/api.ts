import {isLaunchRoster,titleFormat} from './launch-casting'
import {matchFilter,openMatch,recordRating,bestCastRoom} from '../competition/service'
import {clientAddress} from './client-address'
import {fitsEditorialCast} from './editorial-casting'
import {houseId} from './board-programme'
import {hasLeaderboard} from './leaderboard'
import {literaryChallenge} from './books'
import type {CastRecord} from './model'
import {HostedStore} from './hosted-store'
import {aiSearch} from './ai-search'
import {customChallenge,withChallenge,fetchLibraryChallenge,getLibraryIndex,rebootSlug} from './library'
import type {Catalogue,Challenge} from './model'
import {makeSnapshot,validateCast} from './model'
import {StoreError,type TesterStore} from './store'
import {analysisPack,castImage} from './exports'
const COOKIE='wl_tester_session',GUEST_COOKIE='wl_guest_session'
function token(req:Request,name=COOKIE){return req.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)}
function json(body:unknown,status=200,headers:Record<string,string>={}){return Response.json(body,{status,headers:{'Cache-Control':'no-store',...headers}})}
export function createTesterApi(store:TesterStore|HostedStore,catalogue:()=>Promise<Catalogue>,resolveTitle=fetchLibraryChallenge,directory=catalogue,rosters:()=>Promise<Challenge[]>=async()=>(await catalogue()).challenges){return async(req:Request)=>{
 try{
  const url=new URL(req.url),action=url.pathname.split('/api/preview/')[1]||''
  // Retire old tabs before reading accounts, catalogues or reserving any AI usage.
  if(action==='board'&&/^(stunt|weekly):/.test(url.searchParams.get('challenge')??''))return json({error:'This leaderboard has closed.'},410)
  if(action==='board' && url.searchParams.get('category')==='hear')return json({error:'This voting category has been retired.'},410)
  if(action==='throwdown')return json({error:'Head-to-head voting has ended.'},410)
  if(action==='feedback'||action==='feedback-status')return json({error:'Built-in written reviews have been retired.'},410)
  if(req.method==='GET'&&action==='titles')return json({titles:(await getLibraryIndex()).filter(t=>titleFormat(t.type))})
  if(req.method==='GET'&&action==='challenge-rosters')return json({challenges:(await rosters()).filter(isLaunchRoster)})
  const user=await store.user(token(req))
  const requireUser=()=>{if(!user)throw new StoreError('Sign in to save privately or vote.',401);return user}
  async function boardRoster(id:string) {
   if (!id.startsWith('free:'))return
   const slug=id.slice(5)
   if (!/^[a-z0-9-]{1,150}$/.test(slug)) return
   const book=literaryChallenge(slug)
   if (book) return book
   // Catalogue books can also have database-backed rosters.
   try {return await resolveTitle(slug)} catch {return}
  }
  const guestId=async()=>(await store.guest(token(req,GUEST_COOKIE)))?.id??''
  if(req.method==='GET'){
   // Previously loaded voting pages access these arrays on every render.
   if(action==='rate-casts'){
    const page=await openMatch(store,user?.id??'',await guestId())
    return json({...page,match:page.match?{...page.match,heard:[]}:null})
   }
   if(action==='best-cast-room')return json({...await bestCastRoom(store),hear:[]})
   if(action==='title'){
    let roster:Challenge
    try{roster=await resolveTitle(rebootSlug(url.searchParams.get('slug')||''))}catch(e){throw new StoreError((e as Error).message,404)}
    if(!isLaunchRoster(roster))throw new StoreError('Choose a reboot or a book to cast.',410)
    return json({challenge:roster})
   }
   if(action==='trophy-room'){
    const name=url.searchParams.get('member')||requireUser().username
    if(!/^[A-Za-z0-9_]{3,24}$/.test(name))throw new StoreError('Member not found.',404)
    const at=url.searchParams.get('before'),id=url.searchParams.get('id')
    if((at||id)&&(!at||!/^\d{4}-\d{2}-\d{2}T[0-9:.+-]+Z?$/.test(at)||!id||!/^[a-f0-9-]{36}$/i.test(id)))throw new StoreError('Invalid page.')
    const page=await store.trophyPage(name,user?.id??'',at&&id?{at,id}:undefined)
    if(!page)throw new StoreError('Member not found.',404)
    return json({...page,own:page.member.id===user?.id,member:{username:page.member.username,since:page.member.since}})
   }
   if(action==='me')return json({user})
   if(action==='catalogue'){const cat=await catalogue();return json({...cat,challenges:cat.challenges.filter(isLaunchRoster)})}
   if(action==='mine')return json({casts:await store.mine(requireUser())})
   if(action==='cast'){const cast=await store.cast(url.searchParams.get('id')||'',user?.id);if(!cast)throw new StoreError('Cast not found or not shared.',404);return json({cast:cast.published?{...cast,rating:await store.voteTally(cast.id,'best',user?.id)}:cast,signedIn:!!user,own:cast.ownerId===user?.id||cast.ownerId===(await store.guest(token(req,GUEST_COOKIE)))?.id})}
   if(action==='board'){
    const id=url.searchParams.get('challenge')||'',category=url.searchParams.get('category')
    const roster=await boardRoster(id)
    if((category!==null&&category!=='best')||!roster||!hasLeaderboard(roster))throw new StoreError('Unknown leaderboard.')
    const read=()=>store.board(id,'best',user?.id)
    let casts=await read()
    if(store instanceof HostedStore&&casts.length<50&&await store.seedReviewedExamples(roster,casts))casts=await read()
    casts=casts.filter(c=>c.ownerId!==houseId||fitsEditorialCast(c.snapshot))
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
  if(action==='rate-match')return json(await openMatch(store,user?.id??'',await guestId(),matchFilter(body)))
  if(action==='rate-casts'){
   if(body.type==='hear')throw new StoreError('This voting option has been retired. Refresh the page to continue.',410)
   const member=requireUser()
   await store.limit('match-vote:'+member.id,120,60000)
   return json(await recordRating(store,member.id,await guestId(),body))
  }
  if(action==='register'||action==='login'){
   await store.limit('auth:'+visitor,30,15*60000)
   if(action==='register')await store.limit('register:'+visitor,15,3600000)
   else await store.limit('login:'+String(body.username).toLowerCase(),10,15*60000)
   const account=action==='register'?await store.register(body.username,body.password):await store.login(body.username,body.password)
   return json({user:account},200,{'Set-Cookie':cookie(await store.session(account),14*86400)})
  }
  if(action==='logout'){await store.logout(token(req));return json({user:null},200,{'Set-Cookie':cookie('',0)})}
  async function castCatalogue(candidate:Record<string,unknown>=body){
   if(typeof candidate.challengeId==='string'&&/^(weekly|stunt):/.test(candidate.challengeId))throw new StoreError('Challenges are closed. Choose a reboot or a book to cast.',410)
   const freeCast=typeof candidate.challengeId==='string'&&candidate.challengeId.startsWith('free:')
   let cat=await (freeCast||candidate.challengeId==='custom'?directory:catalogue)()
   try{if(candidate.challengeId==='custom')cat=withChallenge(cat,customChallenge(candidate.custom));else if(typeof candidate.challengeId==='string'&&candidate.challengeId.startsWith('free:'))cat=withChallenge(cat,await resolveTitle(candidate.challengeId.slice(5)))}catch(e){throw new StoreError((e as Error).message)}
   const roster=cat.challenges.find(c=>c.id===candidate.challengeId)
   if(roster&&!isLaunchRoster(roster))throw new StoreError('Choose a reboot or a book to cast.',410)
   return cat
  }
  if(action==='ai-search')return json(await aiSearch(store,await castCatalogue(),body.challengeId,body.query,user?.id))
  if(body.throwdown===true)throw new StoreError('Head-to-head voting has ended. Reload to choose public voting or a private cast.',410)
  if(action==='save'){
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
   return json({cast:await store.save(member,snapshot,input.publish)},200,headers)
  }
  if(action==='publish'){
   const owner=requireUser();if(typeof body.id!=='string')throw new StoreError('Invalid cast.')
   const existing=await store.cast(body.id,owner.id);if(!existing||existing.ownerId!==owner.id)throw new StoreError('Cast not found.',404)
   const c=existing.snapshot.challenge
   if(!isLaunchRoster(c))throw new StoreError('This cast is archived.',410)
   const candidate={challengeId:c.id,roleIds:c.roles.map(r=>r.id),picks:existing.snapshot.actors.map(a=>a.id),pitch:existing.snapshot.pitch,publish:true,custom:{title:c.title,kind:c.season.split(' ')[1],roles:(existing.snapshot.rosterRoles||c.roles).map(r=>r.name),originals:(existing.snapshot.rosterRoles||c.roles).map(r=>r.originalActor)}}
   const cat=await castCatalogue(candidate);try{validateCast(candidate,cat)}catch{throw new StoreError('This saved cast has choices that are no longer eligible. Open it and choose replacements before sharing.')}
   const id=body.id
   return json({cast:await store.publish(owner,id)})
  }
  if(action==='vote'){
   if(body.category==='hear')throw new StoreError('This voting category has been retired.',410)
   const voter=requireUser();await store.limit('vote:'+voter.id,120,60000)
   const value=body.direction===undefined && typeof body.enabled==='boolean'?Number(body.enabled):body.direction
   if(typeof body.id!=='string'||(body.category!==undefined&&body.category!=='best')||(value!==-1 && value!==0 && value!==1))throw new StoreError('Invalid vote.')
   const entry=await store.cast(body.id,voter.id)
   if(!entry?.published)throw new StoreError('Cast not found.',404)
   if(!isLaunchRoster(entry.snapshot.challenge))throw new StoreError('Voting for this cast has closed.',410)
   const guest=await store.guest(token(req,GUEST_COOKIE))
   if(guest?.id===entry.ownerId)throw new StoreError('You cannot vote for your own cast.')
   return json({cast:await store.vote(voter,body.id,'best',value)})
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

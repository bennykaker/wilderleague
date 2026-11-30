import {castingMedium,isLaunchRoster} from './launch-casting'
import type {Candidate} from '../competition/model'
import {houseId,weeklySource} from './board-programme'
import starters from '../../data/featured-starters.json'
import {fitsEditorialCast,reviewedPicks} from './editorial-casting'
import {houseCastId} from './house-cast-id'
import type {Challenge} from './model'
import type {BoardCategory,Vote} from './leaderboard'
import {isValidNewPassword,MAX_PASSWORD_LENGTH,passwordLengthMessage} from './password'
import {createServiceClient} from '../supabase/service'
import {randomBytes,randomUUID,createHash,scrypt as scryptCallback,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {castFingerprint,checkTrophyCursor,newMemberId,privateCopyFingerprint,StoreError,trophyCast,trophyMember,trophyPageSize,type TrophyCursor} from './store'
import type {CastRecord,CastSnapshot,User} from './model'
import {isGuestUsername,publicCasterName,publicCastRecord} from './guest'
const scrypt=promisify(scryptCallback),hash=(s:string)=>createHash('sha256').update(s).digest('hex')
export class HostedStore{
 readonly hosted=true
 client=createServiceClient()
 async rpc(action:string,payload:Record<string,unknown>={}){const {data,error}=await this.client.rpc('wl_beta_action',{action,payload});if(error){const msg=error.message;if(msg.startsWith('WL:'))throw new StoreError(msg.slice(3),/limit|Too many/.test(msg)?429:400);throw new Error('Hosted database operation failed: '+error.code)}return data}
 async limit(key:string,max:number,ms:number){await this.rpc('limit',{key:hash(key),max,ms})}
 async register(username:unknown,password:unknown):Promise<User>{
  if(typeof username!=='string'||! /^[A-Za-z0-9_]{3,24}$/.test(username))throw new StoreError('Use 3–24 letters, numbers or underscores for your username.')
  if(!isValidNewPassword(password))throw new StoreError(passwordLengthMessage)
  const id=newMemberId(),salt=randomBytes(16).toString('hex'),derived=await scrypt(password,salt,64) as Buffer
  await this.rpc('register',{id,username,salt,password_hash:derived.toString('hex')});return {id,username}
 }
 async createGuest():Promise<User>{
  const id=randomUUID(),username='guest:'+id
  await this.rpc('register',{id,username,salt:randomBytes(16).toString('hex'),password_hash:randomBytes(64).toString('hex')})
  return {id,username}
 }
 async login(username:unknown,password:unknown):Promise<User>{
  if(typeof username!=='string'||isGuestUsername(username)||typeof password!=='string'||password.length>MAX_PASSWORD_LENGTH)throw new StoreError('Invalid username or password.',401)
  const row=await this.rpc('login-record',{username:username.toLowerCase()}),derived=await scrypt(password,String(row?.salt||'00000000000000000000000000000000'),64) as Buffer
  if(!row||!timingSafeEqual(derived,Buffer.from(row.password_hash,'hex')))throw new StoreError('Invalid username or password.',401)
  return{id:row.id,username:row.username}
 }
 async session(user:User){const token=randomBytes(32).toString('hex');await this.rpc('session',{token:hash(token),user:user.id});return token}
 async user(token:string|undefined):Promise<User|null>{const user:User|null=token?await this.rpc('user',{token:hash(token)}):null;return user&&!isGuestUsername(user.username)?user:null}
 async guest(token:string|undefined):Promise<User|null>{const user:User|null=token?await this.rpc('user',{token:hash(token)}):null;return user&&isGuestUsername(user.username)?user:null}
 async logout(token:string|undefined){if(token)await this.rpc('logout',{token:hash(token)})}
 async save(user:User,snapshot:CastSnapshot,publish:boolean):Promise<CastRecord>{
  const base=castFingerprint(snapshot)
  let fingerprint=base
  for(;;){
   const id=await this.rpc('save',{id:randomUUID(),user:user.id,challenge:snapshot.challenge.id,snapshot,fingerprint,publish})
   const cast=await this.cast(id,user.id)
   if(!cast)throw new StoreError('The cast could not be loaded.',503)
   if(publish || !cast.published)return cast
   const latest=await this.client.from('wl_beta_casts').select('fingerprint,published').eq('user_id',user.id)
    .eq('challenge_id',snapshot.challenge.id).like('fingerprint',base+'.%').order('fingerprint',{ascending:false}).limit(1).maybeSingle()
   if(latest.error)throw new StoreError('The private cast could not be saved.',503)
   fingerprint=privateCopyFingerprint(base,latest.data)
  }
 }
 async cast(id:string,viewer=''):Promise<CastRecord|null>{const cast:CastRecord|null=await this.rpc('cast',{id,viewer});return cast?publicCastRecord(cast):null}
 async mine(user:User):Promise<CastRecord[]>{const casts:CastRecord[]=await this.rpc('mine',{viewer:user.id});return casts.map(publicCastRecord)}
 async trophyPage(username:string,viewerId:string,before?:TrophyCursor){
  checkTrophyCursor(before)
  if(!/^[a-z0-9_]{3,24}$/i.test(username))return null
  const account=await this.client.from('wl_beta_users').select('id,username').eq('username_key',username.toLowerCase()).neq('id',houseId).maybeSingle()
  if(account.error)throw new StoreError('The member profile could not be loaded.',503)
  if(!account.data)return null
  const member=trophyMember(account.data.id,account.data.username)
  let query=this.client.from('wl_beta_casts').select('id,challenge_id,created_at,published,snapshot')
   .eq('user_id',member.id).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(trophyPageSize+1)
  if(member.id!==viewerId)query=query.eq('published',true)
  if(before)query=query.or(`created_at.lt.${before.at},and(created_at.eq.${before.at},id.lt.${before.id})`)
  const {data,error}=await query
  if(error)throw new StoreError('Cast history could not be loaded.',503)
  const casts=data.slice(0,trophyPageSize).map(row=>trophyCast(row.id,row.challenge_id,row.created_at,row.published,row.snapshot))
  return {member,casts,more:data.length>trophyPageSize}
 }
 async competitionCandidates():Promise<Candidate[]>{
  const cache=process.env.WL_CLOUDFLARE==='1'?await caches.open('wilderleague-rating-field'):null
  const key='https://www.wilderleague.com/__worker-cache/public-rating-field-v5'
  const hit=await cache?.match(key)
  if(hit)return hit.json() as Promise<Candidate[]>
  const candidates:Candidate[]=[]
  const size=500
  let after=''
  for(;;){
   let query=this.client.from('wl_beta_casts').select('id,user_id,challenge_id,title:snapshot->challenge->>title,season:snapshot->challenge->>season,pool:snapshot->challenge->>pool,kind:snapshot->challenge->>libraryType,literary:snapshot->challenge->literary->>kind,lead:snapshot->actors->0->>name,role:snapshot->challenge->roles->0->>name,image:snapshot->actors->0->>image,originalActor:snapshot->challenge->roles->0->>originalActor,originalImage:snapshot->challenge->roles->0->>originalImage,account:wl_beta_users!wl_beta_casts_user_id_fkey(username)')
    .eq('published',true).order('id').limit(size)
   if(after)query=query.gt('id',after)
   const {data,error}=await query
   if(error)throw new StoreError('Public casts could not be loaded.',503)
   for(const row of data){
    if(!isLaunchRoster({id:row.challenge_id,pool:String(row.pool),libraryType:String(row.kind??'')}))continue
    const account=Array.isArray(row.account)?row.account[0]:row.account
    candidates.push({medium:castingMedium({id:row.challenge_id,season:String(row.season??''),libraryType:String(row.literary??row.kind??'')}),id:row.id,owner:row.user_id,challenge:row.challenge_id,title:String(row.title),season:String(row.season??''),lead:String(row.lead??''),role:String(row.role??''),image:String(row.image??''),originalActor:String(row.originalActor??''),originalImage:String(row.originalImage??''),name:publicCasterName(account.username)})
   }
   if(data.length<size){
    if(cache)await cache.put(key,Response.json(candidates,{headers:{'Cache-Control':'public, max-age=60'}}))
    return candidates
   }
   after=data[data.length-1].id
  }
 }
 async board(challengeId:string,category:BoardCategory,viewer=''):Promise<CastRecord[]>{
  const candidates:{id:string;created_at:string;up:number;down:number}[]=[]
  const pageSize=500
  for(let from=0;;from+=pageSize){
    const {data,error}=await this.client.from('wl_beta_casts')
      .select('id,created_at,up:wl_beta_votes(count),down:wl_beta_votes(count)')
      .eq('challenge_id',challengeId).eq('published',true)
      .eq('up.category',category).eq('up.direction',1).eq('down.category',category).eq('down.direction',-1)
      .order('created_at').order('id').range(from,from+pageSize-1)
    if(error)throw new StoreError('The leaderboard could not be loaded.',503)
    for(const c of data)candidates.push({...c,up:c.up[0].count,down:c.down[0].count})
    if(data.length<pageSize)break
  }
  // Stable ties keep the database's original creation order.
  const leaders=candidates.sort((a,b)=>(b.up-b.down)-(a.up-a.down)).slice(0,50)
  if(!leaders.length)return []
  const {data,error}=await this.client.from('wl_beta_casts').select('id,user_id,challenge_id,created_at,snapshot,account:wl_beta_users!wl_beta_casts_user_id_fkey(username),best:wl_beta_votes(count),hear:wl_beta_votes(count),mine:wl_beta_votes(category,direction)')
    .in('id',leaders.map(c=>c.id)).eq('published',true)
    .eq('best.category','best').eq('best.direction',1).eq('hear.category','hear').eq('hear.direction',1)
    .eq('mine.user_id',viewer||'00000000-0000-0000-0000-000000000000')
  if(error)throw new StoreError('The leaderboard could not be loaded.',503)
  const rows=new Map(data.map(c=>[c.id,c]))
  return leaders.flatMap(leader=>{
    const row=rows.get(leader.id)
    if(!row)return []
    const account=Array.isArray(row.account)?row.account[0]:row.account
    const my=(cat:BoardCategory)=>(row.mine.find(v=>v.category===cat)?.direction??0) as Vote
    return [publicCastRecord({id:row.id,ownerId:row.user_id,username:account.username,challengeId:row.challenge_id,
      createdAt:row.created_at,published:true,snapshot:row.snapshot,best:row.best[0].count,hear:row.hear[0].count,
      myBest:my('best')===1,myHear:my('hear')===1,rating:{up:leader.up,down:leader.down,mine:my(category)}})]
  })
 }
 async seedReviewedExamples(board:Challenge, casts:CastRecord[]) {
  if(!board.roles.some(role=>reviewedPicks(board.title,role.name)))return false
  const key=board.id.startsWith('weekly:')?weeklySource(board.id):board.id
  const slates:Record<string,{picks:string[]}[]>=starters.slates
  const actors:Record<string,CastSnapshot['actors'][number]>=starters.actors
  if(!key||!Object.hasOwn(slates,key))return false
  const rows=slates[key].map((slate,slot)=>{
    const snapshot={challenge:board,actors:slate.picks.map(id=>actors[id]),pitch:''}
    if(!fitsEditorialCast(snapshot))throw Error('Invalid editorial lineup for '+board.id)
    return {id:houseCastId(board.id,slot+5),user_id:houseId,challenge_id:board.id,
      fingerprint:'reviewed-v1-'+(slot+1),snapshot,published:true}
  })
  const present=new Set(casts.map(c=>c.id))
  const missing=rows.filter(row=>!present.has(row.id))
  if(!missing.length)return false
  const result=await this.client.from('wl_beta_casts').upsert(missing,{onConflict:'id',ignoreDuplicates:true})
  if(result.error)throw new StoreError('The featured example casts could not be loaded.',503)
  return true
 }
 async seedWeekly(week:Challenge){
  const slug=weeklySource(week.id)
  if(!slug)return
  const source='stunt:'+slug
  const {data,error}=await this.client.from('wl_beta_casts').select('snapshot,fingerprint')
    .eq('challenge_id',source).eq('user_id',houseId).eq('published',true)
  if(error)throw new StoreError('The weekly starter casts could not be loaded.',503)
  const rows=(data||[]).flatMap(row=>{
    const slot=/^house-v1-([1-5])$/.exec(row.fingerprint)
    const snapshot=row.snapshot as CastSnapshot
    if(!slot||!fitsEditorialCast(snapshot)||snapshot.challenge.roles.length!==week.roles.length||
      !week.roles.every((role,i)=>role.name===snapshot.challenge.roles[i].name))return []
    return [{id:houseCastId(week.id,Number(slot[1])-1),user_id:houseId,challenge_id:week.id,
      fingerprint:row.fingerprint,snapshot:{...snapshot,challenge:week,pitch:''},published:true}]
  })
  if(!rows.length)return
  const write=await this.client.from('wl_beta_casts').upsert(rows,{onConflict:'id',ignoreDuplicates:true})
  if(write.error)throw new StoreError('The weekly starters could not be published.',503)
 }
 async publish(user:User,id:string){await this.rpc('publish',{user:user.id,id});return await this.cast(id,user.id)}
 async vote(user:User,id:string,category:BoardCategory,value:Vote|boolean){
  const {error}=await this.client.rpc('wl_beta_set_vote',{voter:user.id,entry:id,board_category:category,choice:Number(value)})
  if(error)throw new StoreError(error.message.startsWith('WL:')?error.message.slice(3):'The vote could not be saved.',error.message.startsWith('WL:')?400:503)
  const [cast,rating]=await Promise.all([this.cast(id,user.id),this.voteTally(id,category,user.id)])
  if(!cast)throw new StoreError('Cast not found.',404)
  return {...cast,rating}
 }
 async voteTally(id:string,category:BoardCategory,viewer=''){
  const tally=await this.client.from('wl_beta_casts')
    .select('up:wl_beta_votes(count),down:wl_beta_votes(count),mine:wl_beta_votes(direction)')
    .eq('id',id).eq('up.category',category).eq('up.direction',1).eq('down.category',category).eq('down.direction',-1)
    .eq('mine.user_id',viewer||'00000000-0000-0000-0000-000000000000').eq('mine.category',category).single()
  if(tally.error)throw new StoreError('Unable to confirm the vote. Tap again to retry.',503)
  return {up:tally.data.up[0].count,down:tally.data.down[0].count,mine:(tally.data.mine[0]?.direction??0) as Vote}
 }
}

import {castCredits} from './cast-credits'
import {castingMedium,isLaunchRoster} from './launch-casting'
import type {Candidate} from '../competition/model'
import type {DatabaseSync} from 'node:sqlite'
import {randomBytes,randomUUID,createHash,scrypt as scryptCallback,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {mkdirSync} from 'node:fs'
import path from 'node:path'
import type {BoardCategory,Vote} from './leaderboard'
import {isValidNewPassword,MAX_PASSWORD_LENGTH,passwordLengthMessage} from './password'
import type {CastRecord,CastSnapshot,User} from './model'
import {isGuestUsername,publicCasterName,publicCastRecord} from './guest'
import {houseId} from './board-programme'
const scrypt=promisify(scryptCallback)
const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
export class StoreError extends Error{constructor(message:string,public status=400){super(message)}}

// A UUIDv7 stores the actual signup time in its first 48 bits. Both account stores
// already accept UUIDs. Older v4 accounts have no recorded registration date.
export function newMemberId(){
 const time=Date.now().toString(16).padStart(12,'0')
 return time.slice(0,8)+'-'+time.slice(8)+'-7'+randomUUID().slice(15)
}
export function trophyMember(id:string,username:string){
 const since=id[14]==='7' ? new Date(parseInt(id.slice(0,8)+id.slice(9,13),16)).toISOString() : null
 return {id,username,since}
}
export type TrophyCursor={at:string;id:string}
export function checkTrophyCursor(cursor:TrophyCursor|undefined){
 if(cursor && (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(cursor.at) ||
   !Number.isFinite(Date.parse(cursor.at)) || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(cursor.id)))
  throw new StoreError('Invalid cast history page.')
}
export function trophyCast(id:string,challengeId:string,createdAt:string,published:boolean,snapshot:CastSnapshot){
 const picks=castCredits(snapshot)
 return {id,challengeId,createdAt,published,...(!isLaunchRoster(snapshot.challenge)?{archived:true}:{}),title:snapshot.challenge.title,picks,pitch:snapshot.pitch||''}
}
export const trophyPageSize=24
export class TesterStore{
 db:DatabaseSync
 constructor(file:string){
  if(file!==':memory:')mkdirSync(path.dirname(file),{recursive:true,mode:0o700})
  const sqlite:typeof import('node:sqlite')=require('node:sqlite')
  this.db=new sqlite.DatabaseSync(file)
  this.db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT NOT NULL,username_key TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,password_hash TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS casts(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),challenge_id TEXT NOT NULL,snapshot TEXT NOT NULL,fingerprint TEXT NOT NULL,published INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,UNIQUE(user_id,challenge_id,fingerprint));
  CREATE TABLE IF NOT EXISTS votes(user_id TEXT NOT NULL REFERENCES users(id),cast_id TEXT NOT NULL REFERENCES casts(id),category TEXT CHECK(category IN ('best','hear')) NOT NULL,PRIMARY KEY(user_id,cast_id,category));
  CREATE TABLE IF NOT EXISTS limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS cast_challenge ON casts(challenge_id,published);
  CREATE INDEX IF NOT EXISTS casts_by_member_date ON casts(user_id,created_at DESC,id DESC);`)
  this.db.exec(`CREATE TABLE IF NOT EXISTS feedback(key TEXT PRIMARY KEY,status TEXT NOT NULL,created_at TEXT NOT NULL,day TEXT NOT NULL,reserved REAL NOT NULL,model TEXT NOT NULL,result TEXT,cost REAL);`)
  this.db.exec('BEGIN IMMEDIATE')
  try {
    if(!this.db.prepare('PRAGMA table_info(votes)').all().some(column=>column.name==='direction')) {
      this.db.exec('ALTER TABLE votes ADD COLUMN direction INTEGER NOT NULL DEFAULT 1 CHECK(direction IN (-1,1))')
    }
    this.db.exec('CREATE INDEX IF NOT EXISTS votes_by_cast ON votes(cast_id,category,direction); COMMIT')
  } catch (error) {
    this.db.exec('ROLLBACK')
    throw error
  }

 }
 limit(key:string,max:number,ms:number){
  const now=Date.now(),k=hash(key)
  this.db.prepare('INSERT INTO limits(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires<=? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END').run(k,now+ms,now,now)
  const row=this.db.prepare('SELECT count FROM limits WHERE key=?').get(k)!
  if(Number(row.count)>max)throw new StoreError('Too many attempts. Please try again later.',429)
 }
 async register(username:unknown,password:unknown):Promise<User>{
  if(typeof username!=='string'||! /^[A-Za-z0-9_]{3,24}$/.test(username))throw new StoreError('Use 3–24 letters, numbers or underscores for your username.')
  if(!isValidNewPassword(password))throw new StoreError(passwordLengthMessage)
  const id=newMemberId(),salt=randomBytes(16).toString('hex'),derived=await scrypt(password,salt,64) as Buffer
  try{this.db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(id,username,username.toLowerCase(),salt,derived.toString('hex'))}
  catch(e){if(String(e).includes('UNIQUE'))throw new StoreError('That username is already taken.',409);throw e}
  return{id,username}
 }
 createGuest():User{
  const id=randomUUID(),username='guest:'+id
  this.db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(id,username,username,randomBytes(16).toString('hex'),randomBytes(64).toString('hex'))
  return {id,username}
 }
 async login(username:unknown,password:unknown):Promise<User>{
  if(typeof username!=='string'||isGuestUsername(username)||typeof password!=='string'||password.length>MAX_PASSWORD_LENGTH)throw new StoreError('Invalid username or password.',401)
  const row=this.db.prepare('SELECT * FROM users WHERE username_key=?').get(username.toLowerCase())
  const derived=await scrypt(password,String(row?.salt||'00000000000000000000000000000000'),64) as Buffer
  if(!row||!timingSafeEqual(derived,Buffer.from(String(row.password_hash),'hex')))throw new StoreError('Invalid username or password.',401)
  return{id:String(row.id),username:String(row.username)}
 }
 session(user:User){const token=randomBytes(32).toString('hex');this.db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());this.db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(token),user.id,Date.now()+14*86400000);return token}
 private sessionUser(token:string|undefined):User|null{if(!token)return null;const row=this.db.prepare('SELECT u.id,u.username FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=? AND expires>?').get(hash(token),Date.now());return row?{id:String(row.id),username:String(row.username)}:null}
 user(token:string|undefined):User|null{const user=this.sessionUser(token);return user&&!isGuestUsername(user.username)?user:null}
 guest(token:string|undefined):User|null{const user=this.sessionUser(token);return user&&isGuestUsername(user.username)?user:null}
 logout(token:string|undefined){if(token)this.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(token))}
 save(user:User,snapshot:CastSnapshot,publish:boolean){
  const base=castFingerprint(snapshot)
  let fingerprint=base
  for(;;){
   this.db.prepare('INSERT INTO casts VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,challenge_id,fingerprint) DO UPDATE SET published=MAX(published,excluded.published)').run(randomUUID(),user.id,snapshot.challenge.id,JSON.stringify(snapshot),fingerprint,publish?1:0,new Date().toISOString())
   const row=this.db.prepare('SELECT id FROM casts WHERE user_id=? AND challenge_id=? AND fingerprint=?').get(user.id,snapshot.challenge.id,fingerprint)!
   const cast=this.cast(String(row.id),user.id)!
   if(publish || !cast.published)return cast
   const copy=this.db.prepare('SELECT fingerprint,published FROM casts WHERE user_id=? AND challenge_id=? AND fingerprint GLOB ? ORDER BY fingerprint DESC LIMIT 1').get(user.id,snapshot.challenge.id,base+'.*')
   fingerprint=privateCopyFingerprint(base,copy && {fingerprint:String(copy.fingerprint),published:!!copy.published})
  }
 }
 private rows(where:string,args:(string|number)[],viewer=''):CastRecord[]{
  return this.db.prepare(`SELECT c.*,u.username,
  (SELECT COUNT(*) FROM votes v WHERE v.cast_id=c.id AND v.category='best' AND v.direction=1) AS best,
  (SELECT COUNT(*) FROM votes v WHERE v.cast_id=c.id AND v.category='hear' AND v.direction=1) AS hear,
  EXISTS(SELECT 1 FROM votes v WHERE v.cast_id=c.id AND v.category='best' AND v.direction=1 AND v.user_id=?) AS my_best,
  EXISTS(SELECT 1 FROM votes v WHERE v.cast_id=c.id AND v.category='hear' AND v.direction=1 AND v.user_id=?) AS my_hear
  FROM casts c JOIN users u ON u.id=c.user_id WHERE ${where}`).all(viewer,viewer,...args).map(r=>publicCastRecord({id:String(r.id),ownerId:String(r.user_id),username:String(r.username),challengeId:String(r.challenge_id),snapshot:JSON.parse(String(r.snapshot)),published:!!r.published,createdAt:String(r.created_at),best:Number(r.best),hear:Number(r.hear),myBest:!!r.my_best,myHear:!!r.my_hear}))
 }
 cast(id:string,viewer=''){return this.rows('c.id=? AND (c.published=1 OR c.user_id=?)',[id,viewer],viewer)[0]||null}
 mine(user:User){return this.rows('c.user_id=? ORDER BY c.created_at DESC LIMIT 100',[user.id],user.id)}
 trophyPage(username:string,viewerId:string,before?:TrophyCursor){
  checkTrophyCursor(before)
  if(!/^[a-z0-9_]{3,24}$/i.test(username))return null
  const user=this.db.prepare('SELECT id,username FROM users WHERE username_key=? AND id<>?').get(username.toLowerCase(),houseId)
  if(!user)return null
  const member=trophyMember(String(user.id),String(user.username))
  const rows=this.db.prepare(`SELECT id,challenge_id,created_at,published,snapshot FROM casts WHERE user_id=?
   ${member.id!==viewerId?'AND published=1':''} ${before?'AND (created_at,id)<(?,?)':''}
   ORDER BY created_at DESC,id DESC LIMIT ?`).all(member.id,...(before?[before.at,before.id]:[]),trophyPageSize+1)
  const casts=rows.slice(0,trophyPageSize).map(r=>trophyCast(String(r.id),String(r.challenge_id),String(r.created_at),!!r.published,JSON.parse(String(r.snapshot))))
  return {member,casts,more:rows.length>trophyPageSize}
 }
 competitionCandidates():Candidate[]{
  const rows=this.db.prepare(`SELECT c.id,c.user_id,c.challenge_id,u.username,
    json_extract(c.snapshot,'$.challenge.title') AS title,json_extract(c.snapshot,'$.challenge.season') AS season,
    json_extract(c.snapshot,'$.challenge.pool') AS pool,coalesce(json_extract(c.snapshot,'$.challenge.literary.kind'),json_extract(c.snapshot,'$.challenge.libraryType')) AS kind,
    json_extract(c.snapshot,'$.actors[0].image') AS image,json_extract(c.snapshot,'$.challenge.roles[0].originalActor') AS originalActor,
    json_extract(c.snapshot,'$.challenge.roles[0].originalImage') AS originalImage,json_extract(c.snapshot,'$.actors[0].name') AS lead,json_extract(c.snapshot,'$.challenge.roles[0].name') AS role
    FROM casts c JOIN users u ON u.id=c.user_id WHERE c.published=1`).all()
  return rows.filter(r=>isLaunchRoster({id:String(r.challenge_id),pool:String(r.pool),libraryType:String(r.kind??'')})).map(r=>({medium:castingMedium({id:String(r.challenge_id),season:String(r.season??''),libraryType:String(r.kind??'')}),id:String(r.id),owner:String(r.user_id),challenge:String(r.challenge_id),name:publicCasterName(String(r.username)),title:String(r.title),season:String(r.season??''),lead:String(r.lead??''),role:String(r.role??''),image:String(r.image??''),originalActor:String(r.originalActor??''),originalImage:String(r.originalImage??'')}))
 }
 board(challengeId:string, category:BoardCategory, viewer=''):CastRecord[] {
  const entries=this.db.prepare(`
    WITH tallies AS (
      SELECT c.id, c.created_at, COUNT(v.user_id) FILTER (WHERE v.direction=1) AS up,
             COUNT(v.user_id) FILTER (WHERE v.direction=-1) AS down,
             COALESCE(MAX(v.direction) FILTER (WHERE v.user_id=?),0) AS mine
      FROM casts c
      LEFT JOIN votes v ON v.cast_id=c.id AND v.category=?
      WHERE c.challenge_id=? AND c.published=1 GROUP BY c.id
    )
    SELECT * FROM tallies ORDER BY up-down DESC, created_at,id LIMIT 50
  `).all(viewer,category,challengeId)
  return entries.map(row=>({...this.cast(String(row.id),viewer)!,rating:{
    up:Number(row.up),down:Number(row.down),mine:Number(row.mine) as Vote
  }}))
 }
 publish(user:User,id:string){const r=this.db.prepare('UPDATE casts SET published=1 WHERE id=? AND user_id=?').run(id,user.id);if(!r.changes)throw new StoreError('Cast not found.',404);return this.cast(id,user.id)}
 vote(user:User,id:string,category:BoardCategory,value:Vote|boolean){
  const c=this.cast(id,user.id);if(!c?.published)throw new StoreError('Cast not found.',404)
  if(c.ownerId===user.id)throw new StoreError('You cannot vote for your own cast.')
  const direction=Number(value)
  if(direction)this.db.prepare(`INSERT INTO votes(user_id,cast_id,category,direction) VALUES(?,?,?,?)
    ON CONFLICT(user_id,cast_id,category) DO UPDATE SET direction=excluded.direction`).run(user.id,id,category,direction)
  else this.db.prepare('DELETE FROM votes WHERE user_id=? AND cast_id=? AND category=?').run(user.id,id,category)
  return {...this.cast(id,user.id)!,rating:this.voteTally(id,category,user.id)}
 }
 voteTally(id:string,category:BoardCategory,viewer=''){
  const tally=this.db.prepare('SELECT COUNT(*) FILTER (WHERE direction=1) AS up, COUNT(*) FILTER (WHERE direction=-1) AS down, COALESCE(MAX(direction) FILTER (WHERE user_id=?),0) AS mine FROM votes WHERE cast_id=? AND category=?').get(viewer,id,category)!
  return {up:Number(tally.up),down:Number(tally.down),mine:Number(tally.mine) as Vote}
 }
 close(){this.db.close()}
}
export function castFingerprint(snapshot:CastSnapshot){
 return hash(JSON.stringify({actors:snapshot.actors.map(a=>a.id),...(snapshot.rosterRoles||snapshot.challenge.literary?{roles:snapshot.challenge.roles.map(r=>r.id)}:{}),pitch:snapshot.pitch,...(snapshot.challenge.id==='custom'?{custom:snapshot.challenge,...(snapshot.rosterRoles?{rosterRoles:snapshot.rosterRoles}:{})}: {})}))
}
// Keep private retries idempotent, including after a previous copy enters the Throwdown.
export function privateCopyFingerprint(base:string,latest?:{fingerprint:string;published:boolean}|null){
 if(latest && !latest.published)return latest.fingerprint
 const generation=latest ? Number(latest.fingerprint.slice(base.length+1))+1 : 1
 return base+'.'+String(generation).padStart(12,'0')
}
let instance:TesterStore|undefined
export function getTesterStore(){
 if(process.env.WILDERLEAGUE_PREVIEW!=='1')throw new StoreError('Tester accounts are disabled outside preview mode.',403)
 if(!instance)instance=new TesterStore(path.join(process.cwd(),'.preview-data','tester.sqlite'))
 return instance
}

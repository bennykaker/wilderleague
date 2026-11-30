import {castBallot,initializeBallots} from '../competition/ballot'
import {reactions,weekOf,type Command,type Entry,type Pair,type Reply,type Receipt} from './model'
import type {Query} from '../top-cast/ballot'

export function initialize(q:Query){
  initializeBallots(q)
  q('CREATE TABLE IF NOT EXISTS arenas(id TEXT PRIMARY KEY,title TEXT NOT NULL,label TEXT NOT NULL)')
  q('CREATE TABLE IF NOT EXISTS entries(id TEXT PRIMARY KEY,arena TEXT NOT NULL,owner TEXT NOT NULL,name TEXT NOT NULL,lineup TEXT NOT NULL)')
  q('CREATE INDEX IF NOT EXISTS entries_arena ON entries(arena,owner)')
  q('CREATE TABLE IF NOT EXISTS rounds(id TEXT PRIMARY KEY,week TEXT NOT NULL,arena TEXT NOT NULL,voter TEXT NOT NULL,left_id TEXT NOT NULL,right_id TEXT NOT NULL,pair_key TEXT NOT NULL,choice TEXT,reaction TEXT NOT NULL DEFAULT \'\',UNIQUE(week,arena,voter,pair_key))')
  q('CREATE UNIQUE INDEX IF NOT EXISTS one_open_round ON rounds(week,arena,voter) WHERE choice IS NULL')
  q('CREATE INDEX IF NOT EXISTS round_score ON rounds(week,arena,pair_key,choice)')
  q('CREATE TABLE IF NOT EXISTS standings(week TEXT NOT NULL,arena TEXT NOT NULL,entry TEXT NOT NULL,owner TEXT NOT NULL,wins INTEGER NOT NULL,losses INTEGER NOT NULL,PRIMARY KEY(week,arena,entry))')
  q('CREATE INDEX IF NOT EXISTS member_record ON standings(owner)')
}
const failure=(status:number,error:string):Reply=>({status,error})
const key=(a:string,b:string)=>a<b?a+'|'+b:b+'|'+a
function shuffle<T>(items:T[],random:()=>number){
  for(let i=items.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[items[i],items[j]]=[items[j],items[i]]}
  return items
}

// All reads and writes for a command share one SQLite transaction.
export function play(q:Query,cmd:Command,now=new Date(),random=Math.random):Reply{
  if(cmd.kind==='ratings')return castBallot(q,cmd.action,now.getTime())
  const week=weekOf(now)
  if(cmd.kind==='list')return {arenas:q('SELECT id,title,label FROM arenas ORDER BY title,label').map(r=>({id:String(r.id),title:String(r.title),label:String(r.label)}))}
  if(cmd.kind==='ready')return {ready:!!q('SELECT id FROM arenas WHERE id=?',cmd.arena).length}
  if(cmd.kind==='seed'){
    if(cmd.houses.length<3||cmd.houses.length>4)throw Error('A challenge needs three or four House casts.')
    q('INSERT OR IGNORE INTO arenas VALUES(?,?,?)',cmd.arena.id,cmd.arena.title,cmd.arena.label)
    for(const cast of cmd.houses)q('INSERT OR IGNORE INTO entries VALUES(?,?,?,?,?)',cast.id,cmd.arena.id,'','House cast',JSON.stringify({...cast,pitch:''}))
    return {}
  }
  if(cmd.kind==='enter'){
    if(!cmd.owner||!q('SELECT id FROM arenas WHERE id=?',cmd.arena).length)return failure(400,'Choose a challenge first.')
    q('INSERT OR IGNORE INTO entries VALUES(?,?,?,?,?)',cmd.cast.id,cmd.arena,cmd.owner,cmd.name,JSON.stringify(cmd.cast))
    return {}
  }
  if(cmd.kind==='record'){
    const row=q('SELECT COALESCE(SUM(wins),0) AS wins,COALESCE(SUM(losses),0) AS losses FROM standings WHERE owner=?',cmd.owner)[0]
    // A week is closed at Monday 00:00 UTC. Late votes cannot change it.
    const winners=q(`WITH mine AS (SELECT DISTINCT week,arena FROM standings WHERE week<? AND owner=? AND wins>0),
      ranked AS (SELECT s.*,ROW_NUMBER() OVER(PARTITION BY s.week,s.arena ORDER BY s.wins DESC,s.losses,e.rowid) AS rank
      FROM standings s JOIN entries e ON e.id=s.entry JOIN mine ON mine.week=s.week AND mine.arena=s.arena)
      SELECT week,title,label,entry FROM ranked JOIN arenas ON arenas.id=ranked.arena WHERE rank=1 AND owner=? ORDER BY week DESC,title`,week,cmd.owner,cmd.owner)
    const entered=cmd.ids.length?q('SELECT id FROM entries WHERE owner=? AND id IN ('+cmd.ids.map(()=>'?').join(',')+')',cmd.owner,...cmd.ids).map(r=>String(r.id)):[]
    return {record:{wins:Number(row.wins),losses:Number(row.losses)},awards:winners.map(r=>({week:String(r.week),title:String(r.title),label:String(r.label),castId:String(r.entry)})),entered}
  }
  function showPair(id:string,left:string,right:string):Pair{
    const entries=[left,right].map(value=>{
      const row=q('SELECT name,owner,lineup FROM entries WHERE id=?',value)[0]
      return {...JSON.parse(String(row.lineup)),...(!row.owner?{pitch:''}:{}),name:String(row.name),house:!row.owner} as Entry
    }) as [Entry,Entry]
    return {id,entries,exhibition:entries.some(e=>e.house)}
  }
  if(cmd.kind==='pair'){
    const pending=cmd.member?q('SELECT id,left_id,right_id FROM rounds WHERE week=? AND arena=? AND voter=? AND choice IS NULL',week,cmd.arena,cmd.member)[0]:null
    if(pending)return {pair:showPair(String(pending.id),String(pending.left_id),String(pending.right_id))}
    const cards=shuffle(q('SELECT id,owner FROM entries WHERE arena=? AND (owner=\'\' OR owner<>?)',cmd.arena,cmd.member),random)
    const seen=new Set(cmd.member?q('SELECT pair_key FROM rounds WHERE week=? AND arena=? AND voter=?',week,cmd.arena,cmd.member).map(r=>r.pair_key):[])
    const members=cards.filter(c=>c.owner),house=cards.filter(c=>!c.owner)
    const types:[typeof cards,typeof cards][]=[[members,members],[members,house],[house,house]]
    // As the member field grows, exhibitions become progressively rarer.
    if(random()<1/(1+members.length))types.reverse()
    else if(members.length<2||random()<1/(2+members.length))[types[0],types[1]]=[types[1],types[0]]
    for(const [a,b] of types){
      for(let i=0;i<a.length;i++)for(let j=a===b?i+1:0;j<b.length;j++){
        if(a[i].owner&&a[i].owner===b[j].owner)continue
        const first=String(a[i].id),second=String(b[j].id),pairKey=key(first,second)
        if(seen.has(pairKey))continue
        const [left,right]=random()<.5?[first,second]:[second,first]
        const id=cmd.member?crypto.randomUUID():''
        if(cmd.member)q('INSERT INTO rounds(id,week,arena,voter,left_id,right_id,pair_key) VALUES(?,?,?,?,?,?,?)',id,week,cmd.arena,cmd.member,left,right,pairKey)
        return {pair:showPair(id,left,right)}
      }
    }
    return {pair:null}
  }
  const round=q('SELECT * FROM rounds WHERE id=? AND voter=?',cmd.id,cmd.member)[0]
  if(!cmd.member||!round)return failure(404,'That matchup is unavailable.')
  if(round.week!==week)return failure(409,'A new voting week has started. Get a new pair.')
  if(cmd.kind==='react'){
    if(!round.choice)return failure(409,'Vote before reacting.')
    if(cmd.emoji!==''&&!reactions.some(r=>r.emoji===cmd.emoji))return failure(400,'Choose one of the reactions.')
    q('UPDATE rounds SET reaction=? WHERE id=?',cmd.emoji,cmd.id)
  }else{
    if(cmd.choice!==round.left_id&&cmd.choice!==round.right_id)return failure(400,'Pick a cast in this matchup.')
    if(round.choice&&round.choice!==cmd.choice)return failure(409,'You already voted on this pair.')
    if(!round.choice){
      const entries=q('SELECT id,owner FROM entries WHERE id IN (?,?)',round.left_id,round.right_id)
      if(entries.length!==2||entries.some(e=>e.owner===cmd.member))return failure(403,'You cannot vote on your own cast.')
      q('UPDATE rounds SET choice=? WHERE id=?',cmd.choice,cmd.id)
      if(entries.every(e=>e.owner))for(const e of entries){
        const win=Number(e.id===cmd.choice)
        q(`INSERT INTO standings VALUES(?,?,?,?,?,?) ON CONFLICT(week,arena,entry)
          DO UPDATE SET wins=wins+excluded.wins,losses=losses+excluded.losses`,week,round.arena,e.id,e.owner,win,1-win)
      }
    }
  }
  const tally=q('SELECT choice,COUNT(*) AS n FROM rounds WHERE week=? AND arena=? AND pair_key=? AND choice IS NOT NULL GROUP BY choice',week,round.arena,round.pair_key)
  const counts=Object.fromEntries(q("SELECT reaction,COUNT(*) AS n FROM rounds WHERE week=? AND arena=? AND pair_key=? AND reaction<>'' GROUP BY reaction",week,round.arena,round.pair_key).map(r=>[String(r.reaction),Number(r.n)]))
  const receipt:Receipt={counts,votes:[Number(tally.find(r=>r.choice===round.left_id)?.n??0),Number(tally.find(r=>r.choice===round.right_id)?.n??0)],reaction:cmd.kind==='react'?cmd.emoji:String(round.reaction)}
  return {receipt}
}

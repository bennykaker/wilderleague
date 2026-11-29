import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import type {Query} from '../top-cast/ballot'
import {pairKey,type BallotAction,type BallotReply} from './model'

export function initializeBallots(q:Query) {
  q('CREATE TABLE IF NOT EXISTS rating_key (id INTEGER PRIMARY KEY, secret TEXT NOT NULL)')
  q('CREATE TABLE IF NOT EXISTS rating_votes (voter TEXT, a TEXT, b TEXT, winner TEXT NOT NULL, PRIMARY KEY(voter,a,b))')
}

export function castBallot(q:Query,action:BallotAction,now:number):BallotReply {
  if(action.type==='rank'){
    const rows=q(`WITH appearances AS (
      SELECT a AS id, (winner=a) AS won FROM rating_votes
      UNION ALL SELECT b, (winner=b) FROM rating_votes)
      SELECT id,SUM(won) AS wins,COUNT(*) AS played FROM appearances GROUP BY id`)
    return {ranks:rows.map(row=>({id:String(row.id),wins:Number(row.wins),played:Number(row.played)}))}
  }
  if(action.type==='history'){
    return {seen:q('SELECT a,b FROM rating_votes WHERE voter=?',action.member).map(r=>pairKey(String(r.a),String(r.b)))}
  }
  const [a,b]=[...action.ids].sort()
  let secret=q('SELECT secret FROM rating_key WHERE id=1')[0]?.secret
  if(!secret){
    secret=randomBytes(32).toString('hex')
    q('INSERT INTO rating_key VALUES(1,?)',secret)
  }
  const sign=(expires:string)=>createHmac('sha256',String(secret)).update(JSON.stringify([a,b,expires])).digest('hex')
  if(action.type==='offer'){
    const expires=String(now+86400000)
    return {ticket:expires+'.'+sign(expires)}
  }
  if(action.type!=='choose')return {status:410,error:'This voting option has been retired. Refresh the page to continue.'}
  const [expires,signature]=action.ticket.split('.')
  if(!action.member||a===b||!action.ids.includes(action.cast)||!/^\d{13}$/.test(expires)||Number(expires)<now||
     !/^[0-9a-f]{64}$/.test(signature??'')||!timingSafeEqual(Buffer.from(signature),Buffer.from(sign(expires))))
    return {status:409,error:'This matchup has expired. Load a new pair.'}
  q('INSERT OR IGNORE INTO rating_votes VALUES(?,?,?,?)',action.member,a,b,action.cast)
  if(q('SELECT winner FROM rating_votes WHERE voter=? AND a=? AND b=?',action.member,a,b)[0]?.winner!==action.cast)
    return {status:409,error:'You already picked a cast in this matchup.'}
  return {}
}

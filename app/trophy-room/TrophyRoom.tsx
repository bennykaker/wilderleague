'use client'
import {useEffect,useState} from 'react'
import type {Trophy} from '../../lib/throwdown/model'
import CastCredit from '../tester/CastCredit'
import MemberSignIn from '../tester/MemberSignIn'
import {gameRequest} from '../throwdown/client'

const date=(value:string)=>new Date(value.length===10?value+'T12:00:00Z':value).toLocaleDateString('en-CA',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'})
export default function TrophyRoom({username=''}:{username?:string}){
  const [room,setRoom]=useState<Trophy|null>(null),[err,setErr]=useState(''),[signIn,setSignIn]=useState(false)
  const [needsLogin,setNeedsLogin]=useState(false),[rev,reload]=useState(0),[busy,setBusy]=useState('')
  const endpoint='trophy-room?member='+encodeURIComponent(username)
  useEffect(()=>{
    const stop=new AbortController()
    setRoom(null);setErr('');setNeedsLogin(false)
    gameRequest<Trophy>(endpoint,undefined,stop.signal).then(data=>{if(!stop.signal.aborted)setRoom(data)})
    .catch(e=>{if(!stop.signal.aborted){if(e.status===401)setNeedsLogin(true);else setErr(e.message)}})
    return ()=>stop.abort()
  },[endpoint,rev])
  async function more(){
    const last=room?.casts.at(-1)
    if(!last||busy)return
    setBusy('older');setErr('')
    try{
      const page=await gameRequest<Trophy>(endpoint+'&before='+encodeURIComponent(last.createdAt)+'&id='+encodeURIComponent(last.id))
      setRoom(prev=>prev?{...page,casts:[...prev.casts,...page.casts]}:prev)
    }catch(e){setErr((e as Error).message)}finally{setBusy('')}
  }
  async function enter(id:string){
    if(busy)return
    setBusy(id);setErr('')
    try{
      await gameRequest('publish',{id})
      setRoom(prev=>prev?{...prev,casts:prev.casts.map(c=>c.id===id?{...c,published:true}:c)}:null)
    }catch(e){const error=e as Error&{status:number};if(error.status===401){setRoom(null);setNeedsLogin(true);setSignIn(true)}else setErr(error.message)}
    finally{setBusy('')}
  }
  return <>
    <header className="cast-hero"><div><h1>Trophy Room</h1>
      {room&&<><h2>{room.member.username}</h2><p>{room.member.since?'Member since '+date(room.member.since):'Join date unavailable'}</p></>}
    </div>{room?.own&&<a href={'/account/trophy-room/'+encodeURIComponent(room.member.username)}>Your profile link</a>}</header>
    {err&&<p role="alert">{err} <button onClick={()=>reload(n=>n+1)}>Reload Trophy Room</button></p>}
    {needsLogin?<section className="room-empty"><h2>Your casts live here.</h2><p>Sign in to see your saved casts.</p>
      <button className="primary" onClick={()=>setSignIn(true)}>Sign in</button></section>:!room&&!err?<p role="status">Opening the Trophy Room…</p>:null}
    {room&&<>
      <div className="lineup-heading"><h2>{room.own?'Your casts':'Casts'}</h2></div>
      {!room.casts.length&&<p>{room.own?'Your first cast goes here.':'No public casts yet.'} {room.own&&<a href="/casting">Pick a title</a>}</p>}
      <div className="trophy-list">{room.casts.map(c=><article key={c.id}>
        <p className="duel-byline"><time dateTime={c.createdAt}>{date(c.createdAt)}</time> · {c.published?'Public':'Private · only you'}</p>
        <h3><a href={c.published?'/cast/'+encodeURIComponent(c.id):'/tester?cast='+encodeURIComponent(c.id)}>{c.title}</a></h3>
        <div className="trophy-credits">{c.picks.slice(0,3).map(p=><CastCredit key={p.role} pick={p}/>)}</div>
        {c.picks.length>3&&<a href={c.published?'/cast/'+encodeURIComponent(c.id):'/tester?cast='+encodeURIComponent(c.id)}>See all {c.picks.length} roles</a>}
        {room.own&&!c.published&&!c.archived&&<button className="primary" disabled={!!busy} onClick={()=>enter(c.id)}>{busy===c.id?'Publishing…':'Open to public voting'}</button>}
      </article>)}</div>
      {room.more&&<button className="all-roles" disabled={!!busy} onClick={more}>Show older casts</button>}
    </>}
    {!username&&<p className="muted"><a href="/account/trophy-room?archive=1">Casts saved with an original Wilder League account</a></p>}
    {signIn&&<MemberSignIn title="Sign in to your Trophy Room" close={()=>setSignIn(false)} done={()=>{setSignIn(false);reload(n=>n+1)}}/>}
  </>
}

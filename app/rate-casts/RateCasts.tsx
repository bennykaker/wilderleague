'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {castingRule} from '../../lib/tester/launch-casting'
import type {Match,MatchPage} from '../../lib/competition/model'
import ActorPortrait from '../tester/ActorPortrait'
import MemberSignIn from '../tester/MemberSignIn'
import {gameRequest} from '../throwdown/client'

export default function RateCasts(){
  const [page,setPage]=useState<MatchPage|null>(null)
  const [picked,setPicked]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  const [pendingPick,setPendingPick]=useState<string|null>(null),[stale,setStale]=useState(false)
  const lock=useRef(false),heading=useRef<HTMLHeadingElement>(null)
  const next=useCallback(async(signal?:AbortSignal)=>{
    setBusy(true);setMessage('');setPage(null);setPicked('');setStale(false)
    try{const data=await gameRequest<MatchPage>('rate-casts',undefined,signal);if(!signal?.aborted)setPage(data)}
    catch(e){if(!signal?.aborted)setMessage(e instanceof Error?e.message:'Unable to load casts.')}
    finally{if(!signal?.aborted)setBusy(false)}
  },[])
  useEffect(()=>{const controller=new AbortController();void next(controller.signal);return()=>controller.abort()},[next])
  async function submit(cast:string,match:Match){
    if(lock.current)return
    lock.current=true;setBusy(true);setMessage('')
    try{
      await gameRequest('rate-casts',{type:'choose',cast,ids:match.cards.map(c=>c.id),ticket:match.ticket})
      setPicked(cast)
    }catch(e){
      const status=(e as {status?:number}).status
      if(status===401)setPendingPick(cast)
      else {setMessage(e instanceof Error?e.message:'Your vote could not be saved.');setStale(status===409)}
    }finally{setBusy(false);lock.current=false}
  }
  const match=page?.match
  function pick(cast:string){
    if(!page?.signedIn)setPendingPick(cast)
    else if(match)void submit(cast,match)
  }
  async function advance(){
    await next()
    requestAnimationFrame(()=>heading.current?.focus())
  }
  const alert=message&&<p role="alert">{message}</p>
  if(!match)return <section aria-live="polite">{alert}{busy?<p>Finding two casts…</p>:page?
    <><h2 ref={heading} tabIndex={-1}>You’re all caught up.</h2><p>More matchups appear when new casts go public.</p><a className="ratings-link" href="/best-cast-room">See the Best Cast Room →</a></>:
    <button type="button" onClick={()=>void next()}>Try again</button>}</section>
  return <section aria-label="Cast matchup"><div className="lineup-heading"><h2 ref={heading} tabIndex={-1}>{match.title}</h2><span>{match.mode}{match.brief&&' · '+match.brief}</span></div>
    <p>{castingRule} Casters can submit after one pick.</p>
    <div className="duel-grid" id="compared-casts">{match.cards.map((card,i)=>{
      const letter=i===0?'A':'B'
      return <article key={card.id} className={'duel-card'+(picked===card.id?' duel-picked':'')} aria-label={'Cast '+letter}>
        <h3>Cast {letter}</h3><p className="duel-byline">{card.house?'House cast':('Cast by '+card.name)} · {card.picks.length} of {card.roleCount} {card.roleCount===1?'role':'roles'} cast</p>
        <ul className="duel-credits">{card.picks.map((pick,k)=><li key={k}>
          <ActorPortrait compact className="duel-photo" name={pick.actor} src={pick.image}/>
          <span><small>{pick.role}</small><strong>{pick.actor}</strong></span>
        </li>)}</ul>
        {card.pitch&&<blockquote>{card.pitch}</blockquote>}
        <div className="rating-pick">
          <button type="button" className="primary" disabled={busy||!!picked||stale} onClick={()=>pick(card.id)}>
            {picked===card.id?'✓ Your pick':'Pick cast '+letter}</button>
        </div>
      </article>
    })}</div>
    {alert}<div className="round-controls"><span role="status">{picked?'Vote counted.':''}</span>
      {(picked||stale)&&<button type="button" className="primary" disabled={busy} onClick={advance}>Next pair →</button>}
    </div>
    {pendingPick&&<MemberSignIn title="Sign in to rate casts" close={()=>setPendingPick(null)} done={()=>{
      setPage(prev=>prev?{...prev,signedIn:true}:prev);setPendingPick(null);void submit(pendingPick,match)
    }}/>}
  </section>
}

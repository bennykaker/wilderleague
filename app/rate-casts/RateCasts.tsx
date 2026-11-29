'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import type {Match,MatchPage} from '../../lib/competition/model'
import ActorPortrait from '../tester/ActorPortrait'
import MemberSignIn from '../tester/MemberSignIn'
import {gameRequest} from '../throwdown/client'

type Intent={type:'choose';cast:string}|{type:'hear';cast:string;enabled:boolean}
export default function RateCasts(){
  const [page,setPage]=useState<MatchPage|null>(null)
  const [picked,setPicked]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  const [intent,setIntent]=useState<Intent|null>(null),[stale,setStale]=useState(false)
  const [expanded,setExpanded]=useState(false)
  const lock=useRef(false),heading=useRef<HTMLHeadingElement>(null)
  const next=useCallback(async(signal?:AbortSignal)=>{
    setBusy(true);setMessage('');setPage(null);setPicked('');setStale(false);setExpanded(false)
    try{const data=await gameRequest<MatchPage>('rate-casts',undefined,signal);if(!signal?.aborted)setPage(data)}
    catch(e){if(!signal?.aborted)setMessage(e instanceof Error?e.message:'Unable to load casts.')}
    finally{if(!signal?.aborted)setBusy(false)}
  },[])
  useEffect(()=>{const controller=new AbortController();void next(controller.signal);return()=>controller.abort()},[next])
  async function submit(action:Intent,match:Match){
    if(lock.current)return
    lock.current=true;setBusy(true);setMessage('')
    try{
      await gameRequest('rate-casts',{...action,ids:match.cards.map(c=>c.id),ticket:match.ticket})
      if(action.type==='choose')setPicked(action.cast)
      else setPage(prev=>prev?.match?{...prev,match:{...prev.match,heard:action.enabled?
        [...new Set([...prev.match.heard,action.cast])]:prev.match.heard.filter(id=>id!==action.cast)}}:prev)
    }catch(e){
      const status=(e as {status?:number}).status
      if(status===401)setIntent(action)
      else {setMessage(e instanceof Error?e.message:'Your vote could not be saved.');setStale(status===409)}
    }finally{setBusy(false);lock.current=false}
  }
  const match=page?.match
  function act(action:Intent){
    if(!page?.signedIn)setIntent(action)
    else if(match)void submit(action,match)
  }
  async function advance(){
    await next()
    requestAnimationFrame(()=>heading.current?.focus())
  }
  const alert=message&&<p role="alert">{message}</p>
  if(!match)return <section aria-live="polite">{alert}{busy?<p>Finding two casts…</p>:page?
    <><h2 ref={heading} tabIndex={-1}>You’re all caught up.</h2><p>More matchups appear when new casts go public.</p><a className="ratings-link" href="/best-cast-room">See the Best Cast Room →</a></>:
    <button type="button" onClick={()=>void next()}>Try again</button>}</section>
  return <section aria-label="Cast matchup"><div className="lineup-heading"><h2 ref={heading} tabIndex={-1}>{match.title}</h2>{match.brief&&<span>{match.brief}</span>}</div>
    {match.cards.some(c=>c.picks.length>3)&&<button className="rating-expand" type="button" aria-expanded={expanded} aria-controls="compared-casts" onClick={()=>setExpanded(!expanded)}>
      {expanded?'Show first three roles':'Show full casts'}</button>}
    <div className="duel-grid" id="compared-casts">{match.cards.map((card,i)=>{
      const letter=i===0?'A':'B',heard=match.heard.includes(card.id)
      return <article key={card.id} className={'duel-card'+(picked===card.id?' duel-picked':'')} aria-label={'Cast '+letter}>
        <h3>Cast {letter}</h3><p className="duel-byline">{card.house?'House cast':('Cast by '+card.name)}</p>
        <ul className="duel-credits">{(expanded?card.picks:card.picks.slice(0,3)).map((pick,k)=><li key={k}>
          <ActorPortrait compact className="duel-photo" name={pick.actor} src={pick.image}/>
          <span><small>{pick.role}</small><strong>{pick.actor}</strong></span>
        </li>)}</ul>
        {card.pitch&&<blockquote>{card.pitch}</blockquote>}
        <div className="rating-buttons">
          <button type="button" className="primary" disabled={busy||!!picked||stale} onClick={()=>act({type:'choose',cast:card.id})}>
            {picked===card.id?'✓ Your pick':'Pick cast '+letter}</button>
          <button type="button" aria-label={'Hear Me Out for cast '+letter} aria-pressed={heard} disabled={busy||stale}
            onClick={()=>act({type:'hear',cast:card.id,enabled:!heard})}>{heard?'✓ ':''}Hear Me Out</button>
        </div>
      </article>
    })}</div>
    <p className="rating-hint">An unlikely cast that might just work? Give it a Hear Me Out.</p>
    {alert}<div className="round-controls"><span role="status">{picked?'Vote counted.':''}</span>
      {(picked||stale)&&<button type="button" className="primary" disabled={busy} onClick={advance}>Next pair →</button>}
    </div>
    {intent&&<MemberSignIn title="Sign in to rate casts" close={()=>setIntent(null)} done={()=>{
      setPage(prev=>prev?{...prev,signedIn:true}:prev);setIntent(null);void submit(intent,match)
    }}/>}
  </section>
}

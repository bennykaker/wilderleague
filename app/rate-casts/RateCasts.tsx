'use client'
import Link from 'next/link'
import {useCallback,useEffect,useRef,useState} from 'react'
import {castingRule} from '../../lib/tester/launch-casting'
import type {BookOption,Match,MatchPage,RatingFormat} from '../../lib/competition/model'
import ActorPortrait from '../tester/ActorPortrait'
import MemberSignIn from '../tester/MemberSignIn'
import {gameRequest} from '../throwdown/client'

const skipText={show:"I Don't Know This Show",movie:"I Don't Know This Movie",book:"I Haven’t Read This Book",screen:"I Don't Know This Title"}
const searchable=(value:string)=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()

function BookFinder({books,choose,disabled}:{books:BookOption[];choose:(key:string)=>void;disabled:boolean}){
  const [query,setQuery]=useState('')
  const term=searchable(query)
  const results=term?books.filter(book=>searchable(book.title+' '+book.author).includes(term)).slice(0,8):[]
  return <div className="rating-book-finder">
    <label htmlFor="rating-book-search">Find a book you’ve read</label>
    <input id="rating-book-search" type="search" placeholder="Search by title or author" value={query} onChange={e=>setQuery(e.target.value)} />
    {term&&(results.length?<ul aria-label="Matching books">{results.map(book=><li key={book.key}>
      <button type="button" disabled={disabled} onClick={()=>{setQuery('');choose(book.key)}}>{book.title}{book.author&&<small>{book.author}</small>}</button>
    </li>)}</ul>:<p role="status">No books match that search in your remaining matchups.</p>)}
  </div>
}
export default function RateCasts({format}:{format:RatingFormat}){
  const [page,setPage]=useState<MatchPage|null>(null)
  const [picked,setPicked]=useState(''),[message,setMessage]=useState(''),[loading,setLoading]=useState(true)
  const [voting,setVoting]=useState(false)
  const busy=loading||voting
  const [pendingPick,setPendingPick]=useState<string|null>(null),[stale,setStale]=useState(false)
  const lock=useRef(false),heading=useRef<HTMLHeadingElement>(null)
  const [skipped,setSkipped]=useState<string[]>([]),[requested,setRequested]=useState<string>()
  const request=useRef<AbortController|null>(null)
  const storageKey='wilderleague.rating.skipped.'+format
  const next=useCallback(async(excluded:string[],title?:string,focus=false)=>{
    request.current?.abort()
    const controller=new AbortController()
    request.current=controller
    setRequested(title)
    setLoading(true);setMessage('');setPicked('');setStale(false);setPendingPick(null)
    try{
      const data=await gameRequest<MatchPage>('rate-match',{format,skipped:excluded,title},controller.signal)
      if(controller.signal.aborted)return
      setPage(data)
      if(focus)requestAnimationFrame(()=>heading.current?.focus())
    }catch(e){
      if(!controller.signal.aborted){setPage(null);setMessage(e instanceof Error?e.message:'Unable to load casts.')}
    }finally{if(!controller.signal.aborted)setLoading(false)}
  },[format])
  useEffect(()=>{
    let savedKeys:string[]=[]
    try{
      const saved:unknown=JSON.parse(sessionStorage.getItem(storageKey)??'[]')
      savedKeys=Array.isArray(saved)?saved.filter((k):k is string=>typeof k==='string'&&/^[a-f0-9]{16}$/.test(k)):[]
    }catch{/* The current tab can still skip titles when storage is unavailable. */}
    setSkipped(savedKeys)
    void next(savedKeys)
    return ()=>request.current?.abort()
  },[next,storageKey])
  function changeSkipped(keys:string[]){
    setSkipped(keys)
    try{sessionStorage.setItem(storageKey,JSON.stringify(keys))}catch{/* Skipping still works for this visit. */}
    void next(keys,undefined,true)
  }
  async function submit(cast:string,match:Match){
    if(lock.current)return
    lock.current=true;setVoting(true);setMessage('')
    try{
      await gameRequest('rate-casts',{type:'choose',cast,ids:match.cards.map(c=>c.id),ticket:match.ticket})
      setPicked(cast)
    }catch(e){
      const status=(e as {status?:number}).status
      if(status===401)setPendingPick(cast)
      else {setMessage(e instanceof Error?e.message:'Your vote could not be saved.');setStale(status===409)}
    }finally{setVoting(false);lock.current=false}
  }
  const match=page?.match
  function pick(cast:string){
    if(!page?.signedIn)setPendingPick(cast)
    else if(match)void submit(cast,match)
  }
  const alert=message&&<p role="alert">{message}</p>
  return <>
    {format==='books'&&page&&<BookFinder books={page.books} disabled={busy} choose={key=>void next(skipped,key,true)}/>}
    {busy&&!match?<p role="status">Finding two casts…</p>:!match?<section aria-live="polite">{alert}{page?
      <><h2 ref={heading} tabIndex={-1}>{requested?'No more pairs for this book.':skipped.length?'No more titles to show.':'You’re all caught up.'}</h2>
        <p>More matchups appear when new casts go public.</p>
        {requested&&<button type="button" onClick={()=>void next(skipped,undefined,true)}>Find another book</button>}
        {skipped.length>0&&<button type="button" onClick={()=>changeSkipped([])}>Show skipped titles again</button>}
        <Link className="ratings-link" href="/best-cast-room">See the Best Cast Room →</Link></>:
      <button type="button" onClick={()=>void next(skipped,requested)}>Try again</button>}</section>:
    <section aria-label="Cast matchup" aria-busy={busy}><div className="lineup-heading">
      <div><h2 ref={heading} tabIndex={-1}>{match.title}</h2><span>{match.mode}{match.brief&&' · '+match.brief}</span></div>
      {!picked&&<button className="skip-title" type="button" disabled={busy} onClick={()=>changeSkipped([...new Set([...skipped,match.titleKey])])}>{loading?'Finding two casts…':skipText[match.medium]}</button>}
    </div>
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
      {(picked||stale)&&<button type="button" className="primary" disabled={busy} onClick={()=>void next(skipped,requested,true)}>Next pair →</button>}
    </div>
    {pendingPick&&<MemberSignIn title="Sign in to rate casts" close={()=>setPendingPick(null)} done={()=>{
      setPage(prev=>prev?{...prev,signedIn:true}:prev);setPendingPick(null);void submit(pendingPick,match)
    }}/>}
  </section>}
  </>
}

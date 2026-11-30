'use client'
import Link from 'next/link'
import {useCallback,useEffect,useRef,useState} from 'react'
import {castingRule} from '../../lib/tester/launch-casting'
import {MatchQueue} from '../../lib/competition/match-queue'
import type {BookOption,Match,MatchPage,MatchBatch,RatingFormat} from '../../lib/competition/model'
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
  const [receipt,setReceipt]=useState(''),[message,setMessage]=useState(''),[loading,setLoading]=useState(true)
  const [voting,setVoting]=useState(false)
  const busy=loading||voting
  const [pendingPick,setPendingPick]=useState<string|null>(null),[stale,setStale]=useState(false)
  const lock=useRef(false),heading=useRef<HTMLHeadingElement>(null)
  const [skipped,setSkipped]=useState<string[]>([]),[requested,setRequested]=useState<string>()
  const queue=useRef<MatchQueue|null>(null)
  const [warm,setWarm]=useState<Match[]>([])
  const storageKey='wilderleague.rating.skipped.'+format
  const advance=useCallback(async(active:MatchQueue,focus:boolean)=>{
    setLoading(true);setMessage('');setStale(false);setPendingPick(null)
    try{
      const data=await active.next()
      if(queue.current!==active)return
      setPage(data)
      if(focus)requestAnimationFrame(()=>{
        if(queue.current!==active)return
        heading.current?.focus({preventScroll:true})
        heading.current?.scrollIntoView({block:'start'})
      })
    }catch(e){
      if(queue.current===active){setPage(null);setMessage(e instanceof Error?e.message:'Unable to load casts.')}
    }finally{if(queue.current===active)setLoading(false)}
  },[])
  const next=useCallback((excluded:string[],title?:string,focus=false)=>{
    queue.current?.close()
    const active=new MatchQueue((count,excludePairs,signal)=>
      gameRequest<MatchBatch>('rate-match',{format,skipped:excluded,title,count,excludePairs},signal),setWarm)
    queue.current=active
    setPage(null);setWarm([]);setRequested(title)
    return advance(active,focus)
  },[format,advance])
  useEffect(()=>{
    let savedKeys:string[]=[]
    try{
      const saved:unknown=JSON.parse(sessionStorage.getItem(storageKey)??'[]')
      savedKeys=Array.isArray(saved)?saved.filter((k):k is string=>typeof k==='string'&&/^[a-f0-9]{16}$/.test(k)):[]
    }catch{/* The current tab can still skip titles when storage is unavailable. */}
    setSkipped(savedKeys)
    void next(savedKeys)
    return ()=>{queue.current?.close();queue.current=null}
  },[next,storageKey])
  function changeSkipped(keys:string[]){
    setReceipt('');setSkipped(keys)
    try{sessionStorage.setItem(storageKey,JSON.stringify(keys))}catch{/* Skipping still works for this visit. */}
    void next(keys,undefined,true)
  }
  async function submit(cast:string,match:Match,signedInNow=false){
    const active=queue.current
    if(!active)return
    if(lock.current)return
    lock.current=true;setVoting(true);setMessage('');setReceipt('')
    try{
      await gameRequest('rate-casts',{type:'choose',cast,ids:match.cards.map(c=>c.id),ticket:match.ticket})
      if(queue.current!==active)return
      setReceipt('Vote counted for '+match.title+'.')
      if(signedInNow)await next(skipped,requested,true)
      else await advance(active,true)
    }catch(e){
      if(queue.current!==active)return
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
    <span className="rating-receipt" role="status">{receipt}</span>
    {warm.length>0&&<div hidden aria-hidden="true">{warm.flatMap(round=>round.cards.flatMap(card=>
      card.picks.slice(0,2).map((pick,i)=><ActorPortrait key={round.ticket+card.id+i} compact eager name={pick.actor} src={pick.image}/>)))}</div>}
    {format==='books'&&page&&<BookFinder books={page.books} disabled={busy} choose={key=>{setReceipt('');void next(skipped,key,true)}}/>}
    {busy&&!match?<p role="status">Finding two casts…</p>:!match?<section aria-live="polite">{alert}{page?
      <><h2 ref={heading} tabIndex={-1}>{requested?'No more pairs for this book.':skipped.length?'No more titles to show.':'You’re all caught up.'}</h2>
        <p>More matchups appear when new casts go public.</p>
        {requested&&<button type="button" onClick={()=>void next(skipped,undefined,true)}>Find another book</button>}
        {skipped.length>0&&<button type="button" onClick={()=>changeSkipped([])}>Show skipped titles again</button>}
        <Link className="ratings-link" href="/best-cast-room">See the Best Cast Room →</Link></>:
      <button type="button" onClick={()=>void next(skipped,requested)}>Try again</button>}</section>:
    <section aria-label="Cast matchup" aria-busy={busy}><div className="lineup-heading">
      <div><h2 ref={heading} tabIndex={-1}>{match.title}</h2><span>{match.mode}{match.brief&&' · '+match.brief}</span></div>
      <button className="skip-title" type="button" disabled={busy} onClick={()=>changeSkipped([...new Set([...skipped,match.titleKey])])}>{loading?'Finding two casts…':skipText[match.medium]}</button>
    </div>
    <p>{castingRule} Casters can submit after one pick.</p>
    <div className="duel-grid" id="compared-casts">{match.cards.map((card,i)=>{
      const letter=i===0?'A':'B'
      return <article key={card.id} className="duel-card" aria-label={'Cast '+letter}>
        <h3>Cast {letter}</h3><p className="duel-byline">{card.house?'House cast':('Cast by '+card.name)} · {card.picks.length} of {card.roleCount} {card.roleCount===1?'role':'roles'} cast</p>
        <ul className="duel-credits">{card.picks.map((pick,k)=><li key={k}>
          <ActorPortrait compact className="duel-photo" name={pick.actor} src={pick.image}/>
          <span><small>{pick.role}</small><strong>{pick.actor}</strong></span>
        </li>)}</ul>
        {!card.house&&card.pitch&&<blockquote>{card.pitch}</blockquote>}
        <div className="rating-pick">
          <button type="button" className="primary" disabled={busy||stale} onClick={()=>pick(card.id)}>
            Pick cast {letter}</button>
        </div>
      </article>
    })}</div>
    {alert}{stale&&<div className="round-controls">
      <button type="button" className="primary" disabled={busy} onClick={()=>void next(skipped,requested,true)}>Load another pair →</button>
    </div>}
    {pendingPick&&<MemberSignIn title="Sign in to rate casts" close={()=>setPendingPick(null)} done={()=>{
      setPage(prev=>prev?{...prev,signedIn:true}:prev);setPendingPick(null);void submit(pendingPick,match,true)
    }}/>}
  </section>}
  </>
}

'use client'
import {useEffect,useRef,useState} from 'react'
import VoteButtons from '../tester/VoteButtons'
import MemberSignIn from '../tester/MemberSignIn'
import ActorPortrait from '../tester/ActorPortrait'
import {useCastingResource} from '../tester/useCastingResource'
import {roleKey} from '../../lib/tester/suggestions'
import {replacementMargin,type Board,type Direction} from '../../lib/top-cast/model'
import type {LibraryTitle,TesterActor} from '../../lib/tester/model'

type RequestBody={kind:'vote'|'nominate';role:string;actor:string;direction?:Direction}
const quickTitles=[['The Matrix','the-matrix'],['30 Rock','30-rock'],['Guards! Guards!','book-terry-pratchett-guards-guards'],['Discworld','universe-discworld']]
const readTitles=(body:unknown)=>(body as {titles:LibraryTitle[]}).titles
const readActors=(body:unknown)=>(body as {actors:TesterActor[]}).actors
const linkFor=(slug:string)=>'/top-cast?title='+encodeURIComponent(slug)
const labels:Record<string,string>={tv:'TV',film:'Movie',movie:'Movie',universe:'Universe',book:'Book'}
const typeLabel=(type:string)=>labels[type]??type

function PropertySearch({slug}:{slug:string}){
  const [query,setQuery]=useState(''),[limit,setLimit]=useState(12)
  const index=useCastingResource('/api/preview/titles',true,readTitles)
  const words=roleKey(query).split('-').filter(Boolean)
  const matches=words.length?(index.value??[]).filter(t=>{
    const label=roleKey([t.title,t.author,t.type,t.universe,t.keywords].filter(Boolean).join(' '))
    return words.every(w=>label.includes(w))
  }).sort((a,b)=>Number(roleKey(b.title)===roleKey(query))-Number(roleKey(a.title)===roleKey(query))||a.title.localeCompare(b.title)):[]
  return <div className="property-search">
    <label htmlFor="find-property">Find a property</label>
    <input id="find-property" type="search" placeholder="Search movies, TV shows, books, universes…" value={query}
      onChange={e=>{setQuery(e.target.value);setLimit(12)}}/>
    {query.trim()?<div className="property-results">
      {index.failed?<button onClick={index.retry}>Retry title search</button>:!index.value?<p>Loading titles…</p>:<>
        <p role="status">{matches.length?matches.length+' matching '+(matches.length===1?'property':'properties'):'No matching properties.'}</p>
        {matches.slice(0,limit).map(t=><a key={t.slug} href={linkFor(t.slug)}>{t.title}<small>{[typeLabel(t.type),t.author||t.year].filter(Boolean).join(' · ')}</small></a>)}
        {matches.length>limit&&<button onClick={()=>setLimit(limit+12)}>More titles</button>}
      </>}
    </div>:<div className="quick-properties">{quickTitles.map(([title,id])=><a key={id} href={linkFor(id)} aria-current={slug===id?'page':undefined}>{title}</a>)}</div>}
  </div>
}

export default function TopCastPage({slug}:{slug:string}){
  const [board,setBoard]=useState<Board|null>(null),[error,setError]=useState(''),[reload,setReload]=useState(0)
  const [busy,setBusy]=useState(''),[notice,setNotice]=useState(''),[pending,setPending]=useState<RequestBody|null>(null)
  const [searchRole,setSearchRole]=useState(''),[limit,setLimit]=useState(12),[nomRole,setNomRole]=useState(''),[actorQuery,setActorQuery]=useState('')
  const directory=useCastingResource('/api/preview/actor-directory',!!nomRole,readActors,90000)
  const endpoint='/api/preview/top-cast/'+encodeURIComponent(slug)
  useEffect(()=>{
    const controller=new AbortController();setError('')
    fetch(endpoint,{signal:controller.signal,cache:'no-store'}).then(async res=>{
      const result=await res.json()
      if(!res.ok)throw Error(result.error||'Unable to open this property.')
      if(!controller.signal.aborted)setBoard(result.board)
    }).catch(err=>{if(!controller.signal.aborted)setError(err.message)})
    return ()=>controller.abort()
  },[endpoint,reload])
  // Mutations return a full lineup, including promotions. Apply them in the user's click order.
  const writes=useRef<Promise<void>>(Promise.resolve())
  function send(body:RequestBody,afterLogin=false):Promise<void>{
    if(!board?.signedIn&&!afterLogin){setPending(body);return Promise.resolve()}
    const write=writes.current.then(async()=>{
      setNotice('')
      if(body.kind==='nominate')setBusy(body.role)
      try{
        const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
        const result=await res.json()
        if(res.status===401){setPending(body);return}
        if(result.board)setBoard(result.board)
        if(!res.ok)throw Error(result.error||result.message||'Your vote could not be saved. Try again.')
        if(body.kind==='nominate'){setNomRole('');setActorQuery('')}
        if(result.message)setNotice(result.message)
      }catch(err){
        setNotice(err instanceof Error?err.message:'Please try again.')
        throw err
      }finally{if(body.kind==='nominate')setBusy('')}
    })
    writes.current=write.catch(()=>{})
    return write
  }
  const roles=(board?.roles??[]).filter(role=>roleKey(role.name).includes(roleKey(searchRole)))
  const names=actorQuery.trim()?(directory.value??[]).filter(a=>roleKey(a.name).includes(roleKey(actorQuery))).slice(0,8):[]
  return <>
    <header className="cast-hero"><div><h1>Top Cast</h1>
      <p>Opening picks come from published casts and the actor catalogue. Vote on each character. When a pick has {replacementMargin} more downvotes than upvotes, the next actor takes the role.</p>
    </div><PropertySearch slug={slug}/></header>
    {error?<p role="alert">{error} <button onClick={()=>setReload(n=>n+1)}>Try again</button></p>:!board?<p role="status">Opening cast…</p>:<section aria-labelledby="cast-property">
      <div className="lineup-heading"><h2 id="cast-property">{board.title}</h2><a href={'/?title='+encodeURIComponent(slug)}>Cast it yourself</a></div>
      {board.roles.length>12&&<label className="character-filter">Find a character<input type="search" value={searchRole} onChange={e=>{setSearchRole(e.target.value);setLimit(12)}}/></label>}
      <p className="vote-notice" role="status">{notice}</p>
      <div className="top-lineup">{roles.slice(0,limit).map(slot=><article key={slot.id} aria-label={slot.name}>
        <h3>{slot.name}</h3>
        <div className="top-pick">{slot.actor?<><ActorPortrait name={slot.actor.name} src={slot.actor.image} className="top-headshot"/><div>
          <strong>{slot.actor.name}</strong>
          <VoteButtons key={slot.actor.id} label={slot.actor.name+' as '+slot.name} tally={slot}
            onVote={direction=>send({kind:'vote',role:slot.id,actor:slot.actor!.id,direction})}/>
        </div></>:<p>Open role. Nominate the first actor.</p>}</div>
        <div className="next-pick">{slot.next&&<small>Up next · {slot.next.name}</small>}
          <button className="nominate" aria-expanded={nomRole===slot.id} onClick={()=>{setNomRole(n=>n===slot.id?'':slot.id);setActorQuery('')}}>{nomRole===slot.id?'Close nominations':'Nominate an actor'}</button>
        </div>
        {nomRole===slot.id&&<div className="nomination-search"><label>Find an actor for {slot.name}<input type="search" autoFocus value={actorQuery} onChange={e=>setActorQuery(e.target.value)}/></label>
          {directory.failed?<button onClick={directory.retry}>Retry actor search</button>:!directory.value?<small>Loading actors…</small>:actorQuery.trim()&&!names.length?<small>No matching actors.</small>:names.map(a=><button disabled={!!busy} key={a.id} onClick={()=>void send({kind:'nominate',role:slot.id,actor:a.id}).catch(()=>{})}>{a.name}</button>)}
        </div>}
      </article>)}</div>
      {!roles.length&&<p>No matching characters.</p>}
      {roles.length>limit&&<button className="more-roles" onClick={()=>setLimit(n=>n+12)}>Show more characters</button>}
    </section>}
    {pending&&<MemberSignIn title="Sign in to Top Cast" close={()=>setPending(null)} done={()=>{const action=pending;setPending(null);setBoard(b=>b?{...b,signedIn:true}:b);void send(action,true).catch(()=>{})}}/>}
  </>
}

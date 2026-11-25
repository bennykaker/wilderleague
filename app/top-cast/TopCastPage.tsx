'use client'
import {useEffect,useRef,useState} from 'react'
import ActorPortrait from '../tester/ActorPortrait'
import {useCastingResource} from '../tester/useCastingResource'
import {roleKey} from '../../lib/tester/suggestions'
import {replacementMargin,type Board,type Direction,type Slot} from '../../lib/top-cast/model'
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

function SignIn({done,close}:{done:()=>void;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [register,setRegister]=useState(false),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close()},[])
  return <dialog ref={dialog} className="cast-sign-in" aria-labelledby="tc-auth-title" onCancel={close}>
    <form onSubmit={async e=>{
      e.preventDefault();setBusy(true);setMessage('')
      const values=new FormData(e.currentTarget)
      try{
        const res=await fetch('/api/preview/'+(register?'register':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(values))})
        const result=await res.json()
        if(!res.ok)throw Error(result.error||'Unable to sign in.')
        done()
      }catch(err){setMessage(err instanceof Error?err.message:'Unable to sign in.')}finally{setBusy(false)}
    }}>
      <h2 id="tc-auth-title">{register?'Create an account':'Sign in to Top Cast'}</h2>
      <label>Username<input autoFocus required name="username" autoComplete="username"/></label>
      <label>Password<input required name="password" type="password" autoComplete={register?'new-password':'current-password'}/></label>
      {message&&<p role="alert">{message}</p>}
      <button className="primary" disabled={busy}>{register?'Create account':'Sign in'}</button>
      <button type="button" onClick={close}>Cancel</button>
      <button className="auth-switch" type="button" onClick={()=>{setRegister(!register);setMessage('')}}>{register?'Use an existing account':'Create an account'}</button>
    </form>
  </dialog>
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
  async function send(body:RequestBody,afterLogin=false){
    if(busy)return
    if(!board?.signedIn&&!afterLogin){setPending(body);return}
    setBusy(body.role);setNotice('')
    try{
      const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      const result=await res.json()
      if(res.status===401){setPending(body);return}
      if(result.board)setBoard(result.board)
      if(!res.ok)throw Error(result.error||result.message||'Please try again.')
      if(body.kind==='nominate'){setNomRole('');setActorQuery('')}
      setNotice(result.message|| (body.direction===0?'Vote removed.':'Vote saved.'))
    }catch(err){setNotice(err instanceof Error?err.message:'Please try again.')}finally{setBusy('')}
  }
  function vote(slot:Slot,direction:Direction){
    if(slot.actor)void send({kind:'vote',role:slot.id,actor:slot.actor.id,direction:slot.mine===direction?0:direction})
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
          <div className="role-ballot">
            <button disabled={!!busy} aria-pressed={slot.mine===1} aria-label={'Upvote '+slot.actor.name+' as '+slot.name} onClick={()=>vote(slot,1)}>▲ <span>{slot.up}</span></button>
            <button disabled={!!busy} aria-pressed={slot.mine===-1} aria-label={'Downvote '+slot.actor.name+' as '+slot.name} onClick={()=>vote(slot,-1)}>▼ <span>{slot.down}</span></button>
          </div>
        </div></>:<p>Open role. Nominate the first actor.</p>}</div>
        <div className="next-pick">{slot.next&&<small>Up next · {slot.next.name}</small>}
          <button className="nominate" aria-expanded={nomRole===slot.id} onClick={()=>{setNomRole(n=>n===slot.id?'':slot.id);setActorQuery('')}}>{nomRole===slot.id?'Close nominations':'Nominate an actor'}</button>
        </div>
        {nomRole===slot.id&&<div className="nomination-search"><label>Find an actor for {slot.name}<input type="search" autoFocus value={actorQuery} onChange={e=>setActorQuery(e.target.value)}/></label>
          {directory.failed?<button onClick={directory.retry}>Retry actor search</button>:!directory.value?<small>Loading actors…</small>:actorQuery.trim()&&!names.length?<small>No matching actors.</small>:names.map(a=><button disabled={!!busy} key={a.id} onClick={()=>send({kind:'nominate',role:slot.id,actor:a.id})}>{a.name}</button>)}
        </div>}
      </article>)}</div>
      {!roles.length&&<p>No matching characters.</p>}
      {roles.length>limit&&<button className="more-roles" onClick={()=>setLimit(n=>n+12)}>Show more characters</button>}
    </section>}
    {pending&&<SignIn close={()=>setPending(null)} done={()=>{const action=pending;setPending(null);setBoard(b=>b?{...b,signedIn:true}:b);void send(action,true)}}/>}
  </>
}

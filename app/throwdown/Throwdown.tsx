'use client'
import {useEffect,useState} from 'react'
import MemberSignIn from '../tester/MemberSignIn'
import ActorPortrait from '../tester/ActorPortrait'
import {gameRequest} from './client'
import {reactions,type Arena,type Pair,type Receipt,type Entry} from '../../lib/throwdown/model'

type Round={choices:Arena[];arena:string;pair:Pair|null;signedIn:boolean}
function Credits({entry,expanded}:{entry:Entry;expanded:boolean}){
  return <ul className="duel-credits">{(expanded?entry.picks:entry.picks.slice(0,3)).map(p=>
    <li key={p.role}><ActorPortrait name={p.actor} src={p.image} className="duel-photo" compact/>
      <span><small>{p.role}</small><strong>{p.actor}</strong></span></li>)}</ul>
}
export default function Throwdown({initial}:{initial:string}){
  const [challenge,setChallenge]=useState(initial),[revision,reload]=useState(0)
  const [round,setRound]=useState<Round|null>(null),[receipt,setReceipt]=useState<Receipt|null>(null)
  const [choice,setChoice]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false),[auth,setAuth]=useState(false),[expanded,setExpanded]=useState(false)
  useEffect(()=>{
    const controller=new AbortController()
    setLoading(true);setReceipt(null);setError('');setChoice('');setExpanded(false)
    gameRequest<Round>('throwdown?challenge='+encodeURIComponent(challenge),undefined,controller.signal).then(data=>{
      if(!controller.signal.aborted)setRound(data)
    }).catch(e=>{if(!controller.signal.aborted){setRound(null);setError(e.message)}})
    .finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return ()=>controller.abort()
  },[challenge,revision])
  const pair=round?.pair
  async function submit(selected:string,react=false){
    if(!round?.signedIn){setAuth(true);return}
    if(!pair||busy)return
    setBusy(true);setError('')
    try{
      const data=await gameRequest<{receipt:Receipt}>('throwdown',react?{action:'react',id:pair.id,emoji:selected}:{action:'vote',id:pair.id,choice:selected})
      setReceipt(data.receipt);if(!react)setChoice(selected)
    }catch(e){const err=e as Error&{status:number};if(err.status===401)setAuth(true);else setError(err.message)}
    finally{setBusy(false)}
  }
  return <>
    <header className="cast-hero"><div><h1>The Throwdown</h1><p className="duel-tagline">Two casts enter. One cast leaves.</p></div>
      {round&&<label className="arena-select">Pick a challenge<select value={round.arena} disabled={busy||loading} onChange={e=>{const id=e.target.value;setChallenge(id);history.replaceState(null,'','/throwdown?challenge='+encodeURIComponent(id))}}>
        {round.choices.map(a=><option key={a.id} value={a.id}>{a.label} · {a.title}</option>)}</select></label>}</header>
    {error&&<p role="alert">{error} <button onClick={()=>reload(r=>r+1)}>Reload matchup</button></p>}
    {loading?<p role="status">Drawing a pair…</p>:round&&(!pair?<section><h2>You’ve seen every available pair.</h2><p>Pick another challenge or come back when someone enters a cast.</p></section>:<>
      <div className="lineup-heading"><h2>{round.choices.find(a=>a.id===round.arena)?.title}</h2>
        <span>{pair.exhibition?'Exhibition · outside the record':'Member matchup'}</span></div>
      <div className="duel-grid">{pair.entries.map((entry,i)=><article className={'duel-card'+(receipt&&choice===entry.id?' duel-picked':'')} key={entry.id}>
        <h3>Cast {i===0?'A':'B'}</h3>
        <p className="duel-byline">{entry.house?'House cast · AI':<a href={'/trophy-room/'+encodeURIComponent(entry.name)}>{entry.name}</a>}</p>
        <Credits entry={entry} expanded={expanded}/>
        {entry.pitch&&<blockquote>{entry.pitch}</blockquote>}
        {receipt?<p className="duel-tally"><strong>{receipt.votes[i]}</strong> {receipt.votes[i]===1?'vote':'votes'}{choice===entry.id?' · Your pick':''}</p>:
          <button className="primary" disabled={busy} onClick={()=>submit(entry.id)}>Pick Cast {i===0?'A':'B'}</button>}
      </article>)}</div>
      {pair.entries.some(e=>e.picks.length>3)&&<button className="all-roles" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Show first three roles':'See all roles in both casts'}</button>}
      {receipt?<div className="round-controls"><div role="group" aria-label="React to the matchup">{reactions.map(r=>
        <button key={r.emoji} title={r.label} aria-label={r.label+' · '+(receipt.counts[r.emoji]??0)} aria-pressed={receipt.reaction===r.emoji} disabled={busy}
          onClick={()=>submit(receipt.reaction===r.emoji?'':r.emoji,true)}>{r.emoji} {receipt.counts[r.emoji]??0}</button>)}</div>
        <button className="primary" disabled={busy} onClick={()=>reload(n=>n+1)}>Next pair</button></div>:
        <p className="muted">{round.signedIn?'Pick the cast you’d rather watch to see the vote.':'Sign in to pick a cast and see the vote.'}</p>}
    </>)}
    <details><summary>How the record works</summary><p>Each member-versus-member vote gives one cast a win and the other a loss. House casts play exhibitions. Each week, the member cast with the most wins in each challenge earns a crisp virtual high five. Ties go to fewer losses, then the earlier entry. A new week starts Monday at midnight UTC.</p></details>
    {auth&&<MemberSignIn title="Sign in to the Throwdown" close={()=>setAuth(false)} done={()=>{setAuth(false);reload(n=>n+1)}}/>}
  </>
}

'use client'
import {useEffect,useState} from 'react'
import type {Room} from '../../lib/competition/model'
import {gameRequest} from '../throwdown/client'

export default function Rankings(){
  const [room,setRoom]=useState<Room|null>(null),[category,setCategory]=useState<'best'|'hear'>('best')
  const [error,setError]=useState(''),[attempt,setAttempt]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    gameRequest<Room>('best-cast-room',undefined,controller.signal).then(setRoom).catch(e=>{
      if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not load the room.')
    })
    return()=>controller.abort()
  },[attempt])
  const best=category==='best'
  return <section aria-label="Cast rankings">
    <div className="rating-filters" role="group" aria-label="Choose a ranking">
      <button type="button" aria-pressed={best} onClick={()=>setCategory('best')}>Best Casts</button>
      <button type="button" aria-pressed={!best} onClick={()=>setCategory('hear')}>Hear Me Out</button>
    </div>
    <p>{best?'Player casts, ranked by head-to-head wins.':'Unlikely casts, ranked by how many voters gave them a Hear Me Out.'}</p>
    {error?<div role="alert">{error} <button type="button" onClick={()=>{setError('');setAttempt(n=>n+1)}}>Try again</button></div>:
      !room?<p role="status">Loading casts…</p>:room[category].length?
      <Results rows={room[category]} wins={best}/>:
      <p className="rating-empty">{best?'The first player cast to win a matchup takes the first spot.':'The first cast to get a Hear Me Out will appear here.'}</p>}
    {best&&!!room?.house?.length&&<details className="house-results" open={!room.best.length}><summary>House cast results</summary>
      <p>House matchups count here while players compete for the top spot.</p><Results rows={room.house} wins/></details>}
  </section>
}

function Results({rows,wins}:{rows:Room['best'];wins:boolean}){
  return <ol className="cast-rankings">{rows.map(row=><li key={row.id}>
    <a href={'/cast/'+row.id}><strong>{row.title}</strong>{row.lead&&row.role&&<span className="ranking-lead">{row.lead} as {row.role}</span>}<small>{row.house?'House cast':'Cast by '+row.name}</small></a>
    <span>{wins?row.wins+' '+(row.wins===1?'win':'wins')+' in '+row.played+' '+(row.played===1?'matchup':'matchups'):row.hear+' '+(row.hear===1?'vote':'votes')}</span>
  </li>)}</ol>
}

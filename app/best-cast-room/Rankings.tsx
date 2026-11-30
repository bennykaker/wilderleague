'use client'
import {useEffect,useState} from 'react'
import type {Room} from '../../lib/competition/model'
import CastCredit from '../tester/CastCredit'
import {gameRequest} from '../throwdown/client'

export default function Rankings(){
  const [room,setRoom]=useState<Room|null>(null)
  const [error,setError]=useState(''),[attempt,setAttempt]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    gameRequest<Room>('best-cast-room',undefined,controller.signal).then(setRoom).catch(e=>{
      if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not load the room.')
    })
    return()=>controller.abort()
  },[attempt])
  return <section aria-label="Cast rankings">
    <p>Player casts, ranked by head-to-head wins.</p>
    {error?<div role="alert">{error} <button type="button" onClick={()=>{setError('');setAttempt(n=>n+1)}}>Try again</button></div>:
      !room?<p role="status">Loading casts…</p>:room.best.length?
      <Results rows={room.best}/>:
      <p className="rating-empty">The first player cast to win a matchup takes the first spot.</p>}
    {!!room?.house?.length&&<details className="house-results" open={!room.best.length}><summary>House cast results</summary>
      <p>House matchups count here while players compete for the top spot.</p><Results rows={room.house}/></details>}
  </section>
}

function Results({rows}:{rows:Room['best']}){
  return <ol className="cast-rankings">{rows.map(row=><li key={row.id}>
    <a href={'/cast/'+row.id}><strong>{row.title}</strong>{row.lead&&row.role&&<CastCredit pick={{role:row.role,actor:row.lead,image:row.image,originalActor:row.originalActor,originalImage:row.originalImage}}/>}<small>{row.house?'House cast':'Cast by '+row.name}</small></a>
    <span>{row.wins} {row.wins===1?'win':'wins'} in {row.played} {row.played===1?'matchup':'matchups'}</span>
  </li>)}</ol>
}

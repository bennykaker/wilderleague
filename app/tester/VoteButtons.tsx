'use client'
import {useEffect,useRef,useState} from 'react'
import type {Vote} from '../../lib/tester/leaderboard'
import {projectVote,type VoteTally} from '../../lib/tester/leaderboard'
import './vote-buttons.css'

type Props={
  label:string
  tally:VoteTally
  disabled?:boolean
  onVote:(direction:Vote)=>Promise<void>
}
export default function VoteButtons({label,tally,disabled,onVote}:Props){
  const [intent,setIntent]=useState<Vote|null>(null)
  const [error,setError]=useState('')
  const desired=useRef<Vote|null>(null),writing=useRef(false),mounted=useRef(true)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
  const shown=intent===null?tally:projectVote(tally,intent)
  async function choose(direction:Vote){
    desired.current=direction
    setIntent(direction)
    setError('')
    if(writing.current)return
    writing.current=true
    try{
      while(mounted.current){
        const requested:Vote=desired.current!
        await onVote(requested)
        if(desired.current===requested)break
      }
    }catch(err){
      if(mounted.current)setError(err instanceof Error?err.message:'Your vote could not be saved. Tap to try again.')
    }finally{
      writing.current=false
      desired.current=null
      if(mounted.current)setIntent(null)
    }
  }
  return <div className="vote-widget">
    <div className="vote-pair" role="group" aria-label={'Vote on '+label}>
      {([1,-1] as const).map(direction=>{
        const action=direction===1?'Upvote':'Downvote'
        const count=direction===1?shown.up:shown.down
        const selected=shown.mine===direction
        return <button type="button" key={direction} disabled={disabled} aria-pressed={selected}
          aria-label={action+' '+label+', '+count} title={selected?'Remove your vote':action}
          onClick={()=>void choose((desired.current??tally.mine)===direction?0:direction)}>
          <span aria-hidden="true">{direction===1?'↑':'↓'}</span> {count}
        </button>
      })}
    </div>
    {error&&<small role="alert">{error}</small>}
  </div>
}

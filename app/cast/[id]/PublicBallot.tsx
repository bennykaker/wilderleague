'use client'
import {useEffect,useState} from 'react'
import type {Vote,VoteTally} from '../../../lib/tester/leaderboard'
import {gameRequest} from '../../throwdown/client'
import VoteButtons from '../../tester/VoteButtons'
import MemberSignIn from '../../tester/MemberSignIn'

type Response={cast:{rating:VoteTally};signedIn?:boolean;own?:boolean}
export default function PublicBallot({id,title}:{id:string;title:string}){
 const [data,setData]=useState<Response|null>(null),[pending,setPending]=useState<Vote|null>(null)
 const [error,setError]=useState(''),[revision,setRevision]=useState(0)
 useEffect(()=>{
   const stop=new AbortController()
   gameRequest<Response>('cast?id='+id,undefined,stop.signal).then(setData).catch(e=>{if(!stop.signal.aborted)setError(e.message)})
   return ()=>stop.abort()
 },[id,revision])
 async function vote(direction:Vote,signedIn=data?.signedIn){
   if(!signedIn){setPending(direction);return}
   try{
     const result=await gameRequest<Response>('vote',{id,category:'best',direction})
     setData({...result,signedIn:true})
   }catch(e){if((e as {status:number}).status===401){setPending(direction);return}throw e}
 }
 return <section aria-label="Public voting">{data?<VoteButtons label={title+' cast'} disabled={data.own} tally={data.cast.rating} onVote={vote}/>:!error&&<p>Loading votes…</p>}
  {error&&<p role="alert">{error} <button onClick={()=>{setError('');setRevision(n=>n+1)}}>Retry</button></p>}
  {pending!==null&&<MemberSignIn title="Sign in to vote" close={()=>setPending(null)} done={async()=>{
    const direction=pending;setPending(null);try{await vote(direction,true)}catch(e){setError((e as Error).message)}
  }}/>}
 </section>
}

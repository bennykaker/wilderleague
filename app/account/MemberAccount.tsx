'use client'
import {useEffect,useState} from 'react'
import type {User} from '../../lib/tester/model'
import MemberSignIn from '../tester/MemberSignIn'
import {gameRequest} from '../throwdown/client'

export default function MemberAccount(){
  const [user,setUser]=useState<User|null|undefined>(undefined)
  const [signIn,setSignIn]=useState(false)
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  const [signingOut,setSigningOut]=useState(false)
  useEffect(()=>{
    const controller=new AbortController()
    gameRequest<{user:User|null}>('me',undefined,controller.signal)
      .then(data=>{if(!controller.signal.aborted)setUser(data.user)})
      .catch(err=>{if(!controller.signal.aborted)setError(err.message)})
    return ()=>controller.abort()
  },[attempt])

  async function signOut(){
    setSigningOut(true)
    setError('')
    try{await gameRequest('logout',{});setUser(null)}
    catch(err){setError((err as Error).message)}
    finally{setSigningOut(false)}
  }

  return <section aria-label="Member account">
    {error&&<p role="alert">{error} {user===undefined&&<button onClick={()=>{setError('');setAttempt(n=>n+1)}}>Try again</button>}</p>}
    {user===undefined&&!error&&<p role="status">Loading account…</p>}
    {user===null&&<button className="primary" onClick={()=>setSignIn(true)}>Sign in</button>}
    {user&&<><h2>{user.username}</h2><div className="actions"><a className="entry-next" href="/account/trophy-room">Trophy Room</a><button onClick={signOut} disabled={signingOut}>Sign out</button></div></>}
    {signIn&&<MemberSignIn title="Sign in to your account" close={()=>setSignIn(false)} done={member=>{setUser(member);setSignIn(false)}}/>}
  </section>
}

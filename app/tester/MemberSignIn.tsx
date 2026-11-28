'use client'
import type {User} from '../../lib/tester/model'
import {useEffect,useRef,useState} from 'react'

export default function MemberSignIn({done,close,title}:{done:(user:User)=>void;close:()=>void;title:string}){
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
        done(result.user)
      }catch(err){setMessage(err instanceof Error?err.message:'Unable to sign in.')}finally{setBusy(false)}
    }}>
      <h2 id="tc-auth-title">{register?'Create an account':title}</h2>
      <label>Username<input autoFocus required name="username" autoComplete="username"/></label>
      <label>Password<input required name="password" type="password" autoComplete={register?'new-password':'current-password'}/></label>
      {message&&<p role="alert">{message}</p>}
      <button className="primary" disabled={busy}>{register?'Create account':'Sign in'}</button>
      <button type="button" onClick={close}>Cancel</button>
      <button className="auth-switch" type="button" onClick={()=>{setRegister(!register);setMessage('')}}>{register?'Use an existing account':'Create an account'}</button>
    </form>
  </dialog>
}

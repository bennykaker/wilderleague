import {cache} from 'react'
import {HostedStore} from './hosted-store'
import {getTesterStore} from './store'

export const publicCast=cache(async(id:string)=>{
  if(!/^[a-f0-9-]{36}$/i.test(id))return null
  const store=process.env.WILDERLEAGUE_PUBLIC==='1'?new HostedStore():process.env.WILDERLEAGUE_PREVIEW==='1'?getTesterStore():null
  const cast=await store?.cast(id)
  return cast?.published?cast:null
})

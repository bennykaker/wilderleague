import {type NextRequest} from 'next/server'
import {getProperty,nomination} from '../../../../../lib/top-cast/properties'
import {runBallot} from '../../../../../lib/top-cast/storage'
import type {Action} from '../../../../../lib/top-cast/model'
import {HostedStore} from '../../../../../lib/tester/hosted-store'
import {getTesterStore,StoreError} from '../../../../../lib/tester/store'

export const dynamic='force-dynamic'
type Context={params:Promise<{slug:string}>}
const headers={'Cache-Control':'private, no-store'}
function error(message:string,status:number){return Response.json({error:message},{status,headers})}

async function handle(request:NextRequest,context:Context){
  if(process.env.WILDERLEAGUE_PUBLIC!=='1'&&process.env.WILDERLEAGUE_PREVIEW!=='1')return error('Top Cast is unavailable.',403)
  const {slug}=await context.params
  if(!/^[a-z0-9-]{1,150}$/.test(slug))return error('Unknown property.',404)
  try{
    const store=process.env.WILDERLEAGUE_PUBLIC==='1'?new HostedStore():getTesterStore()
    const posting=request.method==='POST'
    if(posting&&(request.headers.get('origin')!==request.nextUrl.origin||!request.headers.get('content-type')?.includes('application/json')))return error('Reload the page to vote.',403)
    const user=await store.user(request.cookies.get('wl_tester_session')?.value)
    let action:Action|undefined
    if(posting){
      if(!user)return error('Sign in to vote or nominate an actor.',401)
      const raw=await request.text()
      if(raw.length>1500)return error('Invalid ballot.',400)
      let body
      try{body=JSON.parse(raw)}catch{return error('Invalid ballot.',400)}
      if(!body||typeof body.role!=='string'||typeof body.actor!=='string')return error('Choose a role and an actor.',400)
      await store.limit('top-cast:'+user.id,180,3600000)
      if(body.kind==='nominate'){
        const pick=await nomination(slug,body.role,body.actor)
        if(!pick)return error('Choose an eligible actor for this role.',400)
        action={kind:'nominate',role:body.role,pick}
      }else if(body.kind==='vote'&&[-1,0,1].includes(body.direction)){
        action={kind:'vote',role:body.role,actor:body.actor,direction:body.direction}
      }else return error('Invalid ballot.',400)
    }
    const property=await getProperty(slug)
    const result=await runBallot({property,member:user?.id??'',action})
    return Response.json(result,{status:result.status,headers})
  }catch(err){
    if(err instanceof StoreError)return error(err.message,err.status)
    if(err instanceof Error && err.message.startsWith('This title has no casting roles'))return error('This property has no character roster yet.',404)
    console.error('Top Cast request failed',err instanceof Error?err.message:'unknown error')
    return error('Top Cast could not load. Please try again.',503)
  }
}
export const GET=handle
export const POST=handle

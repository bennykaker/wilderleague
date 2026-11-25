import {getCloudflareContext} from '@opennextjs/cloudflare'
import {mkdirSync} from 'node:fs'
import path from 'node:path'
import {ballot,initialize,type Query} from './ballot'
import type {BoardRequest,BoardReply} from './model'

declare global {
  interface CloudflareEnv {
    TOP_CAST:{getByName(name:string):{fetch(request:Request):Promise<Response>}}
  }
}
export async function runBallot(input:BoardRequest):Promise<BoardReply> {
  if(process.env.WL_CLOUDFLARE==='1'){
    const stub=getCloudflareContext().env.TOP_CAST.getByName(input.property.slug)
    const result=await stub.fetch(new Request('https://top-cast.internal/ballot',{method:'POST',body:JSON.stringify(input)}))
    if(!result.ok)throw Error('The vote service is unavailable.')
    return result.json()
  }
  const {DatabaseSync}:typeof import('node:sqlite')=require('node:sqlite')
  const dir=path.join(process.cwd(),'.preview-data','top-cast')
  mkdirSync(dir,{recursive:true,mode:0o700})
  const db=new DatabaseSync(path.join(dir,input.property.slug+'.sqlite'))
  const query:Query=(sql,...args)=>db.prepare(sql).all(...args) as ReturnType<Query>
  try{
    db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE')
    initialize(query)
    const result=ballot(query,input)
    db.exec('COMMIT')
    return result
  }finally{db.close()}
}

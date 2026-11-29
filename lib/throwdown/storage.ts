import {getCloudflareContext} from '@opennextjs/cloudflare'
import {mkdirSync} from 'node:fs'
import path from 'node:path'
import type {Query} from '../top-cast/ballot'
import {initialize,play} from './game'
import type {Command,Reply} from './model'
import {StoreError} from '../tester/store'

declare global {interface CloudflareEnv {THROWDOWN:{getByName(name:string):{fetch(request:Request):Promise<Response>}}}}
export async function throwdown(cmd:Command):Promise<Reply>{
  let result:Reply
  if(process.env.WL_CLOUDFLARE==='1'){
    const stub=getCloudflareContext().env.THROWDOWN.getByName(cmd.kind==='ratings'?'cast-ratings':'wilder-league')
    const res=await stub.fetch(new Request('https://throwdown.internal/game',{method:'POST',body:JSON.stringify(cmd)}))
    if(!res.ok)throw new StoreError('Voting is temporarily unavailable.',503)
    result=await res.json()
  }else{
    const {DatabaseSync}:typeof import('node:sqlite')=require('node:sqlite')
    const dir=path.join(process.cwd(),'.preview-data');mkdirSync(dir,{recursive:true,mode:0o700})
    const db=new DatabaseSync(path.join(dir,'throwdown.sqlite'))
    const q:Query=(sql,...args)=>db.prepare(sql).all(...args) as ReturnType<Query>
    try{db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE');initialize(q);result=play(q,cmd);db.exec('COMMIT')}finally{db.close()}
  }
  if(result.error)throw new StoreError(result.error,result.status??400)
  return result
}

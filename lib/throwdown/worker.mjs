import {DurableObject} from 'cloudflare:workers'
import {initialize,play} from './game.ts'

export class ThrowdownLeague extends DurableObject {
  constructor(ctx,env){
    super(ctx,env)
    this.query=(sql,...args)=>ctx.storage.sql.exec(sql,...args).toArray()
    initialize(this.query)
  }
  async fetch(request){
    const cmd=await request.json()
    return Response.json(this.ctx.storage.transactionSync(()=>play(this.query,cmd)))
  }
}

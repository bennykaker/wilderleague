import {DurableObject} from 'cloudflare:workers'
import {ballot,initialize} from './ballot.ts'

export class TopCastBallots extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env)
    this.query=(sql,...args)=>ctx.storage.sql.exec(sql,...args).toArray()
    initialize(this.query)
  }
  async fetch(request) {
    const input=await request.json()
    return Response.json(this.ctx.storage.transactionSync(()=>ballot(this.query,input)))
  }
}

import {matchupKey,preloadCount,type BookOption,type Match,type MatchBatch,type MatchPage} from './model'

type Loader=(count:number,excludePairs:string[],signal:AbortSignal)=>Promise<MatchBatch>

// One queue belongs to one filter and viewer. Closing it discards all pending offers.
export class MatchQueue {
  private controller=new AbortController()
  private waiting:Match[]=[]
  private current:Match|null=null
  private filling:Promise<void>|null=null
  private exhausted=false
  private books:BookOption[]=[]
  private signedIn=false

  constructor(private load:Loader,private warm:(matches:Match[])=>void){}

  close(){this.controller.abort()}

  private refill(count:number){
    if(this.filling)return this.filling
    if(this.exhausted)return Promise.resolve()
    const held=this.current?[this.current,...this.waiting]:this.waiting
    const signal=this.controller.signal
    this.filling=this.load(count,held.map(matchupKey),signal).then(page=>{
      if(signal.aborted)return
      const offers=page.match?[page.match,...(page.upcoming??[])]:[]
      this.books=page.books
      this.signedIn=page.signedIn
      this.waiting.push(...offers)
      this.exhausted=offers.length<count
      if(this.current)this.warm([...this.waiting])
    }).finally(()=>{this.filling=null})
    return this.filling
  }

  async next():Promise<MatchPage>{
    if(!this.waiting.length)await this.refill(1)
    this.controller.signal.throwIfAborted()
    this.current=this.waiting.shift()??null
    if(this.current&&this.waiting.length<2){
      // A background failure leaves the visible matchup usable. Retry on demand.
      void this.refill(preloadCount-this.waiting.length).catch(()=>{})
    }
    return {match:this.current,books:this.books,signedIn:this.signedIn}
  }
}

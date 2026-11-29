import {DurableObject} from 'cloudflare:workers'

// Keep the existing binding and its stored ballots when retiring the public route.
export class TopCastBallots extends DurableObject {
  async fetch() {
    return new Response(null,{status:410})
  }
}

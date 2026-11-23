import {createHash} from 'node:crypto'

export const artSender = 'Wilder League <thanks@art.wilderleague.com>'

export function singleArtistEmail(value:string) {
  return value.length<=254 && /^[^\s@,;:<>"\\]+@[a-z0-9.-]+\.[a-z0-9-]+$/i.test(value)
}

type Artwork = {
  email:string
  reviewSubject:string
  reviewText:string
  filename:string
  bytes:Buffer
}

export async function sendArtwork(art:Artwork,deliver:typeof fetch=fetch) {
  const key=process.env.RESEND_API_KEY
  const inbox=process.env.ART_SUBMISSION_EMAIL
  if (!key || !inbox) throw new Error('Missing artwork inbox configuration.')
  if (!singleArtistEmail(art.email)) throw new Error('A single artist email is required.')
  const submissionId=createHash('sha256').update(JSON.stringify([art.email,art.reviewSubject,art.reviewText,art.filename])).update(art.bytes).digest('hex')
  const send=(kind:'review'|'receipt',body:Record<string,unknown>)=>deliver('https://api.resend.com/emails',{
    method:'POST',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'wl-art-'+kind+'-'+submissionId},
    body:JSON.stringify({from:artSender,...body}),
  })
  const review=await send('review',{
    to:inbox,reply_to:art.email,subject:art.reviewSubject,text:art.reviewText,
    attachments:[{filename:art.filename,content:art.bytes.toString('base64')}],
  })
  if (!review.ok) throw new Error('Review email was not accepted ('+review.status+').')

  // The artwork is already in the review inbox. An email failure must not ask the artist to resubmit it.
  // Use fixed copy so a public form can never send arbitrary text, links or attachments to a third party.
  const receipt={
    to:art.email,reply_to:inbox,subject:'Thanks for sending us your fan art!',
    text:"Hey, thanks for sending us your fan art! We’ve received it and we’ll take a look.\n\nThe Wilder League team",
  }
  for (let attempt=0;attempt<2;attempt++) {
    try {
      const response=await send('receipt',receipt)
      if (response.ok) return {ok:true,receiptSent:true}
      if (attempt===0 && (response.status===429 || response.status>=500)) {
        const seconds=Number(response.headers.get('Retry-After') || 1)
        if (Number.isFinite(seconds) && seconds>=0 && seconds<=3) {
          await new Promise(resolve=>setTimeout(resolve,seconds*1000))
          continue
        }
      }
      console.warn('Fan-art receipt was not accepted',response.status)
      break
    } catch {
      if (attempt===1) console.warn('Fan-art receipt service unavailable')
    }
  }
  return {ok:true,receiptSent:false}
}

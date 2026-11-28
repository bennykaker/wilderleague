import {sendArtwork,singleArtistEmail} from '../../../lib/fan-art-mail'
import {boundedForm,readArtwork} from '../../../lib/tester/contributions'
import {literaryChallenge} from '../../../lib/tester/books'
import {clientAddress} from '../../../lib/tester/client-address'
import {HostedStore} from '../../../lib/tester/hosted-store'
import {StoreError} from '../../../lib/tester/store'

export async function POST(req:Request) {
  if (process.env.WILDERLEAGUE_PUBLIC==='1') {
    const url=new URL(req.url)
    if (req.headers.get('origin')!==url.protocol+'//'+(req.headers.get('host')||url.host))
      return Response.json({error:'Reload this page and try again.'},{status:403})
    try {await new HostedStore().limit('fan-contribution:'+clientAddress(req),12,3600000)}
    catch (err) {return Response.json({error:'Please try again later.'},{status:err instanceof StoreError?err.status:503})}
  }

  let data:FormData
  try {data=await boundedForm(req)}
  catch (err) {return Response.json({error:err instanceof StoreError?err.message:'Could not read your submission.'},{status:err instanceof StoreError?err.status:400})}
  function field(key:string) {
    const value=data.get(key)
    return typeof value==='string'?value.trim():''
  }
  const name=field('name'),email=field('email'),character=field('character'),message=field('message')
  const title=literaryChallenge(field('slug'))?.title
  if(!title)return Response.json({error:'Choose a book or universe for fan art.'},{status:400})
  const file=data.get('file')
  if (!name || !title || !file || typeof file==='string' || !file.size)
    return Response.json({error:'Missing required fields.'},{status:400})
  if (!singleArtistEmail(email)) return Response.json({error:'Enter one valid email address.'},{status:400})
  if (field('consent')!=='yes') return Response.json({error:'Please confirm the licence declaration before submitting.'},{status:400})
  let artwork:Awaited<ReturnType<typeof readArtwork>>
  try {artwork=await readArtwork(file)}
  catch (err) {return Response.json({error:err instanceof StoreError?err.message:'Choose a readable image.'},{status:400})}
  const reviewText=['Artist: '+name,'Email: '+email,'Title: '+title,character&&'Character: '+character,message&&'Notes: '+message].filter(Boolean).join('\n\n')
  try {
    const result=await sendArtwork({
      email,reviewSubject:'Art submission: '+title+(character?' — '+character:'')+' (from '+name+')',
      reviewText,filename:artwork.filename,bytes:artwork.bytes,
    })
    return Response.json(result)
  } catch {return Response.json({error:'The review inbox could not accept your submission. Please try again.'},{status:503})}
}

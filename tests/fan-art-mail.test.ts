import test from 'node:test'
import assert from 'node:assert/strict'
import {sendArtwork} from '../lib/fan-art-mail'
import {receiveContribution} from '../lib/tester/contributions'
import type {HostedStore} from '../lib/tester/hosted-store'
import type {Challenge} from '../lib/tester/model'
import {POST} from '../app/api/submit-art/route'

const art={email:'artist@example.test',reviewSubject:'Art submission: Vimes',reviewText:'Artist’s private note',filename:'vimes.png',bytes:Buffer.from('art')}
const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aO8QAAAAASUVORK5CYII=','base64')

test('both public art forms send one fixed thank-you after the review email is accepted',async(t)=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({id:'accepted'}))
  const env={...process.env}
  process.env.RESEND_API_KEY='fixture'
  process.env.ART_SUBMISSION_EMAIL='review@example.test'
  delete process.env.WILDERLEAGUE_PUBLIC
  t.after(()=>{for(const k of ['RESEND_API_KEY','ART_SUBMISSION_EMAIL','WILDERLEAGUE_PUBLIC']){if(env[k]===undefined)delete process.env[k];else process.env[k]=env[k]}})
  const mail:{body:Record<string,unknown>;key:string|null}[]=[]
  const deliver:typeof fetch=async(_url,init)=>{
    mail.push({body:JSON.parse(String(init?.body)),key:new Headers(init?.headers).get('Idempotency-Key')})
    return Response.json({id:'accepted'})
  }
  globalThis.fetch=deliver
  const req=(form:FormData)=>new Request('https://test.invalid/api',{method:'POST',headers:{origin:'https://test.invalid'},body:form})
  const form=new FormData()
  for(const [key,value] of Object.entries({kind:'art',slug:'book-terry-pratchett-guards-guards',name:'An artist',credit:'An artist',title:'Guards! Guards!',character:'Vimes',email:art.email,message:art.reviewText,consent:'yes'}))form.set(key,value)
  form.set('file',new Blob([image],{type:'image/png'}),'vimes.png')
  const store={limit:async()=>{}} as unknown as HostedStore
  const roster=async()=>({title:'Guards! Guards!',libraryType:'book',roles:[]} as unknown as Challenge)
  for(const libraryType of ['tv','film','movie']){
    const screenRoster=async()=>({...await roster(),libraryType})
    await assert.rejects(receiveContribution(req(form),store,screenRoster,deliver),/Fan art is available for books and universes/)
  }
  assert.equal(mail.length,0)
  for(const submit of [()=>receiveContribution(req(form),store,roster,deliver),async()=>(await POST(req(form))).json()]){
    mail.length=0
    for(let i=0;i<2;i++)assert.deepEqual(await submit(),{ok:true,receiptSent:true})
    const [review,receipt]=mail
    assert.equal(review.body.to,'review@example.test')
    assert.equal(review.body.reply_to,art.email)
    assert.ok(review.body.attachments)
    assert.equal(receipt.body.to,art.email)
    assert.equal(receipt.body.reply_to,'review@example.test')
    assert.equal(receipt.body.attachments,undefined)
    assert.doesNotMatch(String(receipt.body.text),/private note/)
    assert.deepEqual(mail.slice(0,2),mail.slice(2))
    assert.ok(review.key && receipt.key && review.key!==receipt.key)
  }
  const failure=(...codes:number[])=>{let requests=0;const deliver:typeof fetch=async()=>new Response(null,{status:codes[requests++],headers:{'Retry-After':'0'}});return {deliver,count:()=>requests}}
  const rejected=failure(403)
  await assert.rejects(sendArtwork(art,rejected.deliver),/Review email/)
  assert.equal(rejected.count(),1)
  const retry=failure(200,429,200)
  assert.deepEqual(await sendArtwork(art,retry.deliver),{ok:true,receiptSent:true})
  const receiptFailure=failure(200,403)
  assert.deepEqual(await sendArtwork(art,receiptFailure.deliver),{ok:true,receiptSent:false})
  form.set('email','artist@example.test,other@example.test')
  mail.length=0
  assert.equal((await POST(req(form))).status,400)
  await assert.rejects(receiveContribution(req(form),store,roster,deliver),/email address/)
  assert.equal(mail.length,0)
})

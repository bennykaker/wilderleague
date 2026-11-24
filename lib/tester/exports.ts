import {imageSize} from 'image-size'
import type {CastSnapshot} from './model'
export {analysisPack} from './analysis-pack'

const xml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!))
function lines(text:string,width=30){const out:string[]=[];let line='';for(const word of text.split(/\s+/).flatMap(word=>word.match(new RegExp('.{1,'+width+'}','g'))||[])){if((line+' '+word).trim().length>width&&line){out.push(line);line=word}else line=(line+' '+word).trim()}if(line)out.push(line);return out}
async function photo(url:string){
 try{const u=new URL(url);if(u.protocol!=='https:'||u.hostname!=='image.tmdb.org'||!/^\/t\/p\/[^/]+\/[a-zA-Z0-9_.-]+$/.test(u.pathname))return ''
 u.pathname=u.pathname.replace(/^\/t\/p\/(?:original|w\d+)\//,'/t/p/w342/')
 const response=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(7000)});if(!response.ok)return ''
 const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>5_000_000)return ''
 const {type,width,height}=imageSize(bytes)
 if(!width||!height||width*height>8_000_000||!['jpg','png'].includes(type||''))return ''
 return 'data:image/'+(type==='jpg'?'jpeg':'png')+';base64,'+bytes.toString('base64')
 }catch{return ''}
}
async function renderCastPng(svg:string) {
 if(process.env.WL_CLOUDFLARE==='1'){
   const {workerBindings}=await import('./worker-bindings')
   return Buffer.from(await workerBindings().WL_MEDIA.renderCastPng(svg))
 }
 const {default:sharp}=await import('sharp')
 return sharp(Buffer.from(svg)).png().toBuffer()
}
export async function castImage(s:CastSnapshot){
 // Large ensembles use a readable credits sheet without fetching hundreds of portraits.
 if (s.actors.length>30) {
   const width=1080, rows=Math.ceil(s.actors.length/2), header=180, height=header+rows*86+60
   const credits=s.actors.map((actor,i)=>{
     const x=36+(i%2)*526,y=header+Math.floor(i/2)*86
     const roleLines=lines(s.challenge.roles[i].name,43).slice(0,2)
     return '<g>'+roleLines.map((l,j)=>`<text x="${x}" y="${y+j*18}" fill="#a78bfa" font-size="17">${xml(l)}</text>`).join('')+`<text x="${x}" y="${y+44}" fill="white" font-size="20">${xml(actor.name)}</text></g>`
   }).join('')
   const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="Arial,sans-serif"><rect width="100%" height="100%" fill="#09090b"/><text x="36" y="48" fill="#a78bfa" font-size="20">WilderLeague · Casting sheet</text><text x="36" y="110" font-size="40" fill="white">${xml(s.challenge.title)}</text>${credits}</svg>`
   return renderCastPng(svg)
 }
 const photos=await Promise.all(s.actors.map(a=>photo(a.image)))
 const titleLines=lines(s.challenge.title,38),header=140+titleLines.length*52
 const width=1080,rows=Math.ceil(s.actors.length/3),height=header+rows*430+80
 const cards=s.actors.map((a,i)=>{
  const x=50+(i%3)*330,y=header+Math.floor(i/3)*430
  return `<g><rect x="${x}" y="${y}" width="310" height="410" rx="8" fill="#18181c"/>${photos[i]?`<image href="${photos[i]}" x="${x}" y="${y}" width="310" height="260"/>`:`<text x="${x+155}" y="${y+145}" text-anchor="middle" fill="#a78bfa" font-size="48">${xml(a.name.split(' ').map(n=>n[0]).join(''))}</text>`}${lines(s.challenge.roles[i].name,30).slice(0,3).map((l,j)=>`<text x="${x+14}" y="${y+287+j*19}" fill="#a78bfa" font-size="17">${xml(l)}</text>`).join('')}${lines(a.name,23).slice(0,2).map((l,j)=>`<text x="${x+14}" y="${y+355+j*24}" fill="white" font-size="21">${xml(l)}</text>`).join('')}</g>`
 }).join('')
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="Arial, sans-serif"><rect width="100%" height="100%" fill="#09090b"/><text x="50" y="60" fill="#a78bfa" font-size="22">WILDERLEAGUE · TESTER CAST</text>${titleLines.map((l,j)=>`<text x="50" y="${118+j*52}" fill="white" font-size="42">${xml(l)}</text>`).join('')}<text x="50" y="${header-18}" fill="#e4e4e7" font-size="21">${xml(s.challenge.season)} · ${s.challenge.pool==='british'?'British actors':s.challenge.pool==='snl'?'SNL actors':s.challenge.pool==='all'?'Reboot cast':'Ensemble challenge'}</text>${cards}<text x="50" y="${height-45}" fill="#e4e4e7" font-size="18">Fan casting · Images from the WilderLeague catalogue · Made at WilderLeague</text></svg>`
 return renderCastPng(svg)
}

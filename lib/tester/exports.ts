import portraitFiles from '../../data/actor-portraits/files.json'
import {originalPortrait} from './cast-credits'
import {imageSize} from 'image-size'
import type {CastSnapshot} from './model'
export {analysisPack} from './analysis-pack'

const xml=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!))
function lines(text:string,width=30){const out:string[]=[];let line='';for(const word of text.split(/\s+/).flatMap(word=>word.match(new RegExp('.{1,'+width+'}','g'))||[])){if((line+' '+word).trim().length>width&&line){out.push(line);line=word}else line=(line+' '+word).trim()}if(line)out.push(line);return out}
type PortraitGroups=Map<number,Promise<Record<string,string>>>
const files:Record<string,string>=portraitFiles
async function photo(url:string,groups:PortraitGroups,allowRemote:boolean){
 try{
 const u=new URL(url)
 const tmdb=u.protocol==='https:'&&u.hostname==='image.tmdb.org'&&/^\/t\/p\/[^/]+\/[a-zA-Z0-9_.-]+$/.test(u.pathname)
 const key=tmdb?u.pathname.split('/').pop()!:url
 const bundled=Object.hasOwn(files,key)
 if(!bundled&&!(tmdb&&allowRemote))return ''
 if(bundled&&process.env.WL_CLOUDFLARE==='1'){
   const shard=key.charCodeAt(0)%32
   let group=groups.get(shard)
   if(!group){
     const {workerBindings}=await import('./worker-bindings')
     const response:Promise<Response>=workerBindings().ASSETS!.fetch('https://assets.local/cast-poster-portraits/'+shard+'.json')
     group=response.then(res=>res.ok?res.json() as Promise<Record<string,string>>:{}).catch(()=>({}))
     groups.set(shard,group)
   }
   const bytes=(await group)[key]
   if(bytes)return 'data:image/jpeg;base64,'+bytes
 }else if(bundled){
   const {default:sharp}=await import('sharp')
   const {join}=await import('node:path')
   const bytes=await sharp(join(process.cwd(),'public',files[key])).resize(120,150,{fit:'cover',position:'north'}).jpeg({quality:82}).toBuffer()
   return 'data:image/jpeg;base64,'+bytes.toString('base64')
 }
 if(!tmdb||!allowRemote)return ''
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
// Names remain legible even when a portrait is unavailable or the role is from a book.
export function castPosterSvg(s:CastSnapshot,portraits:{original:string;pick:string}[]){
 const width=1080,large=s.actors.length>30
 const hasOriginal=s.challenge.roles.some(r=>r.originalActor.trim())
 const columns=large&&!hasOriginal?3:1
 const row=large?96:142
 const titles=lines(s.challenge.title,36)
 const header=96+titles.length*50, height=header+50+Math.ceil(s.actors.length/columns)*row+64
 const text=(x:number,y:number,value:string,size:number,color='#f7f1e9')=>
   `<text x="${x}" y="${y}" font-size="${size}" fill="${color}">${xml(value)}</text>`
 function credit(x:number,y:number,name:string,photo:string){
   const inset=photo?84:0
   const portrait=inset?`<image href="${photo}" x="${x}" y="${y}" width="70" height="88" preserveAspectRatio="xMidYMid slice"/>`:''
   return portrait+lines(name,inset?18:24).slice(0,3).map((l,j)=>text(x+inset,y+28+j*26,l,23)).join('')
 }
 const credits=s.actors.map((a,i)=>{
   const y=header+52+Math.floor(i/columns)*row,r=s.challenge.roles[i]
   if(columns>1){
     const x=40+(i%columns)*340
     return lines(r.name,25).slice(0,2).map((l,j)=>text(x,y+j*20,l,17,'#dfc6f4')).join('')+
       lines(a.name,25).slice(0,2).map((l,j)=>text(x,y+46+j*23,l,20)).join('')
   }
   return `<path d="M44 ${y-10}h992" stroke="#514754"/>`+
     lines(r.name,20).slice(0,3).map((l,j)=>text(44,y+30+j*26,l,23,'#dfc6f4')).join('')+
     (hasOriginal?credit(340,y,r.originalActor||'—',portraits[i]?.original||''):'')+
     credit(hasOriginal?700:400,y,a.name,portraits[i]?.pick||'')
 }).join('')
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="Arial, sans-serif"><rect width="100%" height="100%" fill="#1b171e"/>`+
  text(44,44,'WILDER LEAGUE',23,'#dfc6f4')+titles.map((l,i)=>text(44,102+i*50,l,44)).join('')+
  text(44,header+15,columns>1?'MY CAST':'CHARACTER',19,'#dfc6f4')+(hasOriginal?text(340,header+15,'ORIGINAL CAST',19,'#dfc6f4'):'')+
  (columns>1?'':text(hasOriginal?700:400,header+15,'MY CAST',19,'#dfc6f4'))+credits+text(44,height-28,'wilderleague.com',22,'#dfc6f4')+'</svg>'
}
export async function castImage(s:CastSnapshot){
 const groups:PortraitGroups=new Map()
 const allowRemote=s.actors.length<=12
 const showPhotos=s.actors.length<=30||s.challenge.roles.some(role=>role.originalActor)
 const portraits=showPhotos?await Promise.all(s.actors.map(async (a,i)=>{
   const [original,pick]=await Promise.all([photo(s.challenge.roles[i].originalImage||originalPortrait(s.challenge.roles[i].originalActor),groups,allowRemote),photo(a.image,groups,allowRemote)])
   return {original,pick}
 })):[]
 return renderCastPng(castPosterSvg(s,portraits))
}

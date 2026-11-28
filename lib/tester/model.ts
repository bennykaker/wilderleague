import type {BoardRating} from './leaderboard'
export type TesterActor={id:string;name:string;image:string;knownFor:string;biography:string;nationality:string;ethnicity?:string;gender?:string;descriptionTags?:string[];birthYear?:number}
export type TesterRole={id:string;name:string;originalActor:string;originalImage?:string;description:string}
export type LibraryTitle={slug:string;title:string;type:string;year:number|null;author?:string;shelf?:string;universe?:string;bookCount?:number;roleCount?:number;keywords?:string}
export type Challenge={poolSourceId?:string;libraryType?:string;literary?:{kind:"book"|"universe";universe?:string;universeSlug?:string;books?:{title:string;slug:string;source:string}[]};id:string;title:string;season:string;rule:string;roles:TesterRole[];source:string;pool:string}
export type Catalogue={titles?:LibraryTitle[];challenges:Challenge[];actors:TesterActor[];pools:Record<string,string[]>}
export type CastInput={challengeId:string;picks:string[];pitch:string;publish:boolean;roleIds?:string[]}
export type CastSnapshot={challenge:Challenge;actors:TesterActor[];pitch:string;rosterRoles?:TesterRole[]}
export type User={id:string;username:string}
export type CastRecord={scores?:{best:number;hear:number}|null;rating?:BoardRating;id:string;ownerId:string;username:string;challengeId:string;snapshot:CastSnapshot;published:boolean;createdAt:string;best:number;hear:number;myBest:boolean;myHear:boolean}
export function acceptsRosterArt(challenge:Challenge) {
 const kind=challenge.literary?.kind??challenge.libraryType
 return kind==='book'||kind==='universe'
}
export function isBritish(value:string){return value.split(/[,;/|]/).some(s=>/^(british|united kingdom|uk|u\.k\.|england|english|scotland|scottish|wales|welsh|northern ireland|northern irish)$/i.test(s.trim()))}
export function validateCast(body:unknown,catalogue:Catalogue):CastInput{
 if(!body||typeof body!=='object')throw new Error('Invalid cast.')
 const b=body as Record<string,unknown>,c=catalogue.challenges.find(x=>x.id===b.challengeId)
 if(!c)throw new Error('Unknown challenge.')
 let roleIds:string[]|undefined
 if(b.roleIds!==undefined){
  if(!Array.isArray(b.roleIds)||!b.roleIds.length||b.roleIds.length>c.roles.length||!b.roleIds.every(id=>typeof id==='string'))throw new Error('Choose at least one character from this roster.')
  roleIds=b.roleIds as string[]
  const known=new Set(c.roles.map(role=>role.id))
  if(new Set(roleIds).size!==roleIds.length||roleIds.some(id=>!known.has(id)))throw new Error('Each character must belong to this roster and appear once.')
 }
 if(!Array.isArray(b.picks)||b.picks.length!==(roleIds?.length??c.roles.length)||!b.picks.every(x=>typeof x==='string'))throw new Error('Choose an actor for each selected role.')
 let picks=b.picks as string[]
 const eligible=new Set(catalogue.pools[c.id])
 if(picks.some(x=>!eligible.has(x)))throw new Error('One of these actors is outside this challenge’s pool.')
 if(new Set(picks).size!==picks.length)throw new Error('Use each actor only once.')
 if(roleIds){
  const paired=new Map(roleIds.map((id,i)=>[id,picks[i]]))
  roleIds=c.roles.filter(role=>paired.has(role.id)).map(role=>role.id)
  picks=roleIds.map(id=>paired.get(id)!)
 }
 if(typeof b.pitch!=='string'||b.pitch.length>1000)throw new Error('Keep your casting rationale to 1,000 characters.')
 if(typeof b.publish!=='boolean')throw new Error('Choose whether to submit this cast.')
 return {challengeId:c.id,picks,pitch:b.pitch.trim(),publish:b.publish,...(roleIds?{roleIds}:{})}
}
export function makeSnapshot(input:CastInput,catalogue:Catalogue):CastSnapshot{
 const challenge=catalogue.challenges.find(c=>c.id===input.challengeId)!
 const selected=challenge.roles.flatMap((role,i)=>{
  const slot=input.roleIds?input.roleIds.indexOf(role.id):i
  return slot<0?[]:[{role,actor:catalogue.actors.find(a=>a.id===input.picks[slot])!}]
 })
 return {challenge:{...challenge,roles:selected.map(entry=>entry.role)},actors:selected.map(entry=>entry.actor),pitch:input.pitch,
  ...(selected.length<challenge.roles.length?{rosterRoles:challenge.roles}:{})}
}

import {createHash} from 'node:crypto'
import {featuredBoards,programmeRoster} from '../tester/board-programme'
import {literaryChallenge} from '../tester/books'
import type {CastRecord,Catalogue,Challenge} from '../tester/model'
import {StoreError} from '../tester/store'
import {buildHouseCasts} from './houses'
import {throwdown} from './storage'
import type {Arena} from './model'

function arenaFor(challenge:Challenge):Arena{
  const {id,title,season}=challenge
  const slug=id==='custom'?'custom:'+createHash('sha256').update(JSON.stringify([title.trim().toLowerCase(),season,challenge.roles.map(r=>r.name.trim().toLowerCase())])).digest('hex').slice(0,24):id
  const featured=featuredBoards().find(f=>f.id===id)
  return {id:slug,title,label:featured?.label??(id.startsWith('weekly:')?season:id.startsWith('stunt:')?'House Rules Casting':season)}
}
async function ensure(arena:Arena,roster:Challenge,directory:()=>Promise<Catalogue>){
  if(!(await throwdown({kind:'ready',arena:arena.id})).ready){
    const houses=buildHouseCasts(roster,await directory())
    await throwdown({kind:'seed',arena,houses})
  }
}
export async function prepareEntry(roster:Challenge,directory:()=>Promise<Catalogue>){
  const arena=arenaFor(roster)
  await ensure(arena,roster,directory)
  return arena.id
}
export async function enterCast(arena:string,cast:CastRecord){
  if(!cast.published)throw new StoreError('This cast is private.',403)
  const snapshot=cast.snapshot
  await throwdown({kind:'enter',arena,owner:cast.ownerId,name:cast.username,cast:{id:cast.id,pitch:snapshot.pitch,
    picks:snapshot.challenge.roles.map((r,i)=>({role:r.name,actor:snapshot.actors[i].name,image:snapshot.actors[i].image}))}})
}
export async function openArena(requested:string|null,member:string,directory:()=>Promise<Catalogue>){
  const featured=featuredBoards().map(({id,title,label})=>({id,title,label}))
  const stored=(await throwdown({kind:'list'})).arenas??[]
  const choices=[...featured,...stored.filter(s=>!featured.some(f=>f.id===s.id))]
  const arena=choices.find(a=>a.id===(requested||choices[0].id))
  if(!arena)throw new StoreError('Unknown Throwdown challenge.',404)
  if(!stored.some(a=>a.id===arena.id)){
    const roster=programmeRoster(arena.id)??(arena.id.startsWith('free:')?literaryChallenge(arena.id.slice(5)):null)
    if(!roster)throw new StoreError('The challenge roster is unavailable.',503)
    await ensure(arena,roster,directory)
  }
  const {pair}=await throwdown({kind:'pair',arena:arena.id,member})
  return {choices,arena:arena.id,pair,signedIn:!!member}
}

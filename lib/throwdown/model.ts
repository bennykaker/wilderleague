import type {BallotAction,BallotReply} from '../competition/model'
export type Pick = {role:string;actor:string;image:string;originalActor?:string;originalImage?:string}
export type Lineup = {id:string;picks:Pick[];pitch:string}
export type Entry = Lineup & {name:string;house:boolean}
export type Arena = {id:string;title:string;label:string}
export type Pair = {id:string;entries:[Entry,Entry];exhibition:boolean}
export const reactions = [{emoji:'👏',label:'Applause'},{emoji:'🎯',label:'Spot on'},{emoji:'🤯',label:'Mind blown'}] as const
export type Receipt = {votes:[number,number];reaction:string;counts:Record<string,number>}
export type RecordLine = {wins:number;losses:number}
export type Award = {week:string;title:string;label:string;castId:string}
export type TrophyCast = Lineup & {archived?:boolean;title:string;challengeId:string;createdAt:string;published:boolean}
export type Trophy = {member:{username:string;since:string|null};own:boolean;casts:TrophyCast[];more:boolean;
  entered:string[];record:RecordLine;awards:Award[]}

export function weekOf(now:Date){
  const monday=new Date(now)
  monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7)
  return monday.toISOString().slice(0,10)
}
export type Command =
  | {kind:'ratings'; action:BallotAction}
  | {kind:'list'}
  | {kind:'ready';arena:string}
  | {kind:'seed';arena:Arena;houses:Lineup[]}
  | {kind:'enter';arena:string;owner:string;name:string;cast:Lineup}
  | {kind:'pair';arena:string;member:string}
  | {kind:'vote';id:string;member:string;choice:string}
  | {kind:'react';id:string;member:string;emoji:string}
  | {kind:'record';owner:string;ids:string[]}
export type Reply = BallotReply & {error?:string;status?:number;arenas?:Arena[];ready?:boolean;pair?:Pair|null;receipt?:Receipt;record?:RecordLine;awards?:Award[];entered?:string[]}

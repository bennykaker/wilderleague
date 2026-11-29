import type {Pick as CastPick} from '../throwdown/model'

export type Candidate = {id:string; owner:string; challenge:string; title:string; season:string; name:string; lead:string; role:string}
export type Card = {id:string; name:string; house:boolean; picks:CastPick[]; pitch:string}
export type Match = {title:string; brief:string; cards:[Card,Card]; ticket:string; heard:string[]}
export type MatchPage = {match:Match|null; signedIn:boolean}
export type Rank = {id:string; wins:number; played:number; hear:number}
export type RoomRow = Rank & {title:string; name:string; house:boolean; lead:string; role:string}
export type Room = {best:RoomRow[]; hear:RoomRow[]; house:RoomRow[]}
export type BallotAction =
  | {type:'history'; member:string}
  | {type:'offer'; ids:[string,string]; member:string}
  | {type:'choose'; ids:[string,string]; ticket:string; member:string; cast:string}
  | {type:'hear'; ids:[string,string]; ticket:string; member:string; cast:string; enabled:boolean}
  | {type:'rank'}
export type BallotReply = {seen?:string[]; ticket?:string; heard?:string[]; ranks?:Rank[]; error?:string; status?:number}
export const pairKey=(a:string,b:string)=>[a,b].sort().join('|')

import type {Pick as CastPick} from '../throwdown/model'

export type RatingFormat = 'screen'|'books'
export type Medium = 'show'|'movie'|'book'|'screen'
export type BookOption = {key:string; title:string; author:string}
export type Candidate = {medium:Medium; id:string; owner:string; challenge:string; title:string; season:string; name:string; lead:string; role:string; image:string; originalActor:string; originalImage:string}
export type Card = {id:string; roleCount:number; name:string; house:boolean; picks:CastPick[]; pitch:string}
export type Match = {medium:Medium; titleKey:string; title:string; mode:string; brief:string; cards:[Card,Card]; ticket:string}
export type MatchPage = {books:BookOption[]; match:Match|null; signedIn:boolean}
export type MatchBatch = MatchPage & {upcoming:Match[]}
export const preloadCount=3
export const matchupKey=(match:Match)=>pairKey(match.cards[0].id,match.cards[1].id)
export type Rank = {id:string; wins:number; played:number}
export type RoomRow = Rank & {title:string; name:string; house:boolean; lead:string; role:string; image:string; originalActor:string; originalImage:string}
export type Room = {best:RoomRow[]; house:RoomRow[]}
export type BallotAction =
  | {type:'history'; member:string}
  | {type:'offer'; ids:[string,string]}
  | {type:'choose'; ids:[string,string]; ticket:string; member:string; cast:string}
  | {type:'rank'}
export type BallotReply = {seen?:string[]; ticket?:string; ranks?:Rank[]; error?:string; status?:number}
export const pairKey=(a:string,b:string)=>[a,b].sort().join('|')

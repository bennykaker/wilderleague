export const replacementMargin = 5
export type Direction = -1 | 0 | 1
export type Pick = {id:string; name:string; image:string}
export type Role = {id:string; name:string; choices:Pick[]}
export type Property = {slug:string; title:string; roles:Role[]}
export type Slot = {id:string; name:string; actor:Pick|null; up:number; down:number; mine:Direction; next:Pick|null}
export type Board = {title:string; slug:string; roles:Slot[]; signedIn:boolean}
export type Action =
  | {kind:'vote'; role:string; actor:string; direction:Direction}
  | {kind:'nominate'; role:string; pick:Pick}
export type BoardRequest = {property:Property; member:string; action?:Action}
export type BoardReply = {board:Board; message?:string; status:number}

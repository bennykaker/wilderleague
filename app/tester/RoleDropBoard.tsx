'use client'
import {createContext,useContext,useRef,useState,type ComponentProps,type KeyboardEvent,type ReactNode} from 'react'

type Drag={actorId:string;method:'pointer'|'keyboard'}
type DragControls={
  drag:Drag|null
  hoveredRole:number|null
  highlight:(index:number|null)=>void
  begin:(actorId:string,method:Drag['method'])=>void
  cancel:()=>void
  finish:(index:number|null)=>void
  roleAt:(x:number,y:number)=>number|null
  pickWithKeyboard:(actorId:string,source:HTMLButtonElement)=>void
}
const DragContext=createContext<DragControls|null>(null)

export function useRoleDrag() {
  const controls=useContext(DragContext)
  if (!controls) throw new Error('Casting controls need a role board')
  return controls
}

export function RoleDropBoard({children,onCast}:{children:ReactNode;onCast:(actorId:string,index:number)=>void}) {
  const board=useRef<HTMLDivElement>(null)
  const source=useRef<HTMLButtonElement|null>(null)
  const [drag,setDrag]=useState<Drag|null>(null)
  const [hoveredRole,highlight]=useState<number|null>(null)

  function begin(actorId:string,method:Drag['method']) {
    setDrag({actorId,method})
    highlight(null)
  }
  function cancel() {
    setDrag(null)
    highlight(null)
    source.current=null
  }
  function finish(index:number|null) {
    if (drag && index!==null) onCast(drag.actorId,index)
    cancel()
  }
  function roleAt(x:number,y:number) {
    const card=document.elementFromPoint(x,y)?.closest<HTMLButtonElement>('button[data-role-index]')
    return card && board.current?.contains(card) ? Number(card.dataset.roleIndex) : null
  }
  function roleButtons() {
    return Array.from(board.current?.querySelectorAll<HTMLButtonElement>('button[data-role-index]') ?? [])
  }
  function pickWithKeyboard(actorId:string,button:HTMLButtonElement) {
    const cards=roleButtons()
    const target=cards.find(card=>card.getAttribute('aria-pressed')==='true') ?? cards[0]
    if (!target) return
    source.current=button
    begin(actorId,'keyboard')
    highlight(Number(target.dataset.roleIndex))
    target.focus()
  }
  function onKeyDown(event:KeyboardEvent<HTMLDivElement>) {
    if (drag?.method!=='keyboard') return
    if (event.key==='Escape') {
      event.preventDefault()
      source.current?.focus()
      cancel()
      return
    }
    const cards=roleButtons(),index=cards.indexOf(event.target as HTMLButtonElement)
    if (index<0) return
    if (['ArrowUp','ArrowLeft','ArrowRight','ArrowDown'].includes(event.key)) {
      event.preventDefault()
      const step=event.key==='ArrowUp'||event.key==='ArrowLeft' ? -1 : 1
      cards[Math.max(0,Math.min(cards.length-1,index+step))].focus()
    } else if (event.key==='Enter'||event.key===' ') {
      event.preventDefault()
      if (!event.repeat) finish(Number(cards[index].dataset.roleIndex))
    }
  }
  return <DragContext.Provider value={{drag,hoveredRole,highlight,begin,cancel,finish,roleAt,pickWithKeyboard}}>
    <div ref={board} className="casting" onKeyDown={onKeyDown}
      onBlur={event=>{
        if (drag?.method==='keyboard' && !(event.relatedTarget instanceof Element && board.current?.contains(event.relatedTarget) && event.relatedTarget.closest('button[data-role-index]'))) cancel()
      }}>{children}</div>
  </DragContext.Provider>
}

type RoleCardProps=ComponentProps<'button'>&{
  index:number
  clearPick?:{label:string;onClear:()=>void}
}

export function CastingRoleCard({index,clearPick,className,children,...props}:RoleCardProps) {
  const {drag,hoveredRole,highlight}=useRoleDrag()
  const roleButton=useRef<HTMLButtonElement>(null)
  return <div className={'casting-role-card'+(clearPick?' has-pick':'')}>
    <button {...props} ref={roleButton} type="button" data-role-index={index}
      className={[className,drag?'drop-ready':'',hoveredRole===index?'drop-over':''].join(' ')}
      onFocus={()=>{if (drag?.method==='keyboard') highlight(index)}}>
      {children}
    </button>
    {clearPick&&<button type="button" className="clear-role-pick" aria-label={clearPick.label} title={clearPick.label}
      onClick={()=>{
        roleButton.current?.focus({preventScroll:true})
        clearPick.onClear()
      }}><span aria-hidden="true">×</span></button>}
  </div>
}

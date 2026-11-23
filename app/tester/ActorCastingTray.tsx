'use client'
import {Fragment,useRef,useState,type PointerEvent} from 'react'
import type {TesterActor} from '../../lib/tester/model'
import {CastingTip} from './CastingTips'
import ActorPortrait from './ActorPortrait'
import {useRoleDrag} from './RoleDropBoard'

type Point = {x:number; y:number}
type Props = {
  guideStep:'role'|'actor'|'review'|null
  hasPicks:boolean
  suggestedCount:number
  candidates:TesterActor[]
  roleName:string
  pickedActor?:TesterActor
  picks:string[]
  detailFor:(actor:TesterActor)=>string|undefined
  onInspect:(actor:TesterActor)=>void
}

export default function ActorCastingTray({guideStep,hasPicks,candidates,suggestedCount,roleName,pickedActor,picks,detailFor,onInspect}:Props) {
  const {drag,begin,cancel,finish,highlight,roleAt,pickWithKeyboard}=useRoleDrag()
  const pointer=useRef<{id:number; start:Point; lifted:boolean}|null>(null)
  const [point,setPoint]=useState<Point|null>(null)

  function endDrag() {
    pointer.current=null
    setPoint(null)
    cancel()
  }
  function moveCard(event:PointerEvent,actor:TesterActor) {
    const held=pointer.current
    if (!held || held.id!==event.pointerId) return
    const x=event.clientX,y=event.clientY
    if (!held.lifted) {
      if (Math.hypot(x-held.start.x,y-held.start.y)<8) return
      held.lifted=true
      begin(actor.id,'pointer')
    }
    setPoint({x,y})
    highlight(roleAt(x,y))
  }
  function dropCard(event:PointerEvent) {
    const held=pointer.current
    if (!held || held.id!==event.pointerId) return
    if (held.lifted) finish(roleAt(event.clientX,event.clientY))
    pointer.current=null
    setPoint(null)
  }

  const movingActor=drag?.method==='pointer' ? candidates.find(actor=>actor.id===drag.actorId) : undefined
  const firstAvailable=candidates.find(actor=>!picks.includes(actor.id))
  return <div className="cast-tray">
    {drag ? null :
     guideStep==='review' ? <CastingTip target="review" heading="Your cast is ready." message="Review your lineup and add a pitch for your choices."/> :
     guideStep==='actor' && firstAvailable ? <CastingTip key={firstAvailable.id} target="actor" heading={'Who plays '+roleName+'?'}
       message="Drag the actor’s card onto the character you want to cast." prefer="below"/> :
     guideStep==='role' ? <CastingTip target="role" heading={hasPicks?'Choose your next role.':'Choose a role.'}
       message={hasPicks?'Select another character to keep casting.':roleName+' is selected. You can start here or pick another character.'}/> : null}
    <p className="cast-instructions">
      Drag <span className="mouse-instruction">an actor card</span><span className="touch-instruction">an actor’s photo or Drag handle</span> onto the role you want to cast.
    </p>
    <span className="casting-sr-only" id="actor-key-help">Press Space or Enter to pick up this actor. Use the arrow keys to choose a role, then Space or Enter to cast. Escape cancels.</span>
    <div className="actors">{candidates.map((actor,index)=>{
      const chosen=pickedActor?.id===actor.id
      const used=picks.includes(actor.id)
      return <Fragment key={actor.id}>
        {suggestedCount>0 && index===0 && <h3 className="pool-group-heading">Suggested for {roleName}</h3>}
        {suggestedCount>0 && index===suggestedCount && <h3 className="pool-group-heading">More actors</h3>}
        <div className="candidate-card"><button data-casting-tip={actor.id===firstAvailable?.id?'actor':undefined} type="button" disabled={used} draggable={false}
        className={'actor-drag'+(chosen?' chosen':'')} aria-label={'Drag '+actor.name+' onto a role'} aria-describedby="actor-key-help"
        onKeyDown={event=>{
          if (event.key!==' ' && event.key!=='Enter') return
          event.preventDefault()
          if (event.repeat || used) return
          pickWithKeyboard(actor.id,event.currentTarget)
        }}
        onPointerDown={event=>{
          if (used || !event.isPrimary || event.button!==0 || pointer.current) return
          if (event.pointerType==='touch' && !(event.target instanceof Element && event.target.closest('.candidate-photo, .actor-grip'))) return
          event.preventDefault()
          event.currentTarget.setPointerCapture(event.pointerId)
          pointer.current={id:event.pointerId,start:{x:event.clientX,y:event.clientY},lifted:false}
        }}
        onPointerMove={event=>moveCard(event,actor)}
        onPointerUp={dropCard}
        onPointerCancel={endDrag} onLostPointerCapture={()=>{if (pointer.current) endDrag()}}>
        <ActorPortrait name={actor.name} src={actor.image} className="candidate-photo" draggable={false} eager={index<6}/>
        {!used && <span className="actor-grip" aria-hidden="true">
          <i/>Drag
        </span>}
        <span className="actor-card-copy">
          <strong>{actor.name}</strong>
          {actor.birthYear&&<span className="actor-birth">Born {actor.birthYear}</span>}
          <small>{used?'Already cast':detailFor(actor)}</small>
        </span>
      </button>
      <button type="button" className="analysis-trigger" aria-haspopup="dialog" aria-label={'Actor analysis for '+actor.name}
        onClick={()=>onInspect(actor)}>Actor analysis</button>
      </div>
      </Fragment>
    })}</div>
    {point && movingActor && <span className="moving-actor-card" aria-hidden="true" style={{left:point.x,top:point.y}}>
      <ActorPortrait name={movingActor.name} src={movingActor.image} className="moving-actor-photo" compact draggable={false}/>
      <strong>{movingActor.name}</strong>
    </span>}
  </div>
}

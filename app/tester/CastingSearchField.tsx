import type {ComponentProps,ReactNode} from 'react'

export type SearchTarget = 'actor-search' | 'character-search'

type Props = Pick<ComponentProps<'input'>, 'type' | 'value' | 'maxLength' | 'placeholder'> & {
  children?:ReactNode
  helpContent?:ReactNode
  target:SearchTarget
  label:string
  helpOpen:boolean
  showHelp:(explicit:boolean)=>void
  closeHelp:()=>void
  onChange:(query:string)=>void
}

export default function CastingSearchField({target,label,helpOpen,showHelp,closeHelp,onChange,children,helpContent,...input}:Props) {
  const guideId=target+'-guide'
  return <div className="casting-search-field" data-search-controls={target}>
    <div className="search-label-row">
      <label htmlFor={target}>{label}</label>
      {helpContent ? <>
        <button type="button" className="search-help-button type-help-trigger" aria-label="Actor Type help"
          aria-haspopup="dialog" popoverTarget={guideId}>?</button>
        <div popover="auto" id={guideId} role="dialog" aria-label="Actor Type help" className="actor-type-help">
          <strong>Actor Type</strong>
          {helpContent}
          <button type="button" className="tip-close" aria-label="Close Actor Type help"
            popoverTarget={guideId} popoverTargetAction="hide">×</button>
        </div>
      </> : <button type="button" className="search-help-button" aria-label={label+' help'} aria-expanded={helpOpen}
        aria-controls={helpOpen?target+'-instructions':undefined} aria-describedby={helpOpen?target+'-instructions':undefined}
        onClick={()=>helpOpen?closeHelp():showHelp(true)}>?</button>}
    </div>
    {children}
    <input {...input} id={target} data-casting-tip={target}
      onFocus={()=>{if (!helpContent && !input.value) showHelp(false)}}
      onPointerEnter={event=>{if (!helpContent && event.pointerType==='mouse' && !input.value) showHelp(false)}}
      onChange={event=>{closeHelp();onChange(event.target.value)}}/>
  </div>
}

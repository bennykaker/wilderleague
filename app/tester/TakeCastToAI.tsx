'use client'
import {useEffect,useId,useRef,useState} from 'react'
import {analysisPack} from '../../lib/tester/analysis-pack'
import type {CastSnapshot} from '../../lib/tester/model'
import './cast-to-ai.css'

export default function TakeCastToAI({snapshot,disabled=false}:{snapshot:CastSnapshot|null;disabled?:boolean}) {
  const [status,setStatus]=useState<'ready'|'copying'|'copied'|'manual'>('ready')
  const text=snapshot?analysisPack(snapshot):''
  const descriptionId=useId()
  const manualText=useRef<HTMLTextAreaElement>(null)

  useEffect(()=>{
    if(status==='manual') {manualText.current?.focus();manualText.current?.select()}
  },[status])

  async function copyCast() {
    if(!text||disabled||status==='copying')return
    setStatus('copying')
    try {
      if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable')
      // The complete text is ready before the click, keeping user activation
      // intact for Safari and Firefox as well as Chromium.
      await navigator.clipboard.writeText(text)
      setStatus('copied')
    } catch {setStatus('manual')}
  }

  function downloadText() {
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
    const link=document.createElement('a')
    link.href=url
    link.download=(snapshot?.challenge.title||'wilderleague').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')+'-cast-and-instructions.txt'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }

  return <div className="cast-to-ai">
    <div className="welcome-balloon cast-ai-bubble" id={descriptionId}>
      <p>This is fun. Hit this button to copy this to your clipboard and paste it into your favourite AI. It will give you an analysis from the point of view of a producer, a director, a casting director, and a studio head. We were going to have it run natively on our website, but AI costs are really high, so this is our workaround. But seriously, do this. It’s more fun than it should be.</p>
    </div>
    <div className="actions">
      <button type="button" disabled={!text||disabled||status==='copying'} aria-describedby={descriptionId} onClick={copyCast}>
        {status==='copied'?'Copied!':status==='copying'?'Copying…':'Take this cast to your AI'}
      </button>
      {text&&<button type="button" className="plain" disabled={disabled} onClick={downloadText}>Download as a text file</button>}
    </div>
    <p className="cast-ai-status" role="status">{status==='copied'?'Cast and instructions copied. Paste them into your favourite AI.':status==='manual'?'Your browser couldn’t copy automatically. Copy the selected text below, or download the text file.':''}</p>
    {status==='manual'&&<label>Cast and AI instructions<textarea ref={manualText} readOnly value={text} rows={8} onFocus={event=>event.currentTarget.select()}/></label>}
  </div>
}

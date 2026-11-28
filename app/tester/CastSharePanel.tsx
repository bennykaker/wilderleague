'use client'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import './cast-share.css'

export const voteInvitation="Do you want the public to vote on your cast? Possibly join the leaderboard? Or keep it private in your own trophy room"
type Props={title:string;enabled:boolean;publicUrl?:string;children?:ReactNode}&({payload:Record<string,unknown>;imageUrl?:never}|{imageUrl:string;payload?:never})
export default function CastSharePanel({title,payload,imageUrl,enabled,publicUrl,children}:Props){
  const [status,setStatus]=useState(''),[busy,setBusy]=useState(false)
  const [native,setNative]=useState(false),[copyable,setCopyable]=useState(false)
  const [showSocial,setShowSocial]=useState(false)
  const key=imageUrl??JSON.stringify(payload)
  const image=useRef<{key:string;file:Promise<File>}|null>(null)
  useEffect(()=>{
    setNative(typeof navigator.canShare==='function'&&navigator.canShare({files:[new File([''],'cast.png',{type:'image/png'})]}))
    setCopyable(typeof ClipboardItem!=='undefined'&&!!navigator.clipboard?.write)
  },[])
  useEffect(()=>{setStatus('')},[key])
  function file(){
    if(image.current?.key===key)return image.current.file
    const pending=fetch(imageUrl??'/api/preview/export-image',imageUrl?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:key}).then(async response=>{
      if(!response.ok)throw Error((await response.json()).error||'Could not make the cast image.')
      return new File([await response.blob()],(title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'wilder-league')+'-cast.png',{type:'image/png'})
    })
    image.current={key,file:pending}
    void pending.catch(()=>{if(image.current?.file===pending)image.current=null})
    return pending
  }
  async function useImage(action:'share'|'copy'|'download'){
    if(!enabled||busy)return
    setBusy(true);setStatus('')
    try{
      if(action==='copy'){
        await navigator.clipboard.write([new ClipboardItem({'image/png':file()})])
        setStatus('Image copied. Paste it into your post.')
      }else{
        const png=await file()
        if(action==='share'){
          if(navigator.userActivation&&!navigator.userActivation.isActive){setStatus('Your image is ready. Tap Share image again to choose an app.');return}
          await navigator.share({files:[png],title:title+' · Wilder League'})
        }else{
          const href=URL.createObjectURL(png),a=document.createElement('a')
          a.href=href;a.download=png.name;a.click();setTimeout(()=>URL.revokeObjectURL(href),60000)
          setStatus('PNG downloaded.')
        }
      }
    }catch(err){if((err as Error).name!=='AbortError')setStatus((err as Error).name==='NotAllowedError'?'Your browser blocked this action. Use Download PNG to save the image.':(err as Error).message||'Try downloading the PNG again.')}
    finally{setBusy(false)}
  }
  const text='My cast for '+title
  return <aside className="cast-share-panel" aria-label="Share your cast">
    <h2>Share your cast</h2>
    <div className="cast-share-buttons">
      <button type="button" className="primary" disabled={!enabled||busy} aria-expanded={native?undefined:showSocial} onClick={()=>native?void useImage('share'):setShowSocial(v=>!v)}>{native?'Share image':'Post to socials'}</button>
      <button type="button" disabled={!enabled||busy} onClick={()=>void useImage('download')}>Download PNG</button>
      {copyable&&<button type="button" disabled={!enabled||busy} onClick={()=>void useImage('copy')}>Copy image</button>}
    </div>
    {(showSocial||publicUrl)&&<div className="cast-social-links">
      <p>{publicUrl?'Share your public voting link.':'Download or copy the image, then attach it to your post.'}</p>
      <a target="_blank" rel="noopener noreferrer" href={publicUrl?'https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(publicUrl):'https://www.facebook.com/'}>Facebook ↗</a>
      <a target="_blank" rel="noopener noreferrer" href={'https://bsky.app/intent/compose?text='+encodeURIComponent([text,publicUrl].filter(Boolean).join(' '))}>Bluesky ↗</a>
      <a target="_blank" rel="noopener noreferrer" href={'https://twitter.com/intent/tweet?'+new URLSearchParams({text,...(publicUrl?{url:publicUrl}:{})})}>X ↗</a>
    </div>}
    <div role="status">{busy?'Preparing image…':status}</div>
    {children}
  </aside>
}

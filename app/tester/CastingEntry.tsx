'use client'
import {useEffect, useMemo, useRef, useState} from 'react'
import type {Catalogue,LibraryTitle} from '../../lib/tester/model'
import CastingLibrary, {initialPicker} from './CastingLibrary'
import TesterApp from './TesterApp'
import CastingTutorial from './CastingTutorial'
import ExampleCasts, {BookExampleCast} from './ExampleCasts'
import {CastingTipsProvider} from './CastingTips'
import {literaryTitles} from '../../lib/tester/books'
import {starterCatalogue} from '../../lib/tester/starter-catalogue'
import {useCastingResource} from './useCastingResource'

type Screen = 'starting'|'welcome'|'picker'|'tutorial'|'room'
const hideSplashKey = 'wilderleague:hide-splash'

function readDirectory(body:unknown) {
  const directory=body as Catalogue
  if (!directory?.actors?.length || !directory.challenges?.length || !directory.pools) throw new Error()
  return directory
}
function readTitles(body:unknown):LibraryTitle[] {
  const data=body as {titles:LibraryTitle[]}
  if (!Array.isArray(data?.titles)) throw new Error()
  return data.titles
}
type EntryProps = {publicMode:boolean; titlePicker?:boolean; embeddedCatalogue?:Catalogue}
export default function CastingEntry(props:EntryProps) {
  return <CastingTipsProvider><CastingExperience {...props}/></CastingTipsProvider>
}

function CastingExperience({publicMode,titlePicker=false,embeddedCatalogue}:EntryProps) {
  const [screen,setScreen] = useState<Screen>(titlePicker?'picker':'starting')
  const [hideSplash,setHideSplash] = useState(false)
  const [roomTutorial,setRoomTutorial] = useState(false)
  const returnScroll=useRef(0)
  const [selection,setSelection] = useState(initialPicker)
  const [initialTitle,setInitialTitle] = useState('')
  const titleIndex=useCastingResource('/api/preview/titles',!embeddedCatalogue && (screen==='picker'||screen==='room'),readTitles)
  const directory=useCastingResource('/api/preview/actor-directory',!embeddedCatalogue && screen==='room',readDirectory,90000)
  const partial=!embeddedCatalogue && !directory.value
  const data=useMemo(()=>embeddedCatalogue || {...(directory.value||starterCatalogue),titles:titleIndex.value||literaryTitles},[embeddedCatalogue,directory.value,titleIndex.value])
  const localShelf=selection.format==='book'
  const waitingForTitles=!embeddedCatalogue && !titleIndex.value && !localShelf
  const picker={selection,onChange:setSelection,loading:waitingForTitles && !titleIndex.failed,
    error:waitingForTitles && titleIndex.failed?'The screen titles could not load. You can still cast a book.':'',retry:titleIndex.retry}

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if(params.get('format')==='book')setSelection({...initialPicker,format:'book'})
    let skip = false
    try {
      skip = localStorage.getItem(hideSplashKey)==='yes'
    } catch {}
    setHideSplash(skip)
    if (params.has('custom') || params.get('cast') || params.get('title') || params.get('board')) {
      setScreen('room')
    } else if (params.get('tutorial')==='1') {
      setScreen('tutorial')
    } else if (titlePicker) {
      setScreen('picker')
    } else if (location.hash==='#library-heading') {
      location.replace('/casting')
    } else if (skip && params.get('landing')!=='1') {
      setScreen('room')
    } else {
      setScreen('welcome')
    }
  },[titlePicker])

  function enter(slug='') {
    if (new URLSearchParams(location.search).get('tutorial')==='1') history.replaceState(null,'',location.pathname)
    setInitialTitle(slug)
    setScreen('room')
    window.scrollTo(0,0)
  }

  function howTo() {
    setInitialTitle('')
    if (location.search) history.replaceState(null,'',location.pathname)
    setScreen('tutorial')
    window.scrollTo(0,0)
  }

  function rememberPreference(skip:boolean) {
    setHideSplash(skip)
    try {
      if (skip) localStorage.setItem(hideSplashKey,'yes')
      else localStorage.removeItem(hideSplashKey)
    } catch {}
  }

  if (screen==='starting') return <div className="splash-boot" aria-label="Opening WilderLeague" aria-busy="true"/>
  if (screen==='welcome') return <div className="tester wl-splash">
    <main className="splash-layout welcome-layout">
      <nav className="welcome-account" aria-label="Member navigation"><a href="/account">Account</a></nav>
      <section className="welcome-feature" aria-labelledby="welcome-title">
        <div className="welcome-story welcome-balloon">
          <h1 id="welcome-title"><span>Welcome to </span>Wilder League.</h1>
          <p className="welcome-lede">Hello, fellow film and book people. I made a game for us.</p>
          <div className="welcome-copy">
            <p>The idea is that you pick an old movie and recast it with actors you think could do a better job.</p>
            <p>For the book nerds, you can cast that novel with actors. Ryan Gosling as Sam Vimes from <em>Guards! Guards!</em>? Is Theo James as Rhysand just too obvious?</p>
            <p>So. You pick your cast. And post it to your favourite feed.</p>
          </div>
        </div>
        <section className="splash-paths" aria-labelledby="welcome-paths-title">
          <h2 id="welcome-paths-title">Ready to cast?</h2>
          <div className="splash-choices">
            <button type="button" className="welcome-action" onClick={howTo}>
              <span><strong>New here</strong><small>Take the quick tutorial</small></span><span aria-hidden="true">→</span>
            </button>
            <a href="/casting" className="welcome-action">
              <span><strong>Reboots</strong><small>Recast a movie or TV show.</small></span><span aria-hidden="true">→</span>
            </a>
            <a href="/casting?format=book" className="welcome-action">
              <span><strong>Book Casting</strong><small>Choose actors for the characters in a book.</small></span><span aria-hidden="true">→</span>
            </a>
            <a href="/rate-casts" className="welcome-action">
              <span><strong>Rate Other Casts</strong><small>Two casts. Which one would you watch?</small></span><span aria-hidden="true">→</span>
            </a>
          </div>
          <label className="splash-preference"><input type="checkbox" checked={hideSplash} onChange={e=>rememberPreference(e.target.checked)}/>Don’t show this to me again</label>
        </section>
        <BookExampleCast/>
        <ExampleCasts openTitle={enter}/>
      </section>
    </main>
  </div>

  if (screen==='picker') return <div className="tester wl-splash">
    <main className="splash-layout">
      <nav className="cast-discovery" aria-label="Casting pages"><a className="entry-back" href="/?landing=1">Back to welcome</a><a className="entry-back" href="/rate-casts">Rate Other Casts</a><a className="entry-back" href="/account">Account</a></nav>
      <CastingLibrary {...picker} titles={data.titles||[]} busy={false}
        open={slug=>location.assign('/?title='+encodeURIComponent(slug))}/>
      <a className="entry-back" href="/?custom=1">Add your own title</a>
    </main>
  </div>

  if (screen==='tutorial') return <CastingTutorial exitText="Start casting" onExit={()=>enter()}
    onWelcome={()=>setScreen('welcome')}/>
  return <>
    <div hidden={roomTutorial}><TesterApp data={data} publicMode={publicMode}
      initialTitle={initialTitle} preferBundledPhotos={!!embeddedCatalogue} partialCatalogue={partial}
      directoryFailed={directory.failed} retryDirectory={directory.retry} picker={picker}
      onTutorial={()=>{returnScroll.current=window.scrollY;setRoomTutorial(true);window.scrollTo(0,0)}}
      /></div>
    {roomTutorial&&<CastingTutorial exitText="Return to casting" onExit={()=>{
      setRoomTutorial(false)
      requestAnimationFrame(()=>{
        document.getElementById('open-casting-tutorial')?.focus({preventScroll:true})
        window.scrollTo(0,returnScroll.current)
      })
    }}/>}
  </>
}

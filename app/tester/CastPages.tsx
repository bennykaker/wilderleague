import './tester.css'
import './splash.css'
import './cast-pages.css'

export default function CastPages({current,children}:{current:string;children:React.ReactNode}){
  return <div className="tester wl-splash cast-pages"><main className="splash-layout">
    <nav aria-label="Wilder League"><a className="cast-home" href="/?landing=1">Wilder League</a>
      {current!=='Top Cast'&&<a href="/top-cast">Top Cast</a>}
      {current!=='Hear Me Out'&&<a href="/hear-me-out">Hear Me Out</a>}
      {current!=='The Throwdown'&&<a href="/throwdown">The Throwdown</a>}
      {current!=='Trophy Room'&&<a href="/trophy-room">Trophy Room</a>}
      <a href="/casting">Pick a title</a>
    </nav>{children}
  </main></div>
}

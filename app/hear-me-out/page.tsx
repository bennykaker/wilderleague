import CastPages from '../tester/CastPages'
import ActorPortrait from '../tester/ActorPortrait'
import {hearMeOut} from '../../lib/top-cast/hear-me-out'

export const metadata={title:'Hear Me Out · Wilder League'}
export default function Page(){
  return <CastPages current="Hear Me Out">
    <header className="cast-hero"><div><h1>Hear Me Out</h1><p>Four casts that sound ridiculous. Give them a minute.</p></div></header>
    <div className="hear-grid">{hearMeOut.map(cast=><article key={cast.category}>
      <p className="cast-category">{cast.category}</p><h2>{cast.title}</h2>
      <ul>{cast.picks.map(p=><li key={p.role}><ActorPortrait name={p.name} src={'/actor-portraits/'+p.photo+'.webp'} className="hear-photo"/>
        <strong>{p.name}</strong><span>as {p.role}</span></li>)}</ul>
      <p className="hear-pitch">{cast.pitch}</p>
      <a href={'/top-cast?title='+cast.slug}>See Top Cast for {cast.title}</a>
    </article>)}</div>
  </CastPages>
}

import CastPages from '../tester/CastPages'
import RateCasts from './RateCasts'
import '../throwdown/throwdown.css'
import './ratings.css'

export const metadata={title:'Rate Other Casts | Wilder League'}
export default function Page(){
  return <CastPages current="Rate Other Casts"><header className="cast-hero">
    <div><h1>Rate Other Casts</h1><p>Two casts for the same title. Which one would you watch?</p></div>
    <a className="ratings-link" href="/best-cast-room">Best Cast Room →</a>
  </header><RateCasts/></CastPages>
}

import CastPages from '../tester/CastPages'
import Rankings from './Rankings'
import '../rate-casts/ratings.css'
export const metadata={title:'Best Cast Room | Wilder League'}
export default function Page(){
  return <CastPages current="Best Cast Room"><header className="cast-hero"><div><h1>Best Cast Room</h1>
    <p>Your head-to-head picks put casts on the board.</p></div>
    <a className="ratings-link" href="/rate-casts">Rate Other Casts →</a></header><Rankings/></CastPages>
}

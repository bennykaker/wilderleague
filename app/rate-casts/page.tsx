import Link from 'next/link'
import CastPages from '../tester/CastPages'
import RateCasts from './RateCasts'
import '../throwdown/throwdown.css'
import './ratings.css'

export const metadata={title:'Rate Other Casts | Wilder League'}
export default async function Page({searchParams}:{searchParams:Promise<{format?:string|string[]}>}){
  const format=(await searchParams).format==='books'?'books':'screen'
  return <CastPages current="Rate Other Casts"><header className="cast-hero">
    <div><h1>Rate Other Casts</h1><p>Two casts for the same title. Which one would you watch?</p></div>
    <Link className="ratings-link" href="/best-cast-room">Best Cast Room →</Link>
  </header>
    <nav className="rating-formats" aria-label="Cast format">
      <Link href="/rate-casts" aria-current={format==='screen'?'page':undefined}>TV &amp; Movies</Link>
      <Link href="/rate-casts?format=books" aria-current={format==='books'?'page':undefined}>Books</Link>
    </nav>
    <RateCasts key={format} format={format}/>
  </CastPages>
}

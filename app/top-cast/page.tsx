import CastPages from '../tester/CastPages'
import TopCastPage from './TopCastPage'

export const dynamic='force-dynamic'
export const metadata={title:'Top Cast · Wilder League'}
export default async function Page({searchParams}:{searchParams:Promise<{title?:string}>}){
  const {title}=await searchParams
  const slug=typeof title==='string'&&/^[a-z0-9-]{1,150}$/.test(title)?title:'the-matrix'
  return <CastPages current="Top Cast"><TopCastPage key={slug} slug={slug}/></CastPages>
}

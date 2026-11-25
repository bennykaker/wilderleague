import CastPages from '../tester/CastPages'
import Throwdown from './Throwdown'
import './throwdown.css'

export const dynamic='force-dynamic'
export const metadata={title:'The Throwdown · Wilder League'}
export default async function Page({searchParams}:{searchParams:Promise<{challenge?:string}>}){
  const {challenge}=await searchParams
  return <CastPages current="The Throwdown"><Throwdown initial={typeof challenge==='string'?challenge:''}/></CastPages>
}

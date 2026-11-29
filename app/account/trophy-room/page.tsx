import CastPages from '../../tester/CastPages'
import LegacyRoom from '../../trophy-room/LegacyRoom'
import TrophyRoom from '../../trophy-room/TrophyRoom'
import '../../throwdown/throwdown.css'
export const metadata={title:'Trophy Room · Wilder League'}
export default async function Page({searchParams}:{searchParams:Promise<{archive?:string}>}){
  if((await searchParams).archive==='1')return <LegacyRoom/>
  return <CastPages current="Trophy Room"><TrophyRoom/></CastPages>
}

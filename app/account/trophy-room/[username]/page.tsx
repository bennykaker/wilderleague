import CastPages from '../../../tester/CastPages'
import TrophyRoom from '../../../trophy-room/TrophyRoom'
import '../../../throwdown/throwdown.css'
export const metadata={title:'Member Trophy Room · Wilder League'}
export default async function Page({params}:{params:Promise<{username:string}>}){
  const {username}=await params
  return <CastPages current="Trophy Room"><TrophyRoom key={username} username={username}/></CastPages>
}

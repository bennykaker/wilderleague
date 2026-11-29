import CastPages from '../tester/CastPages'
import MemberAccount from './MemberAccount'

export const metadata={title:'Account · Wilder League',robots:{index:false}}

export default function AccountPage(){
  return <CastPages current="Account"><header className="cast-hero"><h1>Account</h1></header><MemberAccount/></CastPages>
}

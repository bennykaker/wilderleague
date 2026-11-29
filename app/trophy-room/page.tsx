import {redirect} from 'next/navigation'

export default async function FormerRoom({searchParams}:{searchParams:Promise<{archive?:string}>}){
  redirect((await searchParams).archive==='1'?'/account/trophy-room?archive=1':'/account/trophy-room')
}

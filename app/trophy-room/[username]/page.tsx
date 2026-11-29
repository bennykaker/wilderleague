import {redirect} from 'next/navigation'

export default async function FormerProfile({params}:{params:Promise<{username:string}>}){
  const {username}=await params
  redirect('/account/trophy-room/'+encodeURIComponent(username))
}

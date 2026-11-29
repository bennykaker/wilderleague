import {redirect} from 'next/navigation'

export default async function FormerTopCast({searchParams}:{searchParams:Promise<{title?:string}>}){
  const {title}=await searchParams
  redirect(typeof title==='string'&&/^[a-z0-9-]{1,150}$/.test(title)?'/?title='+encodeURIComponent(title):'/casting')
}

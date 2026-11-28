import {castImage} from '../../../../../../lib/tester/exports'
import {publicCast} from '../../../../../../lib/tester/public-cast'
export const dynamic='force-dynamic'
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
  const cast=await publicCast((await params).id)
  if(!cast)return new Response(null,{status:404,headers:{'Cache-Control':'no-store'}})
  return new Response(new Uint8Array(await castImage(cast.snapshot)),{headers:{
    'Content-Type':'image/png','Cache-Control':'public, max-age=3600, s-maxage=86400',
  }})
}

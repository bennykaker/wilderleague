import CastCredit from '../../tester/CastCredit'
import {castCredits} from '../../../lib/tester/cast-credits'
import {isLaunchRoster,castingRule} from '../../../lib/tester/launch-casting'
import {notFound} from 'next/navigation'
import {publicCast} from '../../../lib/tester/public-cast'
import type {Metadata} from 'next'
import CastPages from '../../tester/CastPages'
import CastSharePanel from '../../tester/CastSharePanel'
import PublicBallot from './PublicBallot'
export const dynamic='force-dynamic'
type Context={params:Promise<{id:string}>}
export async function generateMetadata({params}:Context):Promise<Metadata>{
 const {id}=await params,cast=await publicCast(id)
 if(!cast)return {title:'Cast unavailable',robots:{index:false}}
 const title=cast.snapshot.challenge.title+' · '+cast.username+'’s cast'
 const image='https://www.wilderleague.com/api/preview/public-cast/'+id+'/image?v=2'
 return {title,openGraph:{title,url:'https://www.wilderleague.com/cast/'+id,images:[{url:image,alt:title}]},twitter:{card:'summary_large_image',title,images:[image]}}
}
export default async function Page({params}:Context){
 const {id}=await params,cast=await publicCast(id)
 if(!cast)notFound()
 return <CastPages current="Public cast"><header className="cast-hero"><div><h1>{cast.snapshot.challenge.title}</h1><p>Cast by {cast.username}</p><p>{isLaunchRoster(cast.snapshot.challenge)?castingRule:cast.snapshot.challenge.rule}</p>{isLaunchRoster(cast.snapshot.challenge)&&<PublicBallot id={id} title={cast.snapshot.challenge.title}/>}</div>
   <CastSharePanel enabled title={cast.snapshot.challenge.title} imageUrl={'/api/preview/public-cast/'+id+'/image?v=2'} publicUrl={'https://www.wilderleague.com/cast/'+id}/>
   </header>
   <div className="shared-lineup">{castCredits(cast.snapshot).map(pick=><CastCredit key={pick.role} pick={pick}/>)}</div>
   {cast.snapshot.pitch&&<blockquote>{cast.snapshot.pitch}</blockquote>}

 </CastPages>
}

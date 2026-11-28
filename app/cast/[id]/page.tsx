import {notFound} from 'next/navigation'
import {publicCast} from '../../../lib/tester/public-cast'
import type {Metadata} from 'next'
import CastPages from '../../tester/CastPages'
import PublicBallot from './PublicBallot'
export const dynamic='force-dynamic'
type Context={params:Promise<{id:string}>}
export async function generateMetadata({params}:Context):Promise<Metadata>{
 const {id}=await params,cast=await publicCast(id)
 if(!cast)return {title:'Cast unavailable',robots:{index:false}}
 const title=cast.snapshot.challenge.title+' · '+cast.username+'’s cast'
 const image='https://www.wilderleague.com/api/preview/public-cast/'+id+'/image'
 return {title,openGraph:{title,url:'https://www.wilderleague.com/cast/'+id,images:[{url:image,alt:title}]},twitter:{card:'summary_large_image',title,images:[image]}}
}
export default async function Page({params}:Context){
 const {id}=await params,cast=await publicCast(id)
 if(!cast)notFound()
 return <CastPages current="Public cast"><header className="cast-hero"><div><h1>{cast.snapshot.challenge.title}</h1><p>Cast by {cast.username}</p></div></header>
   <PublicBallot id={id} title={cast.snapshot.challenge.title}/>
   <div className="shared-lineup">{cast.snapshot.challenge.roles.map((role,i)=><p key={role.id}><strong>{role.name}</strong><span>{role.originalActor&&<>{role.originalActor} → </>}{cast.snapshot.actors[i]?.name}</span></p>)}</div>
   {cast.snapshot.pitch&&<blockquote>{cast.snapshot.pitch}</blockquote>}
   <a href={'/api/preview/public-cast/'+id+'/image'} download={cast.snapshot.challenge.title+'-cast.png'}>Download cast PNG</a>
 </CastPages>
}

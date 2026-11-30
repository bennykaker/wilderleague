import CastCredit from './CastCredit'
import ActorPortrait from './ActorPortrait'

type Props = {actor:string; role:string; image:string; credit?:string;originalActor?:string;originalImage?:string}

export default function ExampleCastMember({actor,role,image,credit,originalActor,originalImage}:Props) {
  if(originalActor)return <li><CastCredit pick={{role,actor,image,originalActor,originalImage}}/>{credit&&<small>{credit}</small>}</li>
  return <li>
    <ActorPortrait name={actor} src={image} className="example-photo"/>
    <div><strong>{actor}</strong><span>as {role}</span>{credit && <small>{credit}</small>}</div>
  </li>
}

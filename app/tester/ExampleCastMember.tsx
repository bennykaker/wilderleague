import ActorPortrait from './ActorPortrait'

type Props = {actor:string; role:string; image:string; credit?:string}

export default function ExampleCastMember({actor,role,image,credit}:Props) {
  return <li>
    <ActorPortrait name={actor} src={image} className="example-photo"/>
    <div><strong>{actor}</strong><span>as {role}</span>{credit && <small>{credit}</small>}</div>
  </li>
}

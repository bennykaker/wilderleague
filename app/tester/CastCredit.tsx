import ActorPortrait from './ActorPortrait'
import type {Pick as CastPick} from '../../lib/throwdown/model'
import './cast-credits.css'

export function Performer({name,image,label}:{name:string;image?:string;label?:string}){
  return <span className="cast-performer">
    <ActorPortrait compact name={name} src={image} className="performer-photo"/>
    <span className="performer-name">{label&&<small>{label}</small>}<strong>{name}</strong></span>
  </span>
}

export default function CastCredit({pick}:{pick:CastPick}){
  return <div className="cast-credit-row">
    <strong className="credit-role">{pick.role}</strong><div className="credit-performers">
      {pick.originalActor&&<Performer label="Original" name={pick.originalActor} image={pick.originalImage}/>}
      <Performer label={pick.originalActor?'Recast':undefined} name={pick.actor} image={pick.image}/>
    </div>
  </div>
}

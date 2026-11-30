import starters from '../../data/featured-starters.json'
import {programmeRoster, tvStunts} from '../../lib/tester/board-programme'
import {qualifyingCredit} from '../../lib/tester/casting-pool'
import type {TesterActor} from '../../lib/tester/model'
import ExampleCastMember from './ExampleCastMember'

const slates:Record<string,{picks:string[]}[]> = starters.slates
const actors:Record<string,TesterActor> = starters.actors

export default function HouseRulesDemo({id}:{id:string}) {
  const roster=programmeRoster(id)
  const cast=slates[id]?.[0]
  if (!roster || !cast) return null

  return <section className="example-sheet weekly-cast-demo" aria-labelledby="house-demo-title">
    <p className="demo-label">House Rules demo</p>
    <h2 id="house-demo-title">{roster.title}</h2>
    <p className="demo-rule">{tvStunts.find(board=>board.id===id)?.brief}</p>
    <ul className="example-lineup">
      {roster.roles.slice(0,3).map((role,index)=>{
        const actor=actors[cast.picks[index]]
        const credit=qualifyingCredit(roster.pool,actor)
        return <ExampleCastMember key={role.id} role={role.name} actor={actor.name}
          image={actor.image} originalActor={role.originalActor} originalImage={role.originalImage} credit={credit && 'From '+credit}/>
      })}
    </ul>
  </section>
}

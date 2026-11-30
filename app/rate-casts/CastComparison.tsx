import type {Match} from '../../lib/competition/model'
import {comparisonRows} from '../../lib/tester/cast-credits'
import {Performer} from '../tester/CastCredit'

export default function CastComparison({match,disabled,choose}:{match:Match;disabled:boolean;choose:(id:string)=>void}){
  const rows=comparisonRows(match.cards[0].picks,match.cards[1].picks)
  const originals=rows.some(row=>row.original)
  return <table className="match-comparison" aria-label={match.title+' cast comparison'}>
    <thead><tr>
      {originals&&<th scope="col">Original</th>}
      {match.cards.map((card,i)=><th key={card.id} scope="col">Cast {i===0?'A':'B'}</th>)}
    </tr><tr className="match-attribution">{originals&&<td/>}
      {match.cards.map(card=><td key={card.id}>{card.house?'House cast':'Cast by '+card.name}<br/>{card.picks.length} of {card.roleCount} {card.roleCount===1?'role':'roles'} cast</td>)}
    </tr></thead>
    {rows.map(({role,original,picks})=><tbody key={role}>
      <tr><th className="match-role" scope="rowgroup" colSpan={originals?3:2}>{role}</th></tr>
      <tr>{originals&&<td>{original?.originalActor?<Performer name={original.originalActor} image={original.originalImage}/>:<span aria-label="Original performer unknown">—</span>}</td>}
        {picks.map((pick,i)=><td key={i}>{pick?<Performer name={pick.actor} image={pick.image}/>:<span className="no-pick">No pick</span>}</td>)}
      </tr>
    </tbody>)}
    <tfoot>{match.cards.some(card=>!card.house&&card.pitch)&&<tr>{originals&&<td/>}
      {match.cards.map(card=><td key={card.id}>{!card.house&&card.pitch&&<blockquote>{card.pitch}</blockquote>}</td>)}
    </tr>}<tr>{originals&&<td/>}{match.cards.map((card,i)=><td key={card.id}>
      <button type="button" className="primary" disabled={disabled} onClick={()=>choose(card.id)}>Pick cast {i===0?'A':'B'}</button>
    </td>)}</tr></tfoot>
  </table>
}

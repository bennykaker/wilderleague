import VoteButtons from './VoteButtons'
import type {BoardRating,Vote} from '../../lib/tester/leaderboard'

export default function BoardBallot({rating,disabled,label,onVote}:{
  rating:BoardRating
  disabled:boolean
  label:string
  onVote:(vote:Vote)=>Promise<void>
}) {
  return <VoteButtons label={label} tally={rating} disabled={disabled} onVote={onVote}/>
}

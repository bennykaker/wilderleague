import type {Challenge} from './model'

export type BoardCategory = 'best' | 'hear'
export type Vote = -1 | 0 | 1
export type BoardRating = {
  up: number
  down: number
  mine: Vote
}

export type VoteTally=Pick<BoardRating,'up'|'down'|'mine'>
export function projectVote(tally:VoteTally,direction:Vote):VoteTally {
  return {
    up:tally.up-Number(tally.mine===1)+Number(direction===1),
    down:tally.down-Number(tally.mine===-1)+Number(direction===-1),
    mine:direction,
  }
}

export function hasLeaderboard(challenge:Challenge | undefined) {
  if (!challenge || challenge.id==='custom') return false
  if(challenge.id.startsWith('free:'))return challenge.literary?.kind==='book' || challenge.libraryType==='book'
  return challenge.id.startsWith('weekly:') || challenge.pool!=='all'
}

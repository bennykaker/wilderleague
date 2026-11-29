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
  return !!challenge&&challenge.pool==='all'&&challenge.id.startsWith('free:')&&(challenge.literary?.kind==='book'||challenge.libraryType==='book')
}

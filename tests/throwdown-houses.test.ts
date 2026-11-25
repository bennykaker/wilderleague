import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {buildHouseCasts} from '../lib/throwdown/houses'
import {programmeRoster, featuredBoards} from '../lib/tester/board-programme'
import {literaryChallenge} from '../lib/tester/books'
import {challengeActorIds} from '../lib/tester/casting-pool'
import {reviewedPicks, fitsEditorialRole} from '../lib/tester/editorial-casting'
import type {Catalogue, Challenge} from '../lib/tester/model'
import starters from '../data/featured-starters.json'

const catalogue: Catalogue = JSON.parse(gunzipSync(readFileSync('data/actor-directory-fallback.json.gz')).toString())
const actors = new Map(catalogue.actors.map(a => [a.name, a]))

function assertSlates(challenge: Challenge) {
  const casts = buildHouseCasts(challenge, catalogue)
  const allowed = new Set(challengeActorIds(catalogue, challenge))
  assert.equal(casts.length, 3)
  assert.equal(new Set(casts.map(c => c.id)).size, 3)
  assert.equal(new Set(casts.map(c => c.picks.map(p => p.actor).join('|'))).size, 3)
  for (const cast of casts) {
    assert.deepEqual(cast.picks.map(p => p.role), challenge.roles.map(r => r.name))
    assert.equal(new Set(cast.picks.map(p => p.actor)).size, cast.picks.length)
    for (const pick of cast.picks) {
      const actor = actors.get(pick.actor)!
      assert.ok(allowed.has(actor.id), pick.actor + ' outside ' + challenge.id)
      assert.ok(fitsEditorialRole(reviewedPicks(challenge.title, pick.role), actor.name, actor.ethnicity))
    }
  }
  return casts
}

test('each featured Throwdown uses three distinct authored House casts that meet its casting rules', () => {
  for (let week = 0; week < 8; week++) {
    const date = new Date(Date.UTC(2026, 10, 16 + 7 * week))
    for (const board of featuredBoards(date)) {
      const challenge = programmeRoster(board.id, date) ?? literaryChallenge(board.id.slice(5))!
      const casts = assertSlates(challenge)
      const authored = Object.values(starters.slates).flat().map(s => s.pitch)
      assert.ok(casts.every(c => authored.includes(c.pitch)), board.id)
    }
  }
})

test('dynamic House casts honour the pool and share no identities across different custom titles', () => {
  assertSlates(programmeRoster('stunt:abbott-elementary')!)
  const custom: Challenge = {id:'custom', title:'Pacific Patrol', pool:'all', season:'Custom show', rule:'', source:'',
    roles:[{id:'r1', name:'Captain', originalActor:'', description:'A quiet and thoughtful commander.'}]}
  const first = assertSlates(custom)
  assert.deepEqual(first, buildHouseCasts(custom,catalogue))
  const next = assertSlates({...custom,title:'Second Watch'})
  assert.ok(next.every(cast => !first.some(prior => prior.id === cast.id)))
})

test('partial stored rosters match the right characters from authored House casts', () => {
  const challenge = programmeRoster('stunt:30-rock')!
  const whole = buildHouseCasts(challenge,catalogue)
  const reversed = {...challenge, roles:[challenge.roles[2],challenge.roles[0]]}
  const small = buildHouseCasts(reversed,catalogue)
  for (const [i,cast] of small.entries()) assert.deepEqual(cast.picks,[whole[i].picks[2],whole[i].picks[0]])
})

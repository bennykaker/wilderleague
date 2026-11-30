import type {Challenge} from './model'

export function titleFormat(type:string){
  if(['movie','film','tv'].includes(type))return 'reboot'
  if(['book','universe'].includes(type))return 'book'
}

export function isLaunchRoster(roster:Pick<Challenge,'id'|'pool'|'libraryType'>){
  return roster.pool==='all'&&!roster.id.startsWith('weekly:')&&!roster.id.startsWith('stunt:')&&
    (!roster.libraryType||!!titleFormat(roster.libraryType))
}

export function castingMedium(roster:Pick<Challenge,'id'|'season'|'libraryType'|'literary'>){
  const type=roster.literary?.kind??roster.libraryType
  if(type==='book'||type==='universe'||/^free:(book-|universe-)/.test(roster.id)||/^(?:Your )?book(?: ·|$)/i.test(roster.season))return 'book'
  if(type==='tv'||/^(?:Your )?(?:show|tv)(?: ·|$)/i.test(roster.season))return 'show'
  if(type==='movie'||type==='film'||/^(?:Your )?(?:movie|film)(?: ·|$)/i.test(roster.season))return 'movie'
  return 'screen'
}

export function castingMode(roster:Challenge){
  return castingMedium(roster)==='book'?'Book Casting':'Reboot'
}

export const castingRule='Living actors only. Any gender can play any role. Use each actor once.'

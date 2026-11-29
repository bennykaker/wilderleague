import type {Challenge} from './model'

export function titleFormat(type:string){
  if(['movie','film','tv'].includes(type))return 'reboot'
  if(['book','universe'].includes(type))return 'book'
}

export function isLaunchRoster(roster:Pick<Challenge,'id'|'pool'|'libraryType'>){
  return roster.pool==='all'&&!roster.id.startsWith('weekly:')&&!roster.id.startsWith('stunt:')&&
    (!roster.libraryType||!!titleFormat(roster.libraryType))
}

export function castingMode(roster:Challenge){
  const book=roster.literary||titleFormat(roster.libraryType??'')==='book'||/^free:(book-|universe-)/.test(roster.id)||/^Your book ·/i.test(roster.season)
  return book?'Book Casting':'Reboot'
}

export const castingRule='Living actors only. Any gender can play any role. Use each actor once.'

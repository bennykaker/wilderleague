import type {CastRecord} from './model'

// Normal account names cannot contain a colon, so this namespace is server-only.
export function isGuestUsername(username:string) {
 return username.toLowerCase().startsWith('guest:')
}

export function publicCasterName(username:string) {
 return isGuestUsername(username)?'Guest caster':username
}

export function publicCastRecord(cast:CastRecord):CastRecord {
 return isGuestUsername(cast.username)?{...cast,username:publicCasterName(cast.username)}:cast
}

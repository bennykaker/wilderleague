import {replacementMargin, type BoardRequest, type BoardReply, type Direction, type Pick, type Slot} from './model'

type Cell = string|number|null
export type Query = (sql:string,...args:Cell[])=>Record<string,Cell>[]
export function initialize(query:Query) {
  query('CREATE TABLE IF NOT EXISTS votes (role TEXT, actor TEXT, member TEXT, direction INTEGER NOT NULL, PRIMARY KEY(role,actor,member))')
  query('CREATE TABLE IF NOT EXISTS nominations (role TEXT, member TEXT, actor TEXT, details TEXT NOT NULL, PRIMARY KEY(role,member))')
  query('CREATE TABLE IF NOT EXISTS incumbents (role TEXT PRIMARY KEY, details TEXT NOT NULL)')
  query('CREATE TABLE IF NOT EXISTS retired (role TEXT, actor TEXT, PRIMARY KEY(role,actor))')
}

// The caller runs the entire operation within a single transaction for this property.
export function ballot(query:Query,{property,member,action}:BoardRequest):BoardReply {
  function current() {
    const tallies=new Map(query('SELECT role,actor,SUM(direction=1) AS up,SUM(direction=-1) AS down,COALESCE(MAX(CASE WHEN member=? THEN direction END),0) AS mine FROM votes GROUP BY role,actor',member)
      .map(row=>[row.role+'|'+row.actor,row]))
    const retired=new Set(query('SELECT role,actor FROM retired').map(row=>row.role+'|'+row.actor))
    const locked=new Map(query('SELECT role,details FROM incumbents').map(row=>[String(row.role),JSON.parse(String(row.details)) as Pick]))
    const nominees=new Map<string,Pick[]>()
    for(const row of query('SELECT role,actor,MIN(details) AS details FROM nominations GROUP BY role,actor ORDER BY COUNT(*) DESC, MIN(rowid),actor')){
      const id=String(row.role), list=nominees.get(id)??[]
      list.push(JSON.parse(String(row.details))); nominees.set(id,list)
    }
    const lineups=property.roles.map(role=>{
      const incumbent=locked.get(role.id)
      const choices=[...(incumbent?[incumbent]:[]),...(nominees.get(role.id)??[]),...role.choices]
      return {role, choices:[...new Map(choices.map(p=>[p.id,p])).values()].filter(p=>!retired.has(role.id+'|'+p.id))}
    })
    const active=new Map<string,Pick>(),used=new Set<string>()
    function assign(role:string,pick?:Pick){
      if(pick&&!used.has(pick.id)){active.set(role,pick);used.add(pick.id)}
    }
    for(const {role,choices} of lineups)if(locked.get(role.id)?.id===choices[0]?.id)assign(role.id,choices[0])
    for(const {role,choices} of lineups)if(!active.has(role.id))assign(role.id,choices.find(p=>!used.has(p.id)))
    return lineups.map(({role,choices}):Slot=>{
      const actor=active.get(role.id)??null, tally=tallies.get(role.id+'|'+actor?.id)
      return {id:role.id,name:role.name,actor,up:Number(tally?.up??0),down:Number(tally?.down??0),
        mine:Number(tally?.mine??0) as Direction,next:choices.find(p=>!used.has(p.id))??null}
    })
  }
  let roles=current()
  function reply(status:number,message?:string):BoardReply {
    return {status,message,board:{slug:property.slug,title:property.title,signedIn:!!member,roles}}
  }
  if(!action)return reply(200)
  if(!member)return reply(401,'Sign in to vote or nominate an actor.')
  const slot=roles.find(r=>r.id===action.role)
  if(!slot)return reply(400,'That character is no longer on this roster.')
  const pin=(role:string,actor:Pick)=>query('INSERT INTO incumbents(role,details) VALUES(?,?) ON CONFLICT(role) DO UPDATE SET details=excluded.details',role,JSON.stringify(actor))
  function lockLineup(){
    const picks=Object.fromEntries(roles.filter(r=>r.actor).map(r=>[r.id,r.actor]))
    query('INSERT OR IGNORE INTO incumbents(role,details) SELECT key,value FROM json_each(?)',JSON.stringify(picks))
  }
  if(action.kind==='nominate'){
    const pick=action.pick
    if(query('SELECT 1 FROM retired WHERE role=? AND actor=?',slot.id,pick.id).length)return reply(409,'Members already voted this actor out of this role.')
    if(roles.some(r=>r.actor?.id===pick.id))return reply(409,'That actor already has a role in this cast.')
    // Keep the lineup in place when someone adds a challenger.
    lockLineup()
    query('INSERT INTO nominations(role,member,actor,details) VALUES(?,?,?,?) ON CONFLICT(role,member) DO UPDATE SET actor=excluded.actor,details=excluded.details',slot.id,member,pick.id,JSON.stringify(pick))
    roles=current()
    return reply(200,pick.name+' nominated for '+slot.name+'.')
  }
  if(!slot.actor||slot.actor.id!==action.actor)return reply(409,'The cast has changed. Your vote was not counted.')
  if(![-1,0,1].includes(action.direction))return reply(400,'Choose an upvote or downvote.')
  if(action.direction)query('INSERT INTO votes(role,actor,member,direction) VALUES(?,?,?,?) ON CONFLICT(role,actor,member) DO UPDATE SET direction=excluded.direction',slot.id,slot.actor.id,member,action.direction)
  else query('DELETE FROM votes WHERE role=? AND actor=? AND member=?',slot.id,slot.actor.id,member)
  // Lock the other roles too, so a promotion cannot take another character's actor.
  lockLineup()
  const score=Number(query('SELECT SUM(direction) AS net FROM votes WHERE role=? AND actor=?',slot.id,slot.actor.id)[0].net)
  if(score<=-replacementMargin){
    query('INSERT OR IGNORE INTO retired(role,actor) VALUES(?,?)',slot.id,slot.actor.id)
    query('DELETE FROM incumbents WHERE role=?',slot.id)
    if(slot.next)pin(slot.id,slot.next)
    roles=current()
    const replacement=roles.find(r=>r.id===slot.id)?.actor
    return reply(200,replacement?replacement.name+' takes over as '+slot.name+'.':slot.name+' is open for nominations.')
  }
  roles=current()
  return reply(200)
}

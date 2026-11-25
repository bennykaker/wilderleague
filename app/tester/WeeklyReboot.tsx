import WeeklyCastingActions from './WeeklyCastingActions'
import WeeklyCastingExplainer from './WeeklyCastingExplainer'
import HouseRulesDemo from './HouseRulesDemo'
import {featuredBoards,programmeRoster,weeklyReboot} from '../../lib/tester/board-programme'

export default function WeeklyReboot(){
  const now=new Date()
  const week=weeklyReboot(now),roles=programmeRoster(week.id,now)!.roles
  const [,house,book]=featuredBoards(now)
  const reboot={
    id:week.id,title:week.title,label:"This Week's Reboot",
    brief:'Who would you cast as '+roles.slice(0,3).map(r=>r.name).join(', ').replace(/, ([^,]+)$/,' and $1')+'?',
  }
  return <>
    <div className="weekly-intro">
      <WeeklyCastingExplainer/>
      <HouseRulesDemo id={house.id}/>
    </div>
    <div className="weekly-casting-choices">
      {[reboot,house,book].map(board=>
        <section key={board.id} className="weekly-reboot" aria-label={board.label}>
          <p className="edition-line">{board.label}{board.id===week.id&&<span>Week of {week.dates}</span>}</p>
          <h2>{board.title}</h2>
          <p>{board.brief}</p>
          <WeeklyCastingActions id={board.id} title={board.title}/>
        </section>
      )}
    </div>
  </>
}

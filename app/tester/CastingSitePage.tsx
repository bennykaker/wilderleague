import CastingEntry from './CastingEntry'
import WeeklyReboot from './WeeklyReboot'
import './tester.css'
import './bookshelf.css'
import './splash.css'
import './casting-tips.css'

export default function CastingSitePage({page='welcome'}:{page?:'welcome'|'challenges'|'picker'}) {
  const publicMode=process.env.WILDERLEAGUE_PUBLIC==='1'
  if (!publicMode && process.env.WILDERLEAGUE_PREVIEW!=='1') return <main>Tester preview is disabled.</main>
  if (page==='challenges') return <div className="tester wl-splash">
    <main className="splash-layout">
      <nav className="cast-discovery" aria-label="Casting pages"><a className="entry-back" href="/?landing=1">Back to welcome</a><a className="entry-back" href="/account">Account</a></nav>
      <h1 className="weekly-page-title">Weekly Challenges</h1>
      <WeeklyReboot/>
      <a className="entry-next" href="/casting" aria-label="Next: What are you casting?">Next<span>What are you casting?</span></a>
    </main>
  </div>
  return <CastingEntry publicMode={publicMode} titlePicker={page==='picker'}/>
}

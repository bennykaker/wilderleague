import CastingEntry from './CastingEntry'
import './tester.css'
import './bookshelf.css'
import './splash.css'
import './casting-tips.css'

export default function CastingSitePage({page='welcome'}:{page?:'welcome'|'picker'}) {
  const publicMode=process.env.WILDERLEAGUE_PUBLIC==='1'
  if (!publicMode && process.env.WILDERLEAGUE_PREVIEW!=='1') return <main>Tester preview is disabled.</main>
  return <CastingEntry publicMode={publicMode} titlePicker={page==='picker'}/>
}

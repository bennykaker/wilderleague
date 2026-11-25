type Props = {id:string; title:string}

export default function WeeklyCastingActions({id,title}:Props) {
  const slug=id.startsWith('free:') ? id.slice(5) : id
  return <div className="edition-links">
    <a className="edition-play" href={'/?title='+encodeURIComponent(slug)} aria-label={'Cast '+title}>Cast</a>
    <a className="edition-board" href={'/?board='+encodeURIComponent(id)} aria-label={'Leaderboard for '+title}>Leaderboard</a>
    <a className="edition-board" href={'/throwdown?challenge='+encodeURIComponent(id)} aria-label={'Throwdown for '+title}>Throwdown</a>
  </div>
}

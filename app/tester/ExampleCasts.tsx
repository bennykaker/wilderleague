'use client'
import ExampleCastMember from './ExampleCastMember'

type Pick = {actor:string; role:string; photo:string; credit?:string}
type Example = {
  id:string
  title:React.ReactNode
  pitch:string
  slug:string
  action:string
  picks:Pick[]
}

const bookExample = {
  title:'A Court of Thorns and Roses',
  pitch:'Give Theo James the Spring Court. Dev Patel can make Rhysand’s offer sound like a favour right up until Feyre hears the price.',
  slug:'book-sarah-j-maas-a-court-of-thorns-and-roses', action:'Cast this book',
  picks:[
    {actor:'Margaret Qualley', role:'Feyre Archeron', photo:'jStNyMj3acpLuH48awLVLqqlyaV'},
    {actor:'Theo James', role:'Tamlin', photo:'lSC4cMhcQeCjPFkK6qCjSGDSeR3'},
    {actor:'Dev Patel', role:'Rhysand', photo:'1g07SUVwZHvKgM1Z7H4RYIEOXcm'},
    {actor:'Domhnall Gleeson', role:'Lucien Vanserra', photo:'qSSHBmfD4keoBfkaBBLoOfkpkjU'},
    {actor:'Eva Green', role:'Amarantha', photo:'8MqXy7Jd6HsRSBFK05J0KrR2x5Z'},
  ],
}

const example:Example = {
    id:'cheers', title:<>The <em>Cheers</em> reboot</>,
    pitch:'Sam thinks he can charm his way out of reading Diane’s favourite novel. Carla has already read it and is saving the ending for the worst possible moment.',
    slug:'cheers', action:'Recast Cheers',
    picks:[
      {actor:'Jake Johnson', role:'Sam Malone', photo:'3UNfW2qZgRkW81neNVfQvaRC92K'},
      {actor:'Jodie Comer', role:'Diane Chambers', photo:'ye7rdpq4KY7c0OqfRqeWMUZaneb'},
      {actor:'Natasha Lyonne', role:'Carla Tortelli', photo:'2QJoTBEIeYyjGSDot9qxv2ayPH3'},
      {actor:'David Harbour', role:'Norm Peterson', photo:'qMFtMWlYVtFVyBoBhX5IoA5sN5a'},
      {actor:'Richard Kind', role:'Cliff Clavin', photo:'yWmuVQeQUzb5OSMVDoWkR0IylCK'},
      {actor:'Stephen Root', role:'Coach Ernie Pantusso', photo:'2Zwi6AydqQQ9InVdhjYcfJXNzkp'},
    ],
}

function CastLineup({picks}:{picks:Pick[]}) {
  return <ul className="example-lineup">
    {picks.map(pick=><ExampleCastMember key={pick.role} actor={pick.actor} role={pick.role}
      image={'/actor-portraits/'+pick.photo+'.webp'} credit={pick.credit}/>)}
  </ul>
}

export function BookExampleCast() {
  return <section className="featured-book example-sheet sheet-acotar" aria-labelledby="featured-book-title">
    <p className="book-byline">Example book cast · Sarah J. Maas</p>
    <h2 id="featured-book-title"><em>{bookExample.title}</em></h2>
    <CastLineup picks={bookExample.picks}/>
    <p className="example-pitch">{bookExample.pitch}</p>
    <a className="book-play" href={'/?title='+bookExample.slug}>{bookExample.action}</a>
  </section>
}

export default function ExampleCasts({openTitle}:{openTitle:(slug:string)=>void}) {
  return <section id="example-casts" className="example-casts" aria-labelledby="example-casts-heading">
    <h2 id="example-casts-heading">Recasts We Did</h2>
    <article key={example.id} id="example-cast-sheet" className={'example-sheet sheet-'+example.id}>
      <h3>{example.title}</h3>
      <CastLineup picks={example.picks}/>
      <p className="example-pitch">{example.pitch}</p>
      <button className="example-play" type="button" onClick={()=>openTitle(example.slug)}>{example.action}</button>
    </article>
  </section>
}

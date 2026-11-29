import {useState} from 'react'
import type {LibraryTitle} from '../../lib/tester/model'

export default function BoardPicker({id,select,books}:{id:string;select:(id:string)=>void;books:LibraryTitle[]}){
  const [query,setQuery]=useState('')
  const options=books.map(book=>({id:'free:'+book.slug,label:book.title+(book.author?' — '+book.author:'')}))
  const matches=options.filter(o=>o.label.toLowerCase().includes(query.trim().toLowerCase()))
  const current=options.find(o=>o.id===id)
  return <div className="board-picker">
    <label>Find a book<input type="search" value={query} placeholder="Title or author" onChange={e=>setQuery(e.target.value)}/></label>
    <label>Book leaderboard<select value={id} onChange={e=>{setQuery('');select(e.target.value)}}>
      {current&&!matches.some(o=>o.id===id)&&<option value={id}>{current.label}</option>}
      {matches.map(o=><option value={o.id} key={o.id}>{o.label}</option>)}
    </select></label>{query&&!matches.length&&<p role="status">No matching books.</p>}
  </div>
}

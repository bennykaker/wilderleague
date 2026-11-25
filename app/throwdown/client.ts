export async function gameRequest<T>(endpoint:string,body?:unknown,signal?:AbortSignal):Promise<T>{
  const res=await fetch('/api/preview/'+endpoint,{cache:'no-store',signal,...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})})
  const data=await res.json()
  if(!res.ok)throw Object.assign(new Error(data.error||'Please try again.'),{status:res.status})
  return data
}

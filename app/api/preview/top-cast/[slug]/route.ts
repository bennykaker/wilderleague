function retired(){
  return Response.json({error:'Role-by-role voting has ended.'},{status:410,headers:{'Cache-Control':'no-store'}})
}

export {retired as GET,retired as POST}

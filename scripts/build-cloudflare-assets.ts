import {copyFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import {gunzipSync} from 'node:zlib'
import {actorArchive} from '../lib/tester/actor-analysis'

const target=path.resolve('.open-next/assets/actor-analysis')
mkdirSync(target,{recursive:true})
for(const [id,profile] of actorArchive()) {
  if (/^[1-9]\d{0,11}$/.test(id)) writeFileSync(path.join(target,id+'.json'),JSON.stringify(profile))
}

writeFileSync(path.resolve('.open-next/assets/casting-directory.json'),gunzipSync(readFileSync('data/actor-directory-fallback.json.gz')))

copyFileSync('.next/server/app/role-shortlists.json.body', '.open-next/assets/role-shortlists.json')

// The Worker PNG renderer accepts JPEG portraits. Bundle small thumbnails from the
// same catalogue used in the casting room so exports work without third-party fetches.
async function buildPosterPortraits(){
  const {default:sharp}=await import('sharp')
  const files:Record<string,string>=JSON.parse(readFileSync('data/actor-portraits/files.json','utf8'))
  const entries=Object.entries(files)
  const groups=Array.from({length:32},()=>({} as Record<string,string>))
  for(let start=0;start<entries.length;start+=16){
    await Promise.all(entries.slice(start,start+16).map(async([name,url])=>{
      const jpg=await sharp(path.join('public',url)).resize(120,150,{fit:'cover',position:'north'}).jpeg({quality:82}).toBuffer()
      groups[name.charCodeAt(0)%groups.length][name]=jpg.toString('base64')
    }))
  }
  const dir=path.resolve('.open-next/assets/cast-poster-portraits')
  mkdirSync(dir,{recursive:true})
  groups.forEach((group,i)=>writeFileSync(path.join(dir,i+'.json'),JSON.stringify(group)))
}
void buildPosterPortraits().catch(error=>{console.error(error);process.exitCode=1})

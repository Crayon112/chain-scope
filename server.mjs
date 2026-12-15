import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {readSnapshot,refresh,HOUR} from './scripts/refresh.mjs'
import {worldEnergy} from './scripts/world.mjs'
import {industries,materials} from './public/catalog.js'
import {codes,readTrade,updateTrade} from './scripts/trade.mjs'
import regions from './data/regions.json' with {type:'json'}
import hs from './data/hs.json' with {type:'json'}

const lucide=createRequire(import.meta.url)('lucide')
const names=new Set([...industries.map(i=>i.icon),...Object.values(materials).map(m=>m.tile).filter(t=>isNaN(+t)),
  ...('Network ChartNoAxesCombined Database Search ChevronDown ChevronRight ChevronLeft ChevronsUpDown ChevronsLeft ChevronsRight ArrowRight ArrowUpRight ExternalLink HelpCircle CircleHelp PanelLeft PanelLeftClose PanelLeftOpen List LayoutList Table2 SlidersHorizontal ListFilter Funnel Filter Download Upload Maximize Minimize Expand Shrink Scan Focus Plus Minus ZoomIn ZoomOut MousePointer2 MousePointerClick Info RefreshCw RefreshCcw History Clock Clock3 X Check Copy Link Link2 Share2 Menu Boxes Box Layers Layers3 GitFork GitBranch Workflow Factory Building2 Landmark Globe Globe2 Earth CalendarDays FileText CircleDot Mouse Activity Gauge Move MoveHorizontal Waypoints Route CircleCheck CircleAlert TriangleAlert LoaderCircle BookOpen SearchX BarChart3 ArrowDownUp ArrowUpDown ArrowDown ArrowUp Settings2 Layers2 Package DatabaseZap HardHat Pickaxe Component CircuitBoard ChartSpline ClipboardList Warehouse ChartColumn ChartLine Eye EyeOff Command AlignJustify Hexagon Braces ScanLine RotateCcw').split(' ')])
const icons={}
for(const name of names){
  if(lucide[name])icons[name]=lucide[name].map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([key,v])=>key+'="'+v+'"').join(' ')+'/>').join('')
}
const files=new Map(['index.html','app.js','style.css','sources.js','catalog.js','assets/materials.webp','assets/industries.webp','assets/mark.svg'].map(name=>['/'+name,name]))
files.set('/','index.html')
for(const name of ['hub.js','hub.css','mapping.js','firms.js','routes.js','units.js','reports.js'])files.set('/'+name,name)
const datasets=new Map(['industries','china-io','world-usda','world-energy','companies','paths','examples','audit'].map(key=>['/api/'+key,new URL('./data/'+key+'.json',import.meta.url)]))
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',webp:'image/webp',svg:'image/svg+xml'}
const state=await readSnapshot()
const trade=await readTrade()
const overview={}
async function worldSummary(){
  for(const id of ['energy','usda']){
    const extra=id==='energy'?state.feeds.fossils?.hash:null
    if(overview[id]?.hash===state.feeds[id]?.hash&&overview[id]&&overview[id].extra===extra)continue
    try{
      const {items,count,hash}=id==='energy'?await worldEnergy():JSON.parse(await readFile(datasets.get('/api/world-'+id)))
      overview[id]={names:Object.keys(items),count,hash,extra}
    }catch{overview[id]={names:[],count:0}}
  }
  return overview
}
let collecting=false,tradeTimer
function scheduleTrade(){
  clearTimeout(tradeTimer)
  const next=Math.max((Date.parse(trade.started||trade.checked)||0)+HOUR,Date.parse(trade.blockedUntil)||0)
  tradeTimer=setTimeout(async()=>{
    collecting=true
    try{await updateTrade(trade,()=>{},'all')}
    catch(e){console.error('贸易数据检查中断',e.message)}
    finally{collecting=false;revision++;scheduleTrade()}
  },Math.max(0,next-Date.now()))
}
function coverage(){
  return {codes,available:Object.keys(trade.items),checked:trade.checked,errors:trade.errors,blockedUntil:trade.blockedUntil,collecting}
}
let running=false,attempt=0,revision=Date.now(),timer
async function sync(force=false) {
  if(running)return
  running=true
  attempt=Date.now()
  try{await refresh(state,()=>revision++,force)}
  catch(e){console.error('刷新中断',e.message)}
  finally{running=false;revision++;schedule()}
}
function schedule(){
  clearTimeout(timer)
  const last=Date.parse(state.lastCheck)||0
  const next=Math.max(attempt+60000,last+HOUR)
  timer=setTimeout(()=>sync(true),Math.max(0,next-Date.now()))
}
const server=http.createServer(async(req,res)=>{
  const send=(status,type,content)=>{res.writeHead(status,{'Content-Type':type});res.end(content)}
  const json=(status,value)=>send(status,'application/json; charset=utf-8',JSON.stringify(value))
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
  res.setHeader('Cache-Control','no-store')
  try {
    const pathname=req.url.split('?')[0]
    if(pathname==='/api/refresh'&&req.method==='POST'){
      if(req.headers['x-chain-request']!=='refresh'||(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host))return json(403,{error:'来源不匹配'})
      if(!running&&Date.now()-attempt<60000)return json(429,{error:'刚刚检查过，请稍后再试'})
      void sync(true)
      return json(202,{running})
    }
    if(req.method!=='GET'&&req.method!=='HEAD')return json(405,{error:'不支持此操作'})
    if(pathname==='/api/world-energy')return json(200,await worldEnergy())
    if(datasets.has(pathname))return send(200,'application/json; charset=utf-8',await readFile(datasets.get(pathname)))
    if(pathname==='/api/trade')return json(200,{...trade,partners:regions.partners,collecting,codes,hs})
    if(pathname==='/api/data')return json(200,{...state,running,revision,trade:coverage(),world:await worldSummary()})
    if(pathname==='/api/status')return json(200,{running,revision})
    if(pathname==='/icons.js')return send(200,types.js,'export default '+JSON.stringify(icons))
    const file=files.get(pathname)
    if(!file)return json(404,{error:'不存在'})
    const buffer=await readFile(new URL('./public/'+file,import.meta.url))
    if(file.startsWith('assets/'))res.setHeader('Cache-Control','public, max-age=86400')
    send(200,types[file.split('.').pop()],buffer)
  }catch(e){console.error(e.message);json(500,{error:'读取失败'})}
})
export async function staticFiles(){
  const output=new Map([
    ['icons.js','export default '+JSON.stringify(icons)],
    ['api/data.json',JSON.stringify({...state,revision,running,trade:coverage(),world:await worldSummary(),hosted:true})],
    ['api/status.json',JSON.stringify({running,revision})],
    ['api/trade.json',JSON.stringify({...trade,partners:regions.partners,collecting,codes,hs})],
  ])
  for(const [key,url] of datasets)output.set(key.slice(1)+'.json',await readFile(url))
  output.set('api/world-energy.json',JSON.stringify(await worldEnergy()))
  return output
}
if(process.env.BUILD_PAGES!=='1')server.listen(Number(process.env.PORT||4173),process.env.HOST||'127.0.0.1',()=>{
  console.log('ChainScope  http://localhost:'+server.address().port)
  schedule()
  scheduleTrade()
})

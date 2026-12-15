// Reconcile the checked pages against security directories. No guessed quote links are exported.
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=p=>readFileSync(p,'utf8')
const json=p=>JSON.parse(read(p))
const companies=json('data/companies.json')
const aliases=json('scripts/markets.json')
const files={
 'codesCN.json':'https://www.cninfo.com.cn/new/data/szse_stock.json',
 'codesHK.json':'https://www.cninfo.com.cn/new/data/hke_stock.json',
 'codesHKEX.json':'https://www1.hkexnews.hk/ncms/script/eds/activestock_sehk_c.json',
 'listed.txt':'https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt',
 'otherlisted.txt':'https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt'
}
if(process.argv.includes('--directories')){
 mkdirSync('.cache',{recursive:true})
 for(const [name,url] of Object.entries(files)){
  const r=await fetch(url,{signal:AbortSignal.timeout(25000)})
  if(!r.ok)throw Error(name+' '+r.status)
  const raw=await r.text()
  if(name.endsWith('.json'))JSON.parse(raw)
  else assert(raw.includes('|Security Name|'))
  writeFileSync('.cache/'+name,raw)
 }
 console.log('Directories downloaded')
 process.exit(0)
}
const cache=id=>{
 const file='.cache/checked-'+id+'.ndjson'
 if(!existsSync(file)&&id==='browser')return {}
 return Object.fromEntries(read(file).trim().split(/\r?\n/).filter(Boolean).map(JSON.parse).map(v=>[v.stock||v.key,v]))
}
const names=market=>Object.fromEntries(json('.cache/codes'+market+'.json').stockList.map(v=>[v.code,v.zwjc]))
const cn=names('CN'),hk=names('HK')
const hkex=new Map(json('.cache/codesHKEX.json').map(r=>[r.c,r.n]))
const us=(file,other)=>Object.fromEntries(read('.cache/'+file).split(/\r?\n/).map(s=>s.split('|')).filter(r=>!other||r[2]==='N').map(([code,label])=>[code,label]))
const nas=us('listed.txt'),nyse=us('otherlisted.txt',true)
const ths=cache('ths'),msn=cache('msn-ui'),web=cache('web'),report=cache('report'),browser=cache('browser')
const date=x=>new Date(Date.parse(x)+8*3600000).toISOString().slice(0,10)
const clean=s=>s.normalize('NFKC').replace(/\s+/g,'').toUpperCase()
const symbol=s=>clean(s).replace(/^0+(?=\d)/,'').replace(/[-./]/g,'')
const exchanges={SH:'SHANGHAI',SZ:'SHENZHEN',BJ:'BEIJING',HK:'HONG KONG',NASDAQ:'NASDAQ',NYSE:'NYSE',TSE:'TOKYO',TPEX:'TAIPEI EXCHANGE',TWSE:'TAIWAN',LSE:'LONDON',ASX:'AUSTRALIA',XETRA:'XETRA',EPA:'PARIS',EBR:'BRUSSELS',SGX:'SINGAPORE',STO:'STOCKHOLM',NZX:'NEW ZEALAND',SIX:'SWISS',CPH:'COPENHAGEN',HEL:'HELSINKI',B3:'SAO PAULO',BMV:'MEXICO',TADAWUL:'SAUDI ARABIA',NSE:'NSE',WSE:'WARSAW',OTC:'OTCM'}
function codeSource(stock){
 const [market,code]=stock.split(':')
 if(market==='HK'){
  assert(hkex.has(code)&&hk[code],stock)
  return [hk[code],files['codesHKEX.json'],'港交所证券名录']
 }
 if(['SH','SZ','BJ'].includes(market)){
  assert(({SH:/^6/,SZ:/^[03]/,BJ:/^[489]/})[market].test(code)&&cn[code],stock)
  return [cn[code],files['codesCN.json'],'巨潮资讯证券名录']
 }
 if(['NASDAQ','NYSE'].includes(market)){
  const direct=market==='NASDAQ'
  const name=(direct?nas:nyse)[code]
  assert(name,stock)
  return [name,files[direct?'listed.txt':'otherlisted.txt'],'Nasdaq Trader 证券名录']
 }
 const ref=aliases[stock]
 assert(ref?.issuer&&ref.url,stock)
 return [ref.issuer,ref.url,'证券资料']
}
function reconcile(stock){
 const [market,code]=stock.split(':'),[name,source,publisher]=codeSource(stock)
 const item={name,source,publisher}
 const t=ths[stock],m=msn[stock]
 assert(t&&m,stock+' missing probe')
 const label=t.title?.split('(')[0]
 const matchTH=market==='HK'?'HK'+code.slice(1):code
 const alt=aliases[stock],expected=alt?.ths||name
 const cleanTH=({'SH:600282':'XD南钢股','SH:688339':'亿华通-U','SH:688280':'精进电动-W'})[stock]
 const thsOK=t.status===200&&t.title.includes('('+matchTH+')')&&(clean(label)===clean(expected)||label===cleanTH)&&
   (!alt||Boolean(alt.ths))&&(market!=='LSE'||t.title.includes('英股行情'))
 if(thsOK)item.ths={url:t.url,label,date:date(t.time)}
 else item.ths={reason:t.status!==200?'访问失败':/美股行情|英股行情/.test(t.title)?'市场不符':'未匹配个股',date:date(t.time)}
 const [company,ticker,venue]=m.chosen||[]
 const display=m.title||m.display?.split(' : ').at(-1).replace(/ - MSN.*$/,'')
 const url=(m.url||m.candidate||'').split(/[?#]/)[0]
 const codeOK=ticker&&symbol(ticker)===symbol(code)&&(!m.display||m.title||m.display.startsWith(ticker+' '))
 if(company&&codeOK&&venue===exchanges[market]&&display&&clean(display)===clean(alt?.msn||name)&&/^https:\/\/www\.msn\.com\/zh-cn\/money\/stockdetails\/fi-[a-z0-9]+$/i.test(url)){
  item.msn={url,label:display,date:date(m.checked)}
 }else item.msn={reason:m.error?'搜索异常':m.chosen?'名称或代码待确认':'未匹配市场和代码',date:m.checked?date(m.checked):date(t.time)}
 return item
}
function checkSite(url,type){
 const row=(type==='web'?web:report)[url]
 assert(row,url)
 const retry=type==='web'?browser[url]:null
 const result=retry?.status===200&&retry.title?retry:row
 const {time,status,title='',error,document}=result
 const proof={date:date(time)}
 if(document==='pdf')proof.status='PDF 可读'
 else if(/Proxy Notification|验证身份|滑动验证|欢迎登录|robot check|access denied|captcha|just a moment|人机验证/i.test(title)||[403,412,418,429].includes(status))proof.status='访问受限'
 else if(status===200||status===206){
  proof.status=!title?'页面待确认':/升级维护|无标题|404|域名出售|site not found/i.test(title)?'页面异常':'页面可读'
 }else if(error==='ENOTFOUND')proof.status='域名未解析'
 else if(/CERT|TLS/.test(error))proof.status='证书异常'
 else if(status)proof.status='HTTP '+status
 else proof.status='未能连接'
 return proof
}
const codes=[...new Set(Object.values(companies).flatMap(c=>c.stocks))].sort()
const stocks=Object.fromEntries(codes.map(key=>[key,reconcile(key)]))
const links={}
for(const c of Object.values(companies))for(const type of ['web','report']){
 const url=c[type]
 if(url)links[url]??=checkSite(url,type)
}
for(const provider of ['ths','msn']){
 const ok=codes.filter(k=>stocks[k][provider].url)
 console.log(provider,ok.length,'/',codes.length)
 console.log('Review:',codes.filter(k=>!stocks[k][provider].url&&(provider==='msn'||!aliases[k]||aliases[k].ths)))
}
console.log('URLs',Object.keys(links).length)
writeFileSync('data/audit.json',JSON.stringify({stocks,links})+'\n')

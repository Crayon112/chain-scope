// Refresh the specifically mapped listed issuers. Never match corporate groups by partial name.
import {readFile,writeFile,rename} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
const path=new URL('../data/companies.json',import.meta.url)
const companies=JSON.parse(await readFile(path))
const entries=Object.values(companies).filter(c=>c.cninfo)
const ids=[...new Set(entries.map(c=>c.stocks[0]))]
const fiscal=Number(process.argv[2]||new Date().getUTCFullYear()-1)
if(!Number.isInteger(fiscal)||fiscal<2000||fiscal>2100)throw Error('报告年度无效')
const targets=id=>entries.filter(c=>c.stocks[0]===id)
const mainland=ids.filter(id=>!id.startsWith('HK:'))
const hk=ids.filter(id=>id.startsWith('HK:'))
async function get(url){
  await delay(900)
  const r=await fetch(url,{signal:AbortSignal.timeout(16000)})
  if(r.status===429)throw Error('429 暂停采集')
  if(!r.ok)throw Error('HTTP '+r.status)
  return r.json()
}
async function batch(list,size,fn){
  for(let i=0;i<list.length;i+=size){
    try{await fn(list.slice(i,i+size))}
    catch(e){console.warn(list[i],e.message.slice(0,80));if(e.message.startsWith('429'))break}
  }
}
function report(issuer,year,title,url){
  if(issuer.year>year)return
  Object.assign(issuer,{year,report:url,reportTitle:title})
}
for(const [isHK,list] of [[false,mainland],[true,hk]]){
  await batch(list,18,async ids=>{
    const names=ids.map(id=>'"'+id.split(':').reverse().join('.')+'"').join(',')
    const type=isHK?'RPT_HKF10_INFO_ORGPROFILE':'RPT_F10_ORG_BASICINFO'
    const url='https://datacenter-web.eastmoney.com/api/data/v1/get?reportName='+type+'&columns=ALL&pageSize=25&filter='+encodeURIComponent('(SECUCODE in ('+names+'))')
    const res=await get(url)
    for(const row of res.result.data){
      const id=row.SECUCODE.split('.').reverse().join(':')
      if(!ids.includes(id))continue
      for(const c of targets(id)){
        if(!row.ORG_NAME||c.full&&c.full!==row.ORG_NAME){console.warn('核验主体',id);continue}
        c.full=row.ORG_NAME
        const site=row.ORG_WEB?.split(/[,;；，、\s]/)[0]
        if(site&&site.includes('.')){
          const u=new URL(/^https?:\/\//i.test(site)?site:'https://'+site)
          if(!u.username&&!u.password&&/^https?:$/.test(u.protocol)){
            if(c.web&&c.web!==u.href)console.warn('保留已核对网址，待复核候选地址',id,u.hostname)
            else if(!c.web&&!c.note)c.web=u.href
          }
        }
        if(row.STR_CODEH?.match(/^\d{5}\.HK$/)&&!c.stocks.includes('HK:'+row.STR_CODEH.slice(0,5))){
          console.warn('待复核关联港股',id,row.STR_CODEH)
        }
      }
    }
  })
}
await batch(mainland,15,async list=>{
  const codes=list.map(id=>id.slice(3)).join(',')
  const y=fiscal+1
  const url='https://np-anotice-stock.eastmoney.com/api/security/ann?sr=-1&page_size=100&page_index=1&ann_type=A&stock_list='+codes+'&begin_time='+y+'-01-01&end_time='+y+'-06-30&f_node=1&s_node=1'
  const result=await get(url)
  const found=new Set()
  for(const a of result.data.list){
    if(!a.title.includes(String(fiscal))||!/年(度)?报告/.test(a.title)||/半年|中期|季度|摘要|英文|取消|说明|意见|公告|提示/.test(a.title)||!/^AN\d+$/.test(a.art_code))continue
    const id=list.find(v=>v.slice(3)===a.codes[0]?.stock_code)
    if(!id||found.has(id))continue
    found.add(id)
    for(const c of targets(id))report(c,fiscal,a.title,'https://pdf.dfcfw.com/pdf/H2_'+a.art_code+'_1.pdf')
  }
})
await batch(hk,1,async ([id])=>{
  const hkId=targets(id)[0].hkId
  const y=fiscal+1
  const url='https://www1.hkexnews.hk/search/titleSearchServlet.do?sortDir=0&sortByOptions=DateTime&category=0&market=SEHK&stockId='+hkId+'&documentType=-1&fromDate='+y+'0101&toDate='+y+'1231&searchType=0&t1code=40000&t2Gcode=-2&t2code=-2&rowRange=200&lang=zh&title='
  const data=JSON.parse((await get(url)).result)
  const r=data.find(x=>x.STOCK_CODE.slice(0,5)===id.slice(3)&&x.LONG_TEXT.includes('[年報')&&/^\/listedco\/listconews\/sehk\/\d+\/\d+\/[\w-]+\.pdf$/i.test(x.FILE_LINK))
  if(r){
    const title=r.TITLE.replaceAll('&#x2f;','/')
    const normalized=title.replace(/[零〇一二三四五六七八九]/g,n=>String('零一二三四五六七八九'.indexOf(n==='〇'?'零':n)))
    const end=normalized.includes(String(y))||normalized.includes('/'+String(y).slice(2))
    for(const c of targets(id))report(c,end?y:fiscal,title,'https://www1.hkexnews.hk'+r.FILE_LINK)
  }
})
const tmp=new URL(path.href+'.tmp')
await writeFile(tmp,JSON.stringify(companies,null,2)+'\n')
await rename(tmp,path)
for(const key of ['web','report'])console.log(key,entries.filter(c=>c[key]).length,'待核验',entries.filter(c=>!c[key]).map(c=>c.issuer).join(' '))

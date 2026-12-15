import {readFile,writeFile,rename} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

export const codes = Object.fromEntries(`
283691 碳酸锂
2603 铜矿
2604 镍矿
2605 钴矿
2504 天然石墨
283324 硫酸镍
850760 锂离子蓄电池
2601 铁矿石
854143 光伏组件
854142 光伏电池片
280461 高纯硅
2709 石油
271111 液化天然气
2701 煤炭
7601 未锻轧铝
2606 铝土矿
281820 氧化铝
740311 精炼铜阴极
7410 铜箔
7408 铜线
740400 废铜
7602 废铝
8542 集成电路
853400 电路板
851713 智能手机
847130 笔记本电脑
870380 纯电动汽车
850231 风力发电机组
8504 变压器与变流器等
847950 工业机器人
1001 小麦
1005 玉米
1201 大豆
1006 大米
1205 油菜籽
1202 花生
1003 大麦
1004 燕麦
1507 豆油
1508 花生油
1514 菜籽油
2304 豆粕
230641 菜籽粕
090111 咖啡生豆
080810 苹果
5201 棉花
5205 棉纱
0203 猪肉
0201 鲜冷牛肉
0406 奶酪
040510 黄油
1101 面粉
110812 玉米淀粉
2203 啤酒
281410 合成氨
2501 盐及氯化钠
2503 硫磺
2510 磷矿石
310210 尿素
310420 氯化钾
2807 硫酸
281511 固体烧碱
283620 纯碱
290121 乙烯
290122 丙烯
3901 聚乙烯
390210 聚丙烯
390410 聚氯乙烯
4001 天然橡胶
4011 橡胶轮胎
2523 水泥
252210 石灰
252010 石膏
7005 浮法玻璃
4403 工业原木
4407 锯材
4703 化学木浆
481910 纸箱
2607 铅矿
2608 锌矿
2609 锡矿
2611 钨矿
2602 锰矿
253090 其他矿物
7201 生铁
7204 废钢
7208 热轧钢板
8482 轴承
850710 启动用铅酸电池
8501 电动机及发电机
8415 空调
8418 冰箱及制冷设备
8450 洗衣机
901831 注射器
900130 隐形眼镜
3004 零售药品
8802 航空器
8901 客货船舶
0303 冻鱼
0306 甲壳类水产品
0902 茶叶
1801 可可豆
1701 食糖
1511 棕榈油
5101 羊毛
4101 牛马生皮
7106 白银
7108 黄金
`.trim().split(/\r?\n/).map(r=>r.split(' ')))
const path=fileURLToPath(new URL('../data/trade.json',import.meta.url))
export const tradeURL=(hs,year)=>'https://comtradeapi.un.org/public/v1/preview/C/A/HS?period='+year+'&reporterCode=156&cmdCode='+hs+'&flowCode=M%2CX&partner2Code=0&customsCode=C00&motCode=0'
const now=()=>new Date().toISOString()
export async function readTrade(){
  try{return JSON.parse(await readFile(path,'utf8'))}
  catch(e){if(e.code==='ENOENT')return {items:{},errors:{}};throw e}
}
export function parseTrade(result,hs,year){
  if(!Array.isArray(result.data)||!result.data.length||result.data.length!==result.count||result.count>=500)throw Error('无数据或预览可能截断')
  const seen=new Set(),flows={M:[],X:[]}
  for(const r of result.data){
    const id=r.flowCode+'-'+r.partnerCode
    if(r.reporterCode!==156||r.cmdCode!==hs||r.refYear!==year||!['M','X'].includes(r.flowCode)||r.partner2Code!==0||r.motCode!==0||r.customsCode!=='C00'||!Number.isInteger(r.partnerCode)||seen.has(id)||!Number.isFinite(r.primaryValue)||r.primaryValue<0)throw Error('口径不匹配或伙伴重复')
    seen.add(id)
    flows[r.flowCode].push([r.partnerCode,r.primaryValue,r.netWgt>0?r.netWgt:null,r.isNetWgtEstimated?1:0])
  }
  for(const rows of Object.values(flows)){
    if(!rows.length)continue
    const total=rows.find(r=>r[0]===0)
    if(!total)throw Error('缺世界合计')
    const sum=rows.reduce((a,r)=>a+(r[0]===0?0:r[1]),0)
    if(Math.abs(total[1]-sum)>Math.max(50,total[1]*0.001))throw Error('伙伴金额合计不符')
    rows.sort((a,b)=>b[1]-a[1])
  }
  return {name:codes[hs],year,url:tradeURL(hs,year),flows}
}
export async function updateTrade(state,notify=()=>{},mode='due'){
  if(Date.parse(state.blockedUntil)>Date.now())return
  delete state.blockedUntil
  state.started=now()
  const keys=Object.keys(codes).sort((a,b)=>(state.items[a]?.checked||'').localeCompare(state.items[b]?.checked||''))
  const year=new Date().getUTCFullYear()-1
  let last=0,blocked=0
  for(const hs of keys){
    const old=state.items[hs]
    if(mode==='missing'&&old||mode==='due'&&old&&Date.now()-Date.parse(old.checked)<3599000)continue
    const wait=last+5000-Date.now()
    if(wait>0)await delay(wait)
    last=Date.now()
    try{
      const res=await fetch(tradeURL(hs,year),{signal:AbortSignal.timeout(22000)})
      if(res.status===429){
        const retry=Number(res.headers.get('retry-after'))||60
        state.blockedUntil=new Date(Date.now()+Math.max(60,retry)*1000).toISOString()
        if(++blocked>=2||retry>120){
          console.warn('Comtrade 暂停，等候下轮')
          await persistTrade(state)
          break
        }
        await delay(Math.max(60,retry)*1000)
        delete state.blockedUntil
        continue
      }
      if(!res.ok)throw Error('HTTP '+res.status)
      const item=parseTrade(await res.json(),hs,year)
      state.items[hs]={...item,checked:now()}
      delete state.errors[hs]
    }catch(e){
      state.errors[hs]={checked:now(),error:e.message.slice(0,100)}
      console.warn(hs,e.message)
    }
    state.checked=now()
    await persistTrade(state)
    notify()
  }
  console.log('Comtrade',Object.keys(state.items).length,'/',keys.length,'异常',Object.keys(state.errors).length)
}
async function persistTrade(state){
  const tmp=path+'.'+process.pid+'.tmp'
  await writeFile(tmp,JSON.stringify(state))
  for(let i=0;;i++){
    try{await rename(tmp,path);return}
    catch(e){if(!['EPERM','EBUSY','EACCES'].includes(e.code)||i>=5)throw e;await delay(100*2**i)}
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  await updateTrade(await readTrade(),()=>{},process.argv[2])
}

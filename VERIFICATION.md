# 行业路径与企业核验

## 本次发布的范围

2026 年 12 月 15 日按北京时间核验。网站的小时任务更新供需和贸易快照，企业档案、行业用途和行情映射独立维护。

| 项目 | 结果 | 解释 |
| --- | --- | --- |
| 行业小类 | 1,382 | 按国家统计局分类顺序逐项分配一种投入，涵盖 230 种材料、设备或服务。180 个小类另有关联重点图谱 |
| 企业、品牌与机构 | 449 | 同一发行人可涉及多个图谱名称。368 个名称关联上市证券或场外证券 |
| 网站 | 439 | 335 个档案本轮读到页面标题，104 个响应异常、受限或待确认，10 个未收录网址。计入已标注的专题站与历史网址 |
| 年度披露 | 396 | 342 个档案读到 PDF 文件头，20 个读到网页标题，34 个访问受限、连接异常或未得到明确页面。53 个缺失 |
| 证券 | 410 | 按市场与代码去重。不同上市地和存托凭证分开处理 |
| 同花顺 | 374 | 另外 36 个组合未能定位到同一市场的对应个股页 |
| MSN | 406 | 未匹配 BJ:920185、HK:00300、TPEX:6488、TADAWUL:2222 |

在[企业档案](https://crayon112.github.io/chain-scope/#companies)中选择“同花顺未匹配”或“MSN 未匹配”。每个结果可查看市场、代码和来源，按筛选导出的 CSV 每个档案内每个代码一行。官网和年报按名称记录，多个品牌可能共享一个网址或集团年报。访问检查只描述本次网络结果，不能证明网站归属、财务数据准确性或报告是否为最新版。年度披露还包含一份政府信息公开年报和一份部门决算。

## 证据与边界

- 行业归属和产品名称来自[国家统计局分类注释](https://www.stats.gov.cn/sj/tjbz/gmjjhyfl/202302/t20230213_1902780.html)。上游选取同一张图内连续的材料路径。虚线框中的行业用途和下游属于编辑判断。采购公告单列并保留预算、招标、中标等阶段。
- A 股简称与代码参考[巨潮资讯证券名录](https://www.cninfo.com.cn/new/data/szse_stock.json)，港股交叉查阅[港交所](https://www1.hkexnews.hk/ncms/script/eds/activestock_sehk_c.json)和[巨潮港股名录](https://www.cninfo.com.cn/new/data/hke_stock.json)。美股核对 [Nasdaq 上市名录](https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt)和[其他交易所名录](https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt)。其余市场逐项保存交易所、发行人或证券资料来源。境外常用译名在 [markets.json](scripts/markets.json) 中复核。
- [卡夫亨氏转板公告](https://ir.kraftheinzcompany.com/news/kraft-heinz-to-transfer-stock-exchange-listing-to-nyse/0f3f933b-8f7f-4c91-a860-0cb6457f9d6f)与美股名录一致，保留 KHC，改列纽交所。[中国出版 2025 年报第 25 页](https://static.cninfo.com.cn/finalpage/2026-04-25/1225192334.PDF#page=25)列人民文学出版社为子公司，601949 归属母公司。历史名称、品牌和子公司以档案备注为准。
- 同花顺检查页面标题中的简称、代码和对应市场入口。遇到行情首页、同码异市或同名异股时不发布该链接。MSN 通过公开行情搜索选择对应交易所与证券，检查跳转后页面标题及独立标识。仅返回成功响应、未定位证券的页面不会显示为个股链接。缺失仅表示本轮未能确认。
- [核验快照](data/audit.json)按市场及代码保存依据、实际页面名称、链接或缺口原因，按网址保存文档检查日期和响应状态。报价、财报全文、浏览器会话和本机缓存均不随快照发布。

## 复查方式

在项目根目录运行。抓取需要网络，浏览器检查需要本机 Chrome。遇到访问控制或限流时保留缺口。

1. 用 openpyxl 读取[分类工作簿](https://www.stats.gov.cn/sj/tjbz/gmjjhyfl/202302/P020230213403084213497.xlsx)，执行 `python scripts/classification.py .cache/gb.xlsx`。按小类顺序核对 `scripts/paths.txt` 中的示例投入、用途及下游，再执行 `node scripts/paths.mjs`。四位代码可覆盖三位中类规则。
2. 运行 `node --use-system-ca scripts/audit.mjs --directories` 下载证券名录。逐项复核新主体和境外译名后，再刷新下列检查结果。
3. 分别运行 `node --use-system-ca scripts/check-links.mjs web all`、`node --use-system-ca scripts/check-links.mjs report all` 和 `node --use-system-ca scripts/check-links.mjs ths all`。省略 all 只补查缓存以外的地址。`node scripts/check-sites.mjs` 通过浏览器复查无法判读的网站。
4. 用 `node scripts/check-msn.mjs` 检查 MSN。可传市场及代码正则表达式缩小范围，设置环境变量 `BY_NAME=1` 可按企业名重试。2 和 3 分别尝试选定的外文名和代码别名，最终仍需匹配原交易所和代码。复查已确认项时先归档旧的本地检查缓存。
5. 用 `node scripts/audit.mjs` 汇总新快照。检查新增缺口和名称变化后执行 `npm test`、`npm run build`。本地服务运行时可执行 `node tests/browser.mjs` 和 `node tests/hub.mjs` 验证交互。

import {cp,readFile,writeFile,mkdir} from 'node:fs/promises'
process.env.BUILD_PAGES='1'
const {staticFiles}=await import('../server.mjs')
await cp('public','dist',{recursive:true})
await mkdir('dist/api',{recursive:true})
for(const [key,data] of await staticFiles())await writeFile('dist/'+key,data)
const page=await readFile('public/index.html','utf8')
await writeFile('dist/index.html',page.replace('<html ','<html data-pages '))
await writeFile('dist/.nojekyll','')
console.log('Built Pages site in dist/')

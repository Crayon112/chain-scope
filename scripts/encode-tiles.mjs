// Re-encode the two original atlases for the web using Chrome's built-in WebP encoder.
import {chromium} from 'playwright-core'
import {readFile,writeFile} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage()
  for(const atlas of ['materials','industries']){
    const name='public/assets/'+atlas
    const original=await readFile(name+'.png')
    const encoded=await page.evaluate(async base64=>{
      const img=new Image()
      img.src='data:image/png;base64,'+base64
      await img.decode()
      const canvas=document.createElement('canvas')
      canvas.width=img.naturalWidth
      canvas.height=img.naturalHeight
      canvas.getContext('2d').drawImage(img,0,0)
      const result=canvas.toDataURL('image/webp',0.83)
      if(!result.startsWith('data:image/webp;'))throw Error('WebP not available')
      return result.split(',')[1]
    },original.toString('base64'))
    const bytes=Buffer.from(encoded,'base64')
    console.log(atlas,original.length,'->',bytes.length)
    await writeFile(name+'.webp',bytes)
  }
}finally{await browser.close()}

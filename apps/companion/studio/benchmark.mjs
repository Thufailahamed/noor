/* global console,window,document */
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
 const page=await browser.newPage({viewport:{width:375,height:340},deviceScaleFactor:2})
 await page.addInitScript(()=>{window.events=[];window.ReactNativeWebView={postMessage:s=>window.events.push(s)}})
 await page.goto(pathToFileURL('preview.html').href)
 await page.waitForFunction(()=>window.events.includes('ready'))
 const renderer=await page.evaluate(()=>{
   const ctx=document.querySelector('canvas').getContext('webgl2')
   const ext=ctx.getExtension('WEBGL_debug_renderer_info')
   return ext?ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL):ctx.getParameter(ctx.RENDERER)
 })
 console.log(renderer)
 for(const low of [false,true]){
   await page.evaluate(v=>{window.events=[];window.configure({stats:true,low:v})},low)
   await page.waitForFunction(()=>window.events.filter(s=>s.startsWith('fps:')).length>=4)
   console.log(low?'Low':'Auto',await page.evaluate(()=>window.events))
 }
}finally{await browser.close()}

// Headless layout / interaction smoke check using the local Edge installation.
// No npm dependency: speaks CDP over the built-in WebSocket client.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT=9223;
const BASE='http://127.0.0.1:4173';
const OUT=path.join(process.cwd(),'.workbuddy','preview');
fs.mkdirSync(OUT,{recursive:true});
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'rusong-edge-'));
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-sandbox','--no-first-run','--no-default-browser-check',
 `--remote-debugging-port=${PORT}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore',windowsHide:true});

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function targets(){for(let i=0;i<60;i++){try{const response=await fetch(`http://127.0.0.1:${PORT}/json`);if(response.ok)return response.json();}catch{}await sleep(250);}throw new Error('Edge debugging port did not open');}
let ws,pending=new Map(),seq=0,exceptions=[],consoleErrors=[];
function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});}
const evaluate=async expression=>{
 const response=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(response.exceptionDetails)throw new Error(response.exceptionDetails.text+' '+(response.exceptionDetails.exception?.description||''));
 return response.result.value;
};
const key=async(keyName,code,vk)=>{
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:keyName,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:keyName,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
};
const shot=async name=>{
 const {data}=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
 fs.writeFileSync(path.join(OUT,name+'.png'),Buffer.from(data,'base64'));
};
async function navigate(url){
 await send('Page.navigate',{url:BASE+url});
 for(let i=0;i<40;i++){try{if(await evaluate('document.readyState')==='complete'&&await evaluate('!!window.STORY'))break;}catch{}await sleep(150);}
 await sleep(250);
}
async function viewport(width,height,mobile){await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});}
const summary=[];
try{
 const list=await targets();
 const page=list.find(item=>item.type==='page');
 if(!page)throw new Error('No page target');
 ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=()=>reject(new Error('WebSocket failed'));});
 ws.onmessage=event=>{
  const message=JSON.parse(event.data);
  if(message.id&&pending.has(message.id)){const {resolve,reject}=pending.get(message.id);pending.delete(message.id);message.error?reject(new Error(message.error.message)):resolve(message.result);}
  if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);
  if(message.method==='Log.entryAdded'&&message.params.entry.level==='error')consoleErrors.push(message.params.entry.text+' @ '+(message.params.entry.url||'no-url'));
 };
 await send('Page.enable');await send('Runtime.enable');await send('Log.enable');

 // Baseline: chapter one still has working narration controls.
 await viewport(1440,900,false);await navigate('/index.html');
 const ch01=await evaluate(`(()=>({narrateDisabled:document.getElementById('narrate').disabled,groups:document.querySelectorAll('#scene-rail .chapter-group').length,others:document.querySelectorAll('#scene-rail .chapter-other').length}))()`);
 if(ch01.narrateDisabled)throw new Error('ch01 narration control was disabled by the shared script');

 for(const id of ['ch03','ch09','ch10','ch31','ch62','ch89']){
  await viewport(1440,900,false);await navigate(`/chapters/${id}/index.html`);
  const intro=await evaluate(`(()=>{const de=document.documentElement;return {title:document.title,narrationDisabled:document.getElementById('narrate').disabled,narrateLabel:document.getElementById('narrate').textContent.trim(),duration:document.getElementById('duration').textContent,groups:document.querySelectorAll('#scene-rail .chapter-group').length,others:document.querySelectorAll('#scene-rail .chapter-other').length,scenes:document.querySelectorAll('#scene-rail .chapter-scenes button').length,overflow:de.scrollWidth-de.clientWidth}})()`);
  await shot(`${id}-desktop-intro`);
  if(!intro.narrationDisabled)throw new Error(`${id}: narration control is not disabled`);
  if(intro.overflow>0)throw new Error(`${id}: desktop intro has horizontal overflow ${intro.overflow}px`);
  await evaluate(`document.getElementById('begin').click()`);
  await sleep(200);
  const reading=await evaluate(`(()=>{const de=document.documentElement,inspect=document.getElementById('inspect');return {paragraphs:document.querySelectorAll('#passage p').length,anchorTag:inspect.parentElement.tagName,anchorText:inspect.textContent.trim(),prevDisabled:document.getElementById('prev').disabled,pageCounter:document.getElementById('page-counter').textContent,beatCounter:document.getElementById('beat-counter').textContent,overflow:de.scrollWidth-de.clientWidth,readerVisible:!document.getElementById('reader').hidden}})()`);
  await shot(`${id}-desktop-reading`);
  // Keyboard: arrow paging, Space behaviour without narration, Escape to close, Tab focus.
  await evaluate(`document.getElementById('passage').focus()`);
  const beforeKey=await evaluate(`document.getElementById('page-counter').textContent`);
  await key('ArrowRight','ArrowRight',39);
  const afterKey=await evaluate(`document.getElementById('page-counter').textContent`);
  if(beforeKey===afterKey)throw new Error(`${id}: ArrowRight did not advance the beat`);
  await key(' ','Space',32);
  const toast=await evaluate(`document.getElementById('toast').textContent`);
  if(!toast.includes('暂无旁白'))throw new Error(`${id}: Space did not explain the missing narration`);
  await evaluate(`document.getElementById('inspect').click()`);
  await key('Escape','Escape',27);
  const escaped=await evaluate(`!document.getElementById('detail-dialog').open`);
  if(!escaped)throw new Error(`${id}: Escape did not close the detail dialog`);
  await key('Tab','Tab',9);
  const focus=await evaluate(`(()=>({tag:document.activeElement.tagName,id:document.activeElement.id,outline:getComputedStyle(document.activeElement).outlineWidth}))()`);
  if(focus.tag==='BODY')throw new Error(`${id}: Tab did not move focus`);
  await evaluate(`document.querySelector('#scene-rail [data-scene-index="0"]').click()`);
  if(reading.anchorTag!=='P')throw new Error(`${id}: interaction link is not beside a paragraph`);
  if(!reading.prevDisabled)throw new Error(`${id}: previous button should be disabled on the first beat`);
  if(reading.overflow>0)throw new Error(`${id}: desktop reader has horizontal overflow ${reading.overflow}px`);
  await evaluate(`document.getElementById('inspect').click()`);
  const dialog=await evaluate(`(()=>({open:document.getElementById('detail-dialog').open,title:document.getElementById('detail-title').textContent,body:document.getElementById('detail-body').childElementCount}))()`);
  await shot(`${id}-desktop-detail`);
  if(!dialog.open)throw new Error(`${id}: detail dialog did not open`);
  // Exercise the reusable interaction widgets in a scene that offers one.
  await evaluate(`document.getElementById('detail-dialog').close()`);
  let widget='read-only';
  const widgetScene={ch03:6,ch09:1}[id];
  if(widgetScene!==undefined){
   await evaluate(`document.querySelector('#scene-rail [data-scene-index="${widgetScene}"]').click()`);
   await evaluate(`document.getElementById('inspect').click()`);
   widget=await evaluate(`(()=>{const b=document.getElementById('tally-button');if(b){b.click();return 'tally: '+document.getElementById('tally-result').textContent;}const c=document.querySelector('#detail-body [data-answer]');if(c){c.click();return 'choice: '+document.getElementById('choice-result').textContent;}throw new Error('widget markup missing')})()`);
   await shot(`${id}-desktop-widget`);
   await evaluate(`document.getElementById('detail-dialog').close()`);
  }
  await evaluate(`document.getElementById('directory').click()`);
  const directory=await evaluate(`(()=>({open:document.getElementById('scene-dialog').open,planned:[...document.querySelectorAll('#scene-list .chapter-other')].filter(x=>x.textContent.includes('待开放')).length,links:document.querySelectorAll('#scene-list a.chapter-other').length}))()`);
  await shot(`${id}-desktop-directory`);
  await evaluate(`document.getElementById('scene-dialog').close()`);
  await evaluate(`document.getElementById('next').click()`);
  const second=await evaluate(`document.getElementById('page-counter').textContent`);
  // Jump to the chapter ending by pressing next until the reader closes.
  const ending=await evaluate(`(()=>{for(let i=0;i<80&&document.getElementById('reader').hidden===false;i++)document.getElementById('next').click();return {hidden:document.getElementById('reader').hidden,endingVisible:!document.getElementById('ending').hidden}})()`);
  await shot(`${id}-desktop-ending`);
  if(!ending.endingVisible)throw new Error(`${id}: ending did not appear`);

  await viewport(390,844,true);await sleep(350);
  const mobile=await evaluate(`(()=>{const de=document.documentElement;return {overflow:de.scrollWidth-de.clientWidth,restartReachable:!!document.getElementById('restart').offsetParent}})()`);
  await shot(`${id}-mobile-ending`);
  await evaluate(`document.getElementById('restart').click()`);await sleep(200);
  const mobileReading=await evaluate(`(()=>{const de=document.documentElement;return {overflow:de.scrollWidth-de.clientWidth,nextHeight:document.getElementById('next').getBoundingClientRect().height,inspectHeight:document.getElementById('inspect').getBoundingClientRect().height}})()`);
  await shot(`${id}-mobile-reading`);
  if(mobile.overflow>0||mobileReading.overflow>0)throw new Error(`${id}: mobile horizontal overflow`);
  summary.push({id,desktop:intro,reading,dialog,widget,directory,second,mobile,mobileReading});
  console.log(`PASS ${id}: desktop + 390px mobile, ${reading.paragraphs} first-beat paragraphs, interaction '${widget}', directory ${directory.links} links / ${directory.planned} planned, ending reached, no overflow.`);
 }
 console.log(JSON.stringify({baseline:ch01,chapters:summary,jsExceptions:exceptions,consoleErrors:consoleErrors.slice(0,8)},null,2));
 if(exceptions.length)throw new Error(`${exceptions.length} JavaScript exceptions in the browser`);
}finally{
 try{ws?.close();}catch{}
 edge.kill();
}

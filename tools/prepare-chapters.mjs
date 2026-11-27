// Unified chapter generator for chapters 03–30.
// Usage:
//   node tools/prepare-chapters.mjs
//   node tools/prepare-chapters.mjs --narration-manifest   (also writes narration manifests; no WAV is produced)
// The generator never touches chapter-one.txt, story.js, chapters/ch01 or ch02.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {CHAPTERS} from './chapter-config.mjs';
import {PILOT_CHAPTERS} from './chapter-config-11-30.mjs';
import {PILOT_31_89_CHAPTERS} from './chapter-config-31-89.mjs';

const root=process.cwd();
const template=fs.readFileSync(path.join(root,'tools/chapter-template.html'),'utf8');
const writeManifest=process.argv.includes('--narration-manifest');
const cn=['零','一','二','三','四','五','六','七','八','九','十'];
const h1={
 ch03:'与宋人的<br><em>第一次亲密接触</em>',
 ch04:'一枪，<br><em>豹毙</em>',
 ch05:'清河村，<br><em>开杀</em>',
 ch06:'清河村<br><em>大恩人</em>',
 ch07:'质朴的<br><em>清河村</em>',
 ch08:'这小娘子<br><em>好狠</em>',
 ch09:'落户<br><em>大宋</em>',
 ch10:'<em>素衣观音</em>'
};
const skies=[
 ['#637873','#182b2b'],['#5c7476','#16292c'],['#6b7466','#1d2b25'],
 ['#6c6f73','#20282c'],['#637a72','#172b26'],['#707365','#222a22'],
 ['#5f727d','#152630'],['#6a6f7c','#1b2430']
];
const smallCount=n=>cn[n];
const numberLabel=n=>n<=10?cn[n]:n<20?'十'+cn[n-10]:cn[Math.floor(n/10)]+'十'+(n%10?cn[n%10]:'');

// Split a scene into beats at paragraph boundaries, keeping every beat close to
// 180–260 characters. A dynamic program minimises the deviation from the target.
function splitBeats(paragraphs){
 const n=paragraphs.length,prefix=[0];
 for(const text of paragraphs)prefix.push(prefix.at(-1)+text.length);
 const total=prefix[n];
 const k=Math.max(1,Math.min(n,Math.round(total/225)));
 const target=total/k;
 const dp=Array.from({length:k+1},()=>new Array(n+1).fill(Infinity));
 const cut=Array.from({length:k+1},()=>new Array(n+1).fill(-1));
 dp[0][0]=0;
 for(let j=1;j<=k;j++)for(let i=j;i<=n;i++)for(let t=j-1;t<i;t++){
  if(!Number.isFinite(dp[j-1][t]))continue;
  const length=prefix[i]-prefix[t];
  const cost=dp[j-1][t]+(length-target)**2+(length<110&&i-t>1?6000:0);
  if(cost<dp[j][i]){dp[j][i]=cost;cut[j][i]=t;}
 }
 assert.ok(Number.isFinite(dp[k][n]),'No valid beat split');
 const chunks=[];let end=n;
 for(let j=k;j>=1;j--){const start=cut[j][end];chunks.push(paragraphs.slice(start,end));end=start;}
 return chunks.reverse();
}

function bestAnchor(paragraphs,keywords){
 for(const word of keywords){
  const index=paragraphs.findIndex(text=>text.includes(word));
  if(index>=0)return {paragraph:index,hit:true,word};
 }
 // No keyword in this beat: attach to the most substantial narrative paragraph
 // of this beat, never to a paragraph from another beat, and never to a label
 // that reveals later events.
 let longest=0;
 for(let i=1;i<paragraphs.length;i++)if(paragraphs[i].length>paragraphs[longest].length)longest=i;
 return {paragraph:longest,hit:false,word:null};
}

const review=[];
for(const config of [...CHAPTERS,...PILOT_CHAPTERS,...PILOT_31_89_CHAPTERS]){
 const source=fs.readdirSync(path.join(root,'txt')).find(name=>name.startsWith(config.source+'_'));
 assert.ok(source,`Missing source for ${config.id}`);
 let raw;
 try{raw=new TextDecoder('gb18030',{fatal:true}).decode(fs.readFileSync(path.join(root,'txt',source)));}
 catch{throw new Error(`Encoding check failed for ${source}`);}
 assert.ok(!raw.includes('\uFFFD'),`Replacement character in ${source}`);
 const paragraphs=raw.split(/[\r\n]+/).map(text=>text.trim()).filter(Boolean).slice(1);
 let after=-1;
 const starts=config.scenes.map(scene=>{
  after=paragraphs.findIndex((text,index)=>index>after&&text.startsWith(scene.start));
  return after;
 });
 starts.forEach((index,i)=>assert.ok(index>=0,`Scene boundary missing: ${config.id} / ${config.scenes[i].title}`));
 assert.equal(starts[0],0,`${config.id} first scene must start at the first paragraph`);
 starts.forEach((index,i)=>{if(i)assert.ok(index>starts[i-1],`${config.id} scene boundaries out of order`);});
 assert.ok(config.scenes.length<=8,`${config.id} exceeds the eight-score soundtrack`);

 const pages=[];
 const scenes=config.scenes.map((scene,sceneIndex)=>{
  const content=paragraphs.slice(starts[sceneIndex],starts[sceneIndex+1]??paragraphs.length);
  const chunks=splitBeats(content);
  const first=pages.length;
  chunks.forEach((beat,partIndex)=>{
   const finalPart=partIndex===chunks.length-1;
   const anchor=config.noteAtSceneEnd&&finalPart?{paragraph:beat.length-1,hit:false,word:null}:bestAnchor(beat,scene.keywords);
   review.push({chapter:config.id,scene:sceneIndex+1,part:partIndex+1,length:beat.join('').length,
    anchor:anchor.paragraph,hit:anchor.hit,keyword:anchor.word,
    text:beat[anchor.paragraph].slice(0,44)});
   pages.push({
    scene:sceneIndex,paragraphs:beat,audio:'',part:partIndex+1,parts:chunks.length,
    interaction:config.noteAtSceneEnd&&!finalPart
     ?{paragraph:anchor.paragraph,label:'留意这段原文',type:'passage'}
     :{paragraph:anchor.paragraph,label:scene.action}
   });
  });
  return {title:scene.title,en:scene.en,theme:scene.theme,location:scene.location,
   action:scene.action,first,count:chunks.length};
 });

 const story={chapter:{id:config.id,title:config.title,narration:false},scenes,pages};
 assert.equal(pages.flatMap(page=>page.paragraphs).join('\n'),paragraphs.join('\n'),`Text integrity failure in ${config.id}`);
 pages.forEach(page=>assert.ok(page.interaction.paragraph>=0&&page.interaction.paragraph<page.paragraphs.length));
 assert.equal(scenes.at(-1).first+scenes.at(-1).count,pages.length);

 const details=config.scenes.map(scene=>{
  const html=scene.type==='tally'?scene.tallyHtml:scene.type==='choice'?scene.choiceHtml:scene.html;
  assert.ok(html&&html.startsWith('<'),`Missing reviewed HTML for ${config.id} / ${scene.title}`);
  return [scene.detail,html,...(scene.type?[scene.type]:[])];
 });

 const dir=path.join(root,'chapters',config.id);
 fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,'story.js'),'window.STORY='+JSON.stringify(story)+';\n');
 fs.writeFileSync(path.join(dir,'interactions.js'),'window.INTERACTIONS='+JSON.stringify(details,null,1)+';\n');

 const values={
  NUM2:String(config.num).padStart(2,'0'),CHAPTER_ID:config.id,TITLE:config.title,
  CN_NUM:`第${numberLabel(config.num)}章`,EDITION:config.tagline,H1:h1[config.id]??config.title,
  INTRO_LINE:config.introLine,INTRO_SUB:config.introSub,BEGIN:config.begin,
  SCENE_COUNT:smallCount(config.scenes.length),FIRST_EN:config.scenes[0].en,
  END_QUOTE:config.endingQuote,END_L1:config.endingLine1,
  NEXT_LINE:config.nextOpen?`下一章 · ${config.nextTitle}`:`下一章 · ${config.nextTitle} · 尚未开放`,
  END_HINT:config.nextOpen?`第${numberLabel(config.num)}章完 · 下一章已开放`:`第${numberLabel(config.num)}章完 · 下一章尚未开放`,
  RESTART:config.restart,SKY_TOP:skies[(config.num-3)%skies.length][0],
  SKY_BOTTOM:skies[(config.num-3)%skies.length][1]
 };
 const html=template.replace(/\{\{(\w+)\}\}/g,(match,key)=>{
  assert.ok(key in values,`Unknown template key ${key}`);
  return values[key];
 });
 assert.ok(!html.includes('{{'),`Unfilled placeholder in ${config.id}`);
 fs.writeFileSync(path.join(dir,'index.html'),html);

 if(writeManifest){
  fs.writeFileSync(path.join(root,'tools',`narration-${config.id}.json`),
   JSON.stringify(pages.map((page,index)=>({file:`chapters/${config.id}/assets/voice-${String(index).padStart(2,'0')}.wav`,text:page.paragraphs.join('\n')})),null,2));
 }
 const lengths=pages.map(page=>page.paragraphs.join('').length);
 console.log(`${config.id} ${config.title}: ${paragraphs.length} paragraphs / ${paragraphs.join('').length} chars -> ${scenes.length} scenes, ${pages.length} beats (${Math.min(...lengths)}–${Math.max(...lengths)} chars).`);
}
fs.writeFileSync(path.join(root,'tools','anchor-review.json'),JSON.stringify(review,null,2));
console.log(`Anchor review: ${review.length} beats recorded in tools/anchor-review.json.`);
if(writeManifest)console.log('Narration manifests written; no WAV files were generated.');

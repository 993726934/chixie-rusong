// Progression regression checks across every shipped chapter.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const context={window:{}};vm.createContext(context);
for(const file of ['chronicle-data.js','chronicle-core.js'])vm.runInContext(fs.readFileSync(file,'utf8'),context);
const storyFiles=['story.js',...fs.readdirSync('chapters').filter(name=>/^ch\d+$/.test(name)).sort().map(name=>path.join('chapters',name,'story.js'))];
const stories=storyFiles.map(file=>{const chapterContext={window:{}};vm.createContext(chapterContext);vm.runInContext(fs.readFileSync(file,'utf8'),chapterContext);return chapterContext.window.STORY;});
const {CHRONICLE_DATA:data,ChronicleCore:core}=context.window;
const ids=[...data.places,...data.achievements,...data.characters,...data.relationships].map(i=>i.id);assert.equal(new Set(ids).size,ids.length);
const castIds=new Set(data.characters.map(item=>item.id));
for(const edge of data.relationships){assert.ok(castIds.has(edge.from)&&castIds.has(edge.to)&&edge.from!==edge.to);}
assert.equal(new Set(data.triggers.map(t=>t.id)).size,data.triggers.length);
for(const t of data.triggers){
 assert.ok(t.chapter&&t.anchor&&t.source);t.unlocks.forEach(id=>assert.ok(ids.includes(id)));
 const story=stories.find(item=>item.chapter.id===t.chapter);
 assert.ok(story,`${t.id}: chapter ${t.chapter} is not published`);
 assert.equal(story.pages.flatMap(p=>p.paragraphs).filter(p=>p===t.anchor).length,1,`${t.id}: anchor is not a unique full paragraph`);
}
for(const route of data.routes)route.forEach(id=>assert.ok(data.places.some(p=>p.id===id)));
const engine=core.create(data,null);assert.equal(engine.snapshot().records.length,0);
assert.equal(engine.encounter('ch02',data.triggers[0].anchor).length,0,'wrong chapter must not trigger');
assert.equal(engine.encounter('ch01','军车是斜着倒扣在山谷里的。提到手榴弹、进士。').length,0,'keyword mentions must not trigger');
assert.equal(engine.encounter('ch01',data.triggers[0].anchor).length,1);
assert.ok(engine.has('place-valley'));assert.equal(engine.encounter('ch01',data.triggers[0].anchor).length,0,'re-reading is idempotent');
assert.ok(core.create(data,engine.snapshot()).has('place-valley'));
assert.equal(core.create(data,{version:1,records:[{id:'tech-grenade',event:'ch01-valley-contact'}]}).has('tech-grenade'),false);
assert.equal(core.create(data,{version:99,records:engine.snapshot().records}).snapshot().records.length,0);
assert.equal(core.create(data,{version:1,records:[null,5,'bad']}).snapshot().records.length,0);
// Synthetic future chapter checks: separate characters, no retroactive grants when jumping.
const future={...data,triggers:[...data.triggers,{id:'lin-appointed',chapter:'volume02-ch05',anchor:'林昭正式受任。',unlocks:['career-lin-jinglue'],source:'测试章'},{id:'wang-appointed',chapter:'volume02-ch06',anchor:'王浩川正式受任。',unlocks:['career-wang-tongpan'],source:'测试章'},{id:'technology-ready',chapter:'volume02-ch07',anchor:'首次试飞完成。',unlocks:['tech-balloon'],source:'测试章'}]};
const next=core.create(future,null);next.encounter('volume02-ch06','王浩川正式受任。');assert.ok(next.has('career-wang-tongpan'));assert.ok(!next.has('career-lin-jinglue'));assert.ok(!next.has('place-valley'));next.encounter('volume02-ch07','首次试飞完成。');assert.ok(next.has('tech-balloon'));assert.equal(next.snapshot().records.length,2);
console.log('PASS: fog at start, exact chapter/paragraph triggers, no mention-based awards, repeat safety, persistence, malformed saves, character isolation and future technology unlocks.');

const cast=core.create(data,null);
const event=id=>data.triggers.find(item=>item.id===id).anchor;
cast.encounter('ch01','“先找人。马振邦和陈素还没出来。”');
assert.ok(!cast.has('person-ma')&&!cast.has('person-chen'),'mentioned characters remain hidden');
cast.encounter('ch01',event('ch01-chen-lin'));
assert.equal(cast.visibleRelationships().length,0,'a relationship stays hidden until both characters appear');
cast.encounter('ch01',event('ch01-chen-appears'));
assert.equal(cast.visibleRelationships().length,0);
cast.encounter('ch01',event('ch01-lin-appears'));
assert.equal(cast.visibleRelationships()[0].id,'relation-chen-lin');
const complete=core.create(data,null);
for(const page of stories[0].pages)for(const paragraph of page.paragraphs)complete.encounter('ch01',paragraph);
assert.equal(data.characters.filter(item=>complete.has(item.id)).length,5);
assert.equal(core.create(data,complete.snapshot()).visibleRelationships().length,4);
for(const page of stories[1].pages)for(const paragraph of page.paragraphs)complete.encounter('ch02',paragraph);
assert.equal(complete.visibleRelationships().length,5);
assert.ok(core.create(data,engine.snapshot()).has('place-valley'),'previous saves remain readable');
console.log('PASS: five first appearances, five relationships across two chapters, no early identities, and graph restoration.');

// Chapters 03–10: places, new cast and relations unlock; no technology or
// career achievement is granted for plans, proposals or modern equipment.
const later=stories.filter(story=>/^ch(0[3-9]|10)$/.test(story.chapter.id));
assert.equal(later.length,8,'chapters 03–10 must all be present');
const journey=core.create(data,null);
for(const story of later)for(const page of story.pages)for(const paragraph of page.paragraphs)journey.encounter(story.chapter.id,paragraph);
for(const id of ['place-qinghe-village','place-longcheng'])assert.ok(journey.has(id),`${id} should unlock from the first mention`);
for(const id of ['place-qinghe-county','place-yaojia','place-linhe','place-capital'])assert.ok(!journey.has(id),`${id} must stay in fog`);
for(const item of data.achievements)assert.ok(!journey.has(item.id),`${item.id} must not unlock from discussion or intention`);
for(const id of ['person-xu-qinghe','person-xu-sanhuai','person-lier','person-zhou-houde','person-qiaoniang'])assert.ok(journey.has(id),`${id} should appear from a full paragraph`);
for(const id of ['relation-xu-qinghe','relation-xu-lier','relation-qinghe-chen','relation-xie-qiaoniang'])assert.ok(journey.has(id),`${id} should unlock`);
// A reader who has also finished chapters 01–02 sees every known edge; the
// save restores the same graph after a refresh.
const full=core.create(data,complete.snapshot());
for(const story of later)for(const page of story.pages)for(const paragraph of page.paragraphs)full.encounter(story.chapter.id,paragraph);
const firstTenEdges=data.triggers.filter(t=>Number(t.chapter.slice(2))<=10).flatMap(t=>t.unlocks).filter(id=>id.startsWith('relation-'));
assert.equal(full.visibleRelationships().length,firstTenEdges.length,'chapters 01–10 show only their own relationships');
assert.equal(core.create(data,full.snapshot()).visibleRelationships().length,firstTenEdges.length,'graph restores after refresh');
// Jumping straight into chapter 10 must not retroactively grant earlier places,
// and a relationship stays hidden until both characters are known.
const jump=core.create(data,null);
const last=later.find(story=>story.chapter.id==='ch10');
for(const page of last.pages)for(const paragraph of page.paragraphs)jump.encounter('ch10',paragraph);
assert.ok(!jump.has('place-qinghe-village'),'jump reading must not grant skipped places');
assert.ok(jump.has('relation-xie-qiaoniang'));
assert.ok(!jump.visibleRelationships().some(edge=>edge.id==='relation-xie-qiaoniang'),'both profiles are required before a line appears');
console.log('PASS: chapters 03–10 unlock two places, five profiles and four relations; no premature technology/career awards, no jump-reading grants, save compatible.');

const pilot=stories.filter(story=>Number(story.chapter.id.slice(2))>=11&&Number(story.chapter.id.slice(2))<=30);
assert.equal(pilot.length,20);
for(const story of pilot){
 for(const page of story.pages)for(const paragraph of page.paragraphs)full.encounter(story.chapter.id,paragraph);
 if(story.chapter.id==='ch12')assert.ok(!full.has('tech-hand-crossbow'),'a pledge is not an artifact');
 if(story.chapter.id==='ch19')assert.ok(!full.has('place-qingshui'),'a planned stop is not an arrival');
 if(story.chapter.id==='ch26')assert.ok(!full.has('career-lin-shetou'),'the earlier verbal acceptance remains unconfirmed');
}
for(const id of ['place-shijia','place-yaojia','place-qingshui','place-qinzhou','person-qin-hongying','tech-hand-crossbow','career-lin-shetou']){
 assert.ok(full.has(id),id+' should unlock in the pilot');
}
assert.ok(!full.has('place-qinghe-county'),'清水县 and 清河县 remain distinct');
const graphThrough30=data.triggers.filter(t=>Number(t.chapter.slice(2))<=30).flatMap(t=>t.unlocks).filter(id=>id.startsWith('relation-'));
assert.equal(full.visibleRelationships().length,graphThrough30.length);
assert.equal(core.create(data,full.snapshot()).visibleRelationships().length,graphThrough30.length);
console.log('PASS: chapters 11–30 verify arrival, identity, artifact and role milestones and restore the expanded graph.');

// Chapters 31–89 extend the story and graph; exact full-paragraph anchors
// remain the only route to these first appearances and verified milestones.
const continuation=stories.filter(story=>{
 const num=Number(story.chapter.id.slice(2));return num>=31&&num<=89;
});
assert.equal(continuation.length,59,'chapters 31–89 must all be present');
for(const story of continuation)for(const page of story.pages)for(const paragraph of page.paragraphs)full.encounter(story.chapter.id,paragraph);
for(const id of ['person-zhao-chengyi','person-liao-zhong','person-zhong-shili','person-zhong-shizhong','person-zhao-yi','person-liu-changshun','person-wang-fulin','person-feng-huchen','person-liu-houfu'])assert.ok(full.has(id),`${id} should unlock from its introduction`);
for(const id of ['relation-lin-zhong-shili','relation-lin-zhong-shizhong'])assert.ok(full.has(id),`${id} should unlock from its relationship evidence`);
for(const id of ['tech-qinghe-crossbow','career-lin-monitor','career-zhou-fujun'])assert.ok(full.has(id),`${id} should unlock from its verified milestone`);
assert.ok(!full.has('tech-grenade')&&!full.has('tech-light-artillery')&&!full.has('tech-folangji'),'discussion or intention does not mark these projects complete');
assert.equal(full.visibleRelationships().length,data.relationships.length);
assert.equal(core.create(data,full.snapshot()).visibleRelationships().length,data.relationships.length);
console.log('PASS: chapters 31–89 verify first appearances, relations, crossbow and appointments; unfinished weapons remain locked and all prior saves restore.');

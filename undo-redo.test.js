import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {createGame,addTurn,undo,pauseClock,resumeClock,rackState,stateOf,finishGame} from './engine.js';
const source=fs.readFileSync('app.js','utf8'),put=source.slice(source.indexOf('function put('),source.indexOf('\nasync function exportJSON'));
const actions=source.slice(source.indexOf(" if(a==='undo')"),source.indexOf(" if(a==='finish')"));
function fixture(game){const c=vm.createContext({games:[game],current:game.id,redoStack:[],summaryTimeout:null,rackSummaryPending:null,selection:null,cloneData:structuredClone,undo,pauseClock,resumeClock,notify(){},save(){},render(){},clearTimeout});vm.runInContext('function currentGame(){return games.find(g=>g.id===current);}\n'+put+'\nfunction act(a){'+actions+'}',c);return {act:a=>vm.runInContext('act('+JSON.stringify(a)+')',c),get game(){return c.games[0];},context:c};}
function crossRack(){let g=createGame(['甲','乙']);delete g.clock;g=addTurn(g,{balls:5,outcome:'continue',rackEnd:5});g=addTurn(g,{balls:9,outcome:'continue',rackEnd:14});g.rackClearedAt=g.events.length;return addTurn(g,{balls:2,outcome:'safety',rackEnd:2});}
test('redo restores every event removed by cross-rack undo and supports multiple undo redo steps',()=>{const original=crossRack(),f=fixture(original);f.act('undo');assert.deepEqual(stateOf(f.game).scores,[5,0]);f.act('undo');assert.equal(f.game.events.length,0);f.act('redo');assert.deepEqual(stateOf(f.game).scores,[5,0]);f.act('redo');assert.deepEqual(f.game,original);assert.equal(rackState(f.game).number,2);assert.equal(stateOf(f.game).active,1);f.act('redo');assert.deepEqual(f.game,original);});
test('new scoring invalidates redo rather than overwriting the new branch',()=>{const f=fixture(crossRack());f.act('undo');const next=addTurn(f.game,{balls:1,outcome:'miss',rackEnd:6});f.context.next=next;vm.runInContext('put(next)',f.context);f.act('redo');assert.deepEqual(f.game,next);assert.equal(f.context.redoStack.length,0);});


function endFixture(game,early=false){
 const nodes=new Map(),writes=[],dialogs=[];let listeners={};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{value:'interrupted',classList:{add(){}},scrollTop:99,focus(){},removeEventListener:(event,fn)=>{listeners[event]=(listeners[event]||[]).filter(x=>x!==fn);},addEventListener:(event,fn)=>{(listeners[event]??=[]).push(fn);},close(){const callbacks=listeners.close||[];listeners.close=[];callbacks.forEach(fn=>fn());}});return nodes.get(id);};
 const ctx=vm.createContext({game,summaryTimeout:null,rackSummaryPending:null,selection:null,draft:null,current:game.id,clearTimeout,cloneData:structuredClone,undo,resumeClock,pauseClock,stateOf,finishGame,clockTotals:()=>null,esc:String,matchStats:()=>'統計測試',modal:(html,title)=>dialogs.push({html,title}),$:node,put:g=>writes.push(g),notify(){},render(){},save(){},games:[game]});
 const fn=source.slice(source.indexOf('function endGameDialog('),source.indexOf('\nfunction updateClocks'));
 vm.runInContext(fn+';endGameDialog(game,'+early+');',ctx);return {node,writes,dialogs,ctx};
}
test('target results close to ordered choices; cancelling score restores play without default saving',()=>{
 let game=createGame(['甲','乙'],10);game=addTurn(game,{balls:3,outcome:'continue',shots:3,rackEnd:3});game=addTurn(game,{balls:7,outcome:'win',shots:7,rackEnd:10});
 const f=endFixture(game);assert.ok(!/end-keep|end-discard|end-undo/.test(f.dialogs[0].html));assert.equal(f.node('#modal').scrollTop,0);
 f.node('[data-close]').onclick();assert.equal(f.writes.length,0);const html=f.dialogs.at(-1).html;assert.match(html,/取消最後記分回到比賽/);assert.ok(html.indexOf('end-return')<html.indexOf('end-discard'));assert.ok(html.indexOf('end-discard')<html.indexOf('end-keep'));
 f.node('#end-return').onclick();const restored=f.writes[0];assert.equal(f.writes.length,1);assert.equal(restored.status,'active');assert.equal(restored.finalized,undefined);assert.deepEqual(stateOf(restored).scores,[3,0]);assert.notEqual(restored.clock.runningSince,null);assert.throws(()=>undo(game),/read-only/);
 f.node('#end-return').onclick();assert.equal(f.writes.length,1);
});
test('early finish choices can continue or save selected result; closing choices returns to results',()=>{
 const game=resumeClock(createGame(['甲','乙'],100)),f=endFixture(game,true);assert.equal(f.writes[0].clock.runningSince,null);
 f.node('#end-result').value='1';f.node('[data-close]').onclick();assert.match(f.dialogs.at(-1).html,/繼續比賽/);f.node('#modal').close();assert.match(f.dialogs.at(-1).html,/統計測試/);assert.equal(f.node('#end-result').value,'1');
 f.node('[data-close]').onclick();f.node('#end-return').onclick();assert.equal(f.writes.at(-1).status,'active');assert.notEqual(f.writes.at(-1).clock.runningSince,null);
 const saved=endFixture(game,true);saved.node('#end-result').value='1';saved.node('[data-close]').onclick();saved.node('#end-keep').onclick();assert.equal(saved.writes.at(-1).status,'finished');assert.equal(saved.writes.at(-1).winner,1);
});

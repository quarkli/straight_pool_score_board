import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {createGame,addTurn,undo,pauseClock,resumeClock,rackState,stateOf} from './engine.js';
const source=fs.readFileSync('app.js','utf8'),put=source.slice(source.indexOf('function put('),source.indexOf('\nasync function exportJSON'));
const actions=source.slice(source.indexOf(" if(a==='undo')"),source.indexOf(" if(a==='finish')"));
function fixture(game){const c=vm.createContext({games:[game],current:game.id,redoStack:[],summaryTimeout:null,rackSummaryPending:null,selection:null,cloneData:structuredClone,undo,pauseClock,resumeClock,notify(){},save(){},render(){},clearTimeout});vm.runInContext('function currentGame(){return games.find(g=>g.id===current);}\n'+put+'\nfunction act(a){'+actions+'}',c);return {act:a=>vm.runInContext('act('+JSON.stringify(a)+')',c),get game(){return c.games[0];},context:c};}
function crossRack(){let g=createGame(['甲','乙']);delete g.clock;g=addTurn(g,{balls:5,outcome:'continue',rackEnd:5});g=addTurn(g,{balls:9,outcome:'continue',rackEnd:14});g.rackClearedAt=g.events.length;return addTurn(g,{balls:2,outcome:'safety',rackEnd:2});}
test('redo restores every event removed by cross-rack undo and supports multiple undo redo steps',()=>{const original=crossRack(),f=fixture(original);f.act('undo');assert.deepEqual(stateOf(f.game).scores,[5,0]);f.act('undo');assert.equal(f.game.events.length,0);f.act('redo');assert.deepEqual(stateOf(f.game).scores,[5,0]);f.act('redo');assert.deepEqual(f.game,original);assert.equal(rackState(f.game).number,2);assert.equal(stateOf(f.game).active,1);f.act('redo');assert.deepEqual(f.game,original);});
test('new scoring invalidates redo rather than overwriting the new branch',()=>{const f=fixture(crossRack());f.act('undo');const next=addTurn(f.game,{balls:1,outcome:'miss',rackEnd:6});f.context.next=next;vm.runInContext('put(next)',f.context);f.act('redo');assert.deepEqual(f.game,next);assert.equal(f.context.redoStack.length,0);});

test('pending game-end dialog can cancel winning score without invoking default save or unlocking saved games',()=>{
 let game=createGame(['甲','乙'],10);game=addTurn(game,{balls:3,outcome:'continue',shots:3,rackEnd:3});game=addTurn(game,{balls:7,outcome:'win',shots:7,rackEnd:10});
 const nodes=new Map(),writes=[];let closeHandler;
 const node=id=>{if(!nodes.has(id))nodes.set(id,{onclick:null,classList:{add(){}},scrollTop:99,focus(){},addEventListener:(event,fn)=>{if(event==='close')closeHandler=fn;},close(){closeHandler?.();}});return nodes.get(id);};
 const ctx=vm.createContext({game,summaryTimeout:null,rackSummaryPending:null,selection:null,draft:null,current:game.id,clearTimeout,cloneData:structuredClone,undo,resumeClock,pauseClock,stateOf,clockTotals:()=>[0,0],esc:String,duration:String,matchStats:()=>'統計測試',modal:(html,title,actions)=>{assert.match(actions,/id="end-undo" aria-label="取消最後記分"/);assert.ok(!html.includes('id="end-undo"'));assert.ok(html.indexOf('id="end-keep"')<html.indexOf('統計測試'));assert.ok(!html.includes('保存後可'));},$:node,put:g=>writes.push(g),notify(){},render(){},save(){},games:[game]});
 const fn=source.slice(source.indexOf('function endGameDialog('),source.indexOf('\nfunction updateClocks'));
 vm.runInContext(fn+';endGameDialog(game);',ctx);assert.equal(node('#modal').scrollTop,0);node('#end-undo').onclick();
 assert.equal(writes.length,1);const restored=writes[0];assert.equal(restored.status,'active');assert.equal(restored.finalized,undefined);assert.equal(restored.winner,null);assert.equal(restored.events.length,1);assert.deepEqual(stateOf(restored).scores,[3,0]);assert.notEqual(restored.clock.runningSince,null);
 assert.throws(()=>undo(game),/read-only/);
 node('#end-undo').onclick();assert.equal(writes.length,1);
});

test('closing early finish returns to the running match without saving an ended result or showing correction',()=>{
 const game=resumeClock(createGame(['甲','乙'],100)),writes=[];let onClose;
 const nodes=new Map();const node=id=>{if(id==='#end-undo')return null;if(!nodes.has(id))nodes.set(id,{classList:{add(){}},focus(){},addEventListener:(event,fn)=>{if(event==='close')onClose=fn;},close(){onClose?.();}});return nodes.get(id);};
 const ctx=vm.createContext({game,summaryTimeout:null,rackSummaryPending:null,clearTimeout,pauseClock,resumeClock,stateOf,clockTotals:()=>null,esc:String,matchStats:()=>'',modal:(html,title,actions)=>assert.equal(actions,''),$:node,put:g=>writes.push(g)});
 const fn=source.slice(source.indexOf('function endGameDialog('),source.indexOf('\nfunction updateClocks'));
 vm.runInContext(fn+';endGameDialog(game,true);',ctx);assert.equal(writes.length,1);assert.equal(writes[0].clock.runningSince,null);node('#modal').close();assert.equal(writes.length,2);assert.equal(writes[1].status,'active');assert.notEqual(writes[1].clock.runningSince,null);
});

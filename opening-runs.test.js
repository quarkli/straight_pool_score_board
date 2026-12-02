import test from 'node:test';import assert from 'node:assert/strict';
import {openingRunStats,createGame,addTurn,tacticalStats,finishGame,playerStats} from './engine.js';
import {practiceMetrics,practiceAnalysis} from './practice.js';
const turn=(balls,outcome='continue',player=0)=>({type:'turn',player,balls,outcome,rackEnd:balls===15?15:undefined});
test('match excludes initial rack, merges continuation, crosses later racks and counts zero foul as zero balls',()=>{
 const stats=openingRunStats([turn(14),turn(5),turn(9),turn(6,'foul'),turn(8,'miss',1),turn(0,'foul',0)]);
 assert.deepEqual(stats[0],{openingRunBalls:26,openingRunCount:3,openingRunHigh:20});
 assert.deepEqual(stats[1],{openingRunBalls:0,openingRunCount:0,openingRunHigh:0});
});
test('practice includes first opening, counts legal balls without deducting penalties and excludes pending runs',()=>{
 const session={status:'active',events:[{balls:14,reason:'continue',shots:14,elapsedMs:1},{balls:3,reason:'foul',shots:4,elapsedMs:1}]};
 const m=practiceMetrics(session);assert.equal(m.openingRunBalls,20);assert.equal(m.openingRunCount,2);
 const pending=practiceMetrics({status:'active',events:[{balls:5,reason:'continue',shots:5,elapsedMs:1}]});assert.equal(pending.openingRunCount,0);
 const finished=practiceMetrics({status:'finished',events:[{balls:5,reason:'continue',shots:5,elapsedMs:1}]});assert.equal(finished.openingRunBalls,5);assert.equal(finished.openingRunCount,1);
});
test('per-player aggregation preserves completed opening samples across saved matches',()=>{
 let g=addTurn(createGame(['甲','乙'],100),{balls:14,outcome:'continue',shots:14,rackEnd:14});g.rackClearedAt=g.events.length;g=addTurn(g,{balls:4,outcome:'foul',shots:5,rackEnd:4});
 assert.equal(tacticalStats(g)[0].openingRunBalls,4);assert.equal(tacticalStats(g)[0].openingRunCount,1);
 const stats=playerStats([finishGame(g,0)]).find(p=>p.name==='甲');assert.equal(stats.openingRunBalls,4);assert.equal(stats.openingRunCount,1);
});

test('opening maximum aggregates with max rather than summing matches and practice sessions',()=>{
 let g=addTurn(createGame(['甲','乙'],100),{balls:14,outcome:'continue',shots:14,rackEnd:14});g.rackClearedAt=g.events.length;g=addTurn(g,{balls:4,outcome:'foul',shots:5,rackEnd:4});
 const saved=finishGame(g,0);assert.equal(playerStats([saved,saved]).find(p=>p.name==='甲').openingRunHigh,4);
 const session={name:'甲',status:'finished',events:[{balls:14,reason:'continue',shots:14,elapsedMs:1},{balls:3,reason:'foul',shots:4,elapsedMs:1}]};
 assert.equal(practiceMetrics(session).openingRunHigh,17);assert.equal(practiceAnalysis([session,session],'甲').openingRunHigh,17);
});

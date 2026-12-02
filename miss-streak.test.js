import test from 'node:test';import assert from 'node:assert/strict';
import {consecutiveMissStats,createGame,addTurn,finishGame,playerStats} from './engine.js';
import {practiceMetrics,practiceAnalysis} from './practice.js';
const t=(balls=0,outcome='miss',player=0)=>({type:'turn',player,balls,outcome});
test('miss streak ignores opponents and resets on points, safety, foul or continuation',()=>{
 assert.equal(consecutiveMissStats([t(),t(3,'miss',1),t(),t(1),t(),t(0,'safety'),t(),t(0,'foul'),t(),t(2,'continue'),t()])[0].highestMissStreak,2);
 assert.equal(consecutiveMissStats([t(3),t(2)])[0].highestMissStreak,0);
});
test('practice and player aggregation take maximum without joining separate games',()=>{
 const s={name:'甲',status:'finished',events:[{balls:0,reason:'miss',shots:1,elapsedMs:1},{balls:0,reason:'miss',shots:1,elapsedMs:1}]};
 assert.equal(practiceMetrics(s).highestMissStreak,2);assert.equal(practiceAnalysis([s,s],'甲').highestMissStreak,2);
 let g=createGame(['甲','乙'],100);for(let i=0;i<4;i++)g=addTurn(g,{balls:0,outcome:'miss',shots:1});
 const done=finishGame(g,0);assert.equal(playerStats([done,done]).find(p=>p.name==='甲').highestMissStreak,2);
});

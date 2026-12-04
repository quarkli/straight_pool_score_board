import test from 'node:test';import assert from 'node:assert/strict';
import {trendSeries,trendCharts,matchTrendSamples} from './trends.js';
import {createGame,addTurn,finishGame} from './engine.js';
test('rolling trends use five sessions and weighted sample counts, excluding unavailable denominators',()=>{const samples=[{n:8,d:10},{n:1,d:2},{n:0,d:0},{n:2,d:2},{n:1,d:1},{n:0,d:1}];const s=trendSeries(samples,'n','d',100);assert.equal(s[2].value,null);assert.equal(s[1].average,75);assert.equal(s[5].average,4/6*100);});
test('match trends select player, sort dates and use legal balls instead of net scores',()=>{let g=createGame(['甲','乙'],100);g=addTurn(g,{balls:3,outcome:'foul',shots:4});g=finishGame(g,0);const s=matchTrendSamples([g],'甲');assert.equal(s[0].balls,3);assert.equal(s[0].runs,1);assert.equal(s[0].shots,4);assert.equal(matchTrendSamples([g],'其他').length,0);});
test('charts handle empty, single-point and missing opening samples with escaped labels',()=>{assert.match(trendCharts([]),/尚無已保存紀錄/);const html=trendCharts([{date:'2026-12-02',label:'<script>',balls:3,runs:1,openingBalls:0,openings:0,misses:1,shots:4,time:1000}]);assert.match(html,/&lt;script&gt;/);assert.ok(!/NaN|Infinity/.test(html));assert.match(html,/開局平均進球/);});

test('score trends use one final score per match, chronological order and either player side',async()=>{
 const {matchScoreSamples,matchScoreChart}=await import('./trends.js');
 let first=createGame(['甲','乙'],100);first=addTurn(first,{balls:3,outcome:'foul',shots:4});first=finishGame(first,0);first.startedAt='2026-12-01T10:00:00Z';
 let second=createGame(['丙','甲'],100);second=addTurn(second,{balls:5,outcome:'miss',shots:6});second=addTurn(second,{balls:2,outcome:'miss',shots:3});second=finishGame(second,0);second.startedAt='2026-12-02T10:00:00Z';
 const samples=matchScoreSamples([second,createGame(['甲','丁'],100),first],'甲');
 assert.equal(samples.length,2);assert.equal(samples[0].score,2);assert.equal(samples[1].score,2);assert.equal(samples[1].opponentScore,5);assert.equal(samples[1].opponent,'丙');
 const html=matchScoreChart([second,first],'甲');assert.equal((html.match(/<circle /g)||[]).length,4);assert.ok(!/NaN|Infinity/.test(html));assert.match(matchScoreChart([],'甲'),/尚無已保存紀錄/);
});

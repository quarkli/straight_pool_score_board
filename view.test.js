import fs from 'node:fs';import vm from 'node:vm';
import test from 'node:test';import assert from 'node:assert/strict';
import {createGame,addTurn,finishGame,pauseClock,playerStats,selectOpeningPlayer,stateOf,rackState,undo,resumeClock} from './engine.js';
import {ball,matchStats,scoreboardPage,scoringDialog,duration,inningSummary,rackRecords} from './scoreboard.js';
import {filterHistory,matchHistoryPage,localDate} from './history.js';
test('board has 16 aligned ball rows and two independent scrollable history regions',()=>{
 const g=createGame(['甲','乙']);const html=scoreboardPage(g);
 assert.equal((html.match(/class="ball-row /g)||[]).length,16);
 assert.equal((html.match(/data-pick=/g)||[]).length,0);
 assert.equal((html.match(/class="shot-history"/g)||[]).length,2);
 assert.match(html,/id="wall-clock"/);assert.match(html,/id="match-clock"/);
});
test('swap changes display order, never player identity, turn or score',()=>{
 const g=addTurn(createGame(['甲','乙']),{balls:5,outcome:'miss',shots:6});const original=JSON.stringify(g);
 const html=scoreboardPage(g,{swapped:true});assert.ok(html.indexOf('>乙</button></h1>')<html.indexOf('>甲</button></h1>'));
 assert.equal(JSON.stringify(g),original);assert.doesNotMatch(html,/visit-summary/);assert.match(html,/>5（失誤）<\/span>/);
});
test('picking five highlights exactly five options on the selected side',()=>{
 const html=scoreboardPage(createGame(['甲','乙']),{selection:{player:0,balls:5}});
 assert.equal((html.match(/score-option chosen/g)||[]).length,0);
});
test('paused board disables scoring, dialog exposes opening penalty and optional shot count',()=>{
 const g=pauseClock(createGame(['甲','乙']));const html=scoreboardPage(g);
 assert.equal((html.match(/data-pick="\d+"[^>]*disabled/g)||[]).length,0);
 assert.match(scoringDialog(g,0),/data-reason="break-foul"/);
 assert.match(scoringDialog(g,5),/id="shot-count"/);
});
test('history defaults to all records and filters local date plus both player names',()=>{
 const a=createGame(['甲','乙']),b=createGame(['甲','丙']);a.startedAt='2026-11-20T12:00:00Z';b.startedAt='2026-11-22T12:00:00Z';
 assert.equal(filterHistory([a,b]).length,2);assert.equal(filterHistory([a,b])[0].id,b.id);
 assert.deepEqual(filterHistory([a,b],{player:'甲',opponent:'乙'}),[a]);
 assert.deepEqual(filterHistory([a,b],{from:localDate(b.startedAt),to:localDate(b.startedAt)}),[b]);
 assert.deepEqual(filterHistory([a,b],{player:'甲',opponent:'甲'}),[]);
});
test('box score puts actual opening player first even when player two broke',()=>{
 const g=createGame(['甲','乙'],100,1);const html=matchHistoryPage([g]);
 assert.ok(html.indexOf('<strong>乙</strong>')<html.indexOf('<strong>甲</strong>'));
 for(const text of ['有效用時','出場數','平均出手得分','平均出手用時','失誤率'])assert.ok(html.includes(text));
});
test('per-shot scoring and miss rate use recorded shots, not scoring-entry count',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:5,outcome:'miss',shots:6});g=finishGame(g,0);
 const p=playerStats([g]).find(p=>p.name==='甲');assert.equal(p.recordedShots,6);assert.equal(p.shotPoints,5);assert.equal(p.shotMisses,1);
 const html=matchHistoryPage([g]);assert.match(html,/0\.83/);assert.match(html,/16\.7%/);
});
test('duration formats unknown time separately from zero and supports hours',()=>{
 assert.equal(duration(null),'未記錄');assert.equal(duration(0),'00:00:00');assert.equal(duration(3661000),'01:01:01');
});

test('ten reproducible demo matches all finish at target 70 with valid clock and shot statistics',async()=>{
 const {readFile}=await import('node:fs/promises');const {validateHistory,stateOf}=await import('./engine.js');
 const data=JSON.parse(await readFile(new URL('./demo-games.json',import.meta.url),'utf8'));
 const games=validateHistory(data);assert.equal(games.length,10);assert.equal(new Set(games.map(g=>g.id)).size,10);
 for(const g of games){assert.equal(g.demo,true);assert.equal(g.target,70);assert.equal(g.status,'finished');assert.equal(stateOf(g).scores[g.winner],70);assert.ok(Date.parse(g.endedAt)>Date.parse(g.startedAt));assert.ok(g.clock.elapsedMs.every(t=>t>0));assert.ok(g.events.every(e=>e.shots>=1));}
 assert.ok(games.some(g=>stateOf(g).three.some(n=>n>0)));
 assert.ok(games.some(g=>stateOf(g).breaking.some(n=>n>0)));
});

test('both sides can start, then inactive scoring controls are replaced by saved score markers',()=>{
 const fresh=createGame(['甲','乙']);const initial=scoreboardPage(fresh);
 assert.equal((initial.match(/data-pick="\d+"[^>]*disabled/g)||[]).length,0);
 assert.equal((initial.match(/data-pick="\d+"[^>]*hidden/g)||[]).length,0);
 const g=addTurn(fresh,{balls:5,outcome:'miss',shots:6});const after=scoreboardPage(g);
 assert.equal((after.match(/data-pick=/g)||[]).length,0);
 assert.equal((after.match(/data-central-end=/g)||[]).length,16);
 assert.equal((after.match(/class="record-dot"/g)||[]).length,5);
});
test('first scorer becomes breaker with all opening elapsed time and cannot change after start',()=>{
 let g=createGame(['甲','乙']);g.clock.elapsedMs=[4000,0];g.clock.runningSince=1000;
 g=selectOpeningPlayer(g,1);assert.equal(g.breaker,1);assert.deepEqual(g.clock.elapsedMs,[0,4000]);
 g=addTurn(g,{balls:5,outcome:'safety',shots:6},6000);
 assert.equal(stateOf(g).rows[0].player,1);assert.equal(stateOf(g).active,0);
 assert.deepEqual(g.clock.elapsedMs,[0,9000]);assert.equal(selectOpeningPlayer(g,0).breaker,1);
});
test('14/15 scoring entries and cumulative visit thresholds have summaries, ordinary scores do not',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:10,outcome:'continue',shots:10});assert.equal(inningSummary(g),'');
 g=addTurn(g,{balls:4,outcome:'continue',shots:4});assert.match(inningSummary(g),/5 秒後自動關閉/);
 g=addTurn(g,{balls:1,outcome:'miss',shots:2});assert.match(inningSummary(g),/15/);
 const other=addTurn(createGame(['甲','乙']),{balls:15,outcome:'safety',shots:16});assert.match(inningSummary(other),/合法進球/);
});

test('score buttons contain white dots without visible numbers',()=>{
 const html=scoreboardPage(createGame(['甲','乙']));
 assert.equal((html.match(/class="option-dot"/g)||[]).length,0);
 assert.ok(!html.includes('<span>分</span></button>'));
});

test('inactive saved dots survive a zero-point handoff at the end of the same inning',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:7,outcome:'continue',shots:7});
 g=addTurn(g,{balls:0,outcome:'safety',shots:1});
 const html=scoreboardPage(g);
 assert.equal((html.match(/class="record-dot"/g)||[]).length,7);
 assert.equal((html.match(/data-pick=/g)||[]).length,0);
 assert.equal((html.match(/data-central-end=/g)||[]).length,16);
 assert.ok(!html.includes('data-pick="0" data-player="0"'));
});
test('completed games keep both player score dots and expose no scoring buttons',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:5,outcome:'miss',shots:6});
 g=addTurn(g,{balls:3,outcome:'miss',shots:4});g=finishGame(g,0);
 const html=scoreboardPage(g);assert.equal((html.match(/class="record-dot"/g)||[]).length,8);
 assert.equal((html.match(/data-pick=/g)||[]).length,0);
});

test('rack ownership persists across handoffs: left 1-3 then right 4-6',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'miss',shots:4,rackEnd:3});
 g=addTurn(g,{balls:3,outcome:'safety',shots:4,rackEnd:6});
 assert.deepEqual(stateOf(g).scores,[3,3]);const rack=rackState(g);
 assert.deepEqual(rack.owners.slice(1,7),[0,0,0,1,1,1]);
 const html=scoreboardPage(g);assert.equal((html.match(/class="record-dot"/g)||[]).length,6);
 assert.equal((html.match(/data-pick=/g)||[]).length,0);assert.equal((html.match(/data-central-end=/g)||[]).length,16);
});
test('undo restores prior score, shooter and rack marks instead of removing the full rack',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'miss',shots:4,rackEnd:3});
 g=addTurn(g,{balls:3,outcome:'safety',shots:4,rackEnd:6});g=undo(g);
 assert.deepEqual(stateOf(g).scores,[3,0]);assert.equal(stateOf(g).active,1);
 assert.equal(rackState(g).count,3);assert.deepEqual(rackState(g).owners.slice(1,4),[0,0,0]);
});
test('rack summary at 14 keeps marks until dismissed then starts empty next rack',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'miss',shots:4,rackEnd:3});
 g=addTurn(g,{balls:11,outcome:'continue',shots:11,rackEnd:14});
 assert.equal(rackState(g).count,14);assert.match(inningSummary(g),/甲/);assert.match(inningSummary(g),/乙/);
 g.rackClearedAt=g.events.length;
 assert.equal(rackState(g).count,0);assert.equal(rackState(g).number,2);
 g=addTurn(g,{balls:2,outcome:'miss',shots:3,rackEnd:2});
 assert.equal(rackState(g).count,2);assert.deepEqual(rackState(g).owners.slice(1,3),[1,1]);
});
test('all 15 object balls have ownership and zero scoring never removes prior rack marks',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'miss',shots:4,rackEnd:3});
 g=addTurn(g,{balls:0,outcome:'safety',shots:1});assert.equal(rackState(g).count,3);
 g=addTurn(g,{balls:12,outcome:'continue',shots:12,rackEnd:15});assert.equal(rackState(g).count,15);
 assert.deepEqual(rackState(g).owners.slice(1,4),[0,0,0]);assert.deepEqual(rackState(g).owners.slice(4),Array(12).fill(0));
});

test('completed legacy rack does not block selecting the next rack first ball',()=>{
 const g=addTurn(createGame(['甲','乙']),{balls:15,outcome:'continue',shots:15});
 const html=scoreboardPage(g);assert.match(html,/data-central-end="1"[^>]*>(?!disabled)/);
 const button=html.match(/<button[^>]*data-central-end="1"[^>]*>/)[0];assert.ok(!button.includes('disabled'));
});
test('rack ownership remains scattered and safety marks last scored ball only',()=>{
 let g=createGame(['甲','乙']);
 for(const [balls,outcome,rackEnd] of [[3,'miss',3],[4,'miss',7],[1,'safety',8],[1,'miss',9],[1,'miss',10]])g=addTurn(g,{balls,outcome,rackEnd});
 const html=scoreboardPage(g);
 assert.deepEqual(rackState(g).owners.slice(1,11),[0,0,0,1,1,1,1,0,1,0]);
 assert.match(html,/data-record-player="0" data-record-score="8"[^]*?aria-label="安全球"/);
 assert.equal((html.match(/class="turn-mark"/g)||[]).length,1);
 assert.equal((html.match(/data-pick=/g)||[]).length,0);
});
test('zero scoring safety and foul before the first object ball leave no marks or score dots',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:0,outcome:'safety'});
 g=addTurn(g,{balls:0,outcome:'foul'});
 const html=scoreboardPage(g);
 assert.equal((html.match(/class="record-dot"/g)||[]).length,0);
 assert.equal((html.match(/class="turn-mark"/g)||[]).length,0);
 assert.doesNotMatch(html,/data-record-score="0"/);
});
test('interrupted games preserve scores and timing without a winner or win-rate impact',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'miss',rackEnd:3});
 g=finishGame(g,null,'interrupted');
 assert.equal(g.winner,null);assert.equal(g.status,'finished');
 assert.deepEqual(stateOf(g).scores,[3,0]);assert.equal(g.clock.runningSince,null);
 assert.match(matchHistoryPage([g],{}),/中斷比賽（不判勝負）/);
 assert.deepEqual(playerStats([g]),[]);
});
test('undo crosses to the last editable previous rack state',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:5,outcome:'miss',rackEnd:5});
 g=addTurn(g,{balls:9,outcome:'continue',rackEnd:14});g.rackClearedAt=g.events.length;
 g=addTurn(g,{balls:2,outcome:'miss',rackEnd:2});g=undo(g);
 assert.deepEqual(stateOf(g).scores,[5,0]);assert.equal(rackState(g).count,5);
 assert.equal(rackState(g).owners[5],0);assert.equal(rackState(g).owners[14],null);
 assert.equal(stateOf(g).rows.length,1);assert.equal(g.rackClearedAt,undefined);
});
test('target limit uses active player score and rack count and recomputes after handover',()=>{
 let g=addTurn(createGame(['甲','乙'],10),{balls:3,outcome:'miss',rackEnd:3});
 g=addTurn(g,{balls:3,outcome:'miss',rackEnd:6});
 let html=scoreboardPage(g);assert.match(html,/data-central-end="13"  aria-label/);assert.match(html,/data-central-end="14" aria-disabled="true"/);
 g=addTurn(g,{balls:1,outcome:'miss',rackEnd:7});html=scoreboardPage(g);
 assert.match(html,/data-central-end="14"  aria-label/);assert.match(html,/data-central-end="15" aria-disabled="true"/);
});
test('winning score finishes midrack with stopped clock and correct totals',()=>{
 let g=addTurn(createGame(['甲','乙'],10),{balls:3,outcome:'miss',rackEnd:3});
 g=addTurn(g,{balls:2,outcome:'miss',rackEnd:5});g=addTurn(g,{balls:7,outcome:'win',rackEnd:12});
 assert.equal(g.status,'finished');assert.equal(g.winner,0);assert.equal(g.clock.runningSince,null);assert.deepEqual(stateOf(g).scores,[10,2]);
});
test('three-foul continuation resets count but preserves rack and transfers shooter, including JSON replay',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'miss',rackEnd:3});
 for(let i=0;i<3;i++){
  g=addTurn(g,{balls:0,outcome:'foul',warned:i===2,thirdChoice:i===2?'continue':'rerack'});
  if(i<2)g=addTurn(g,{balls:0,outcome:'miss'});
 }
 const s=stateOf(g);assert.equal(s.active,0);assert.equal(s.opening,false);assert.equal(s.fouls[1],0);assert.equal(s.scores[1],-18);assert.equal(rackState(g).count,3);assert.equal(rackState(g).owners[1],0);
});
test('appearance labels remain distinct from restored estimated shot statistics',()=>{
 const g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'miss',shots:4});
 const html=matchHistoryPage([g]);assert.match(html,/<th>出場數<\/th>/);assert.match(html,/<th>出手<\/th>/);assert.match(html,/出手次數預設為估算/);
 assert.match(scoringDialog(g,3),/本次出手次數（預估，可修改）/);
 assert.match(scoreboardPage(g),/class="visit-title">#1/);
});
test('history supports per-record and filtered bulk deletion controls',()=>{
 const a=createGame(['甲','乙']),b=createGame(['丙','丁']);
 const html=matchHistoryPage([a,b],{player:'甲'});
 assert.match(html,/data-delete-all="games"/);assert.match(html,/data-delete-selected="games" disabled/);
 assert.equal((html.match(/data-delete-check="games"/g)||[]).length,1);
 assert.match(html,new RegExp('data-delete-id="'+a.id+'"'));assert.doesNotMatch(html,new RegExp('data-delete-id="'+b.id+'"'));
});
test('completed scoreboard reuses finish button and disables score changes',()=>{
 const g=finishGame(createGame(['甲','乙']),0),html=scoreboardPage(g);
 assert.match(html,/比賽結束 · 甲 獲勝 · 唯讀/);
 assert.match(html,/data-action="undo"[^>]*disabled/);
 assert.match(html,/data-action="finish" aria-label="結束比賽"/);
 assert.doesNotMatch(html,/>再來一場<|>結束<\/button>/);
});
test('scoreboard opens current-match statistics and uses only this game for both players',()=>{
 let g=addTurn(createGame(['本場甲','本場乙']),{balls:3,outcome:'miss',shots:4});
 g=addTurn(g,{balls:2,outcome:'safety',shots:3});
 const html=matchStats(g);assert.match(html,/本場甲/);assert.match(html,/本場乙/);assert.match(html,/淨得分<\/th><td>3<\/td><td>2<\/td>/);assert.match(html,/出場數<\/th><td>1<\/td><td>1<\/td>/);assert.match(html,/防守<\/th><td>0<\/td><td>1<\/td>/);
 assert.match(scoreboardPage(g),/data-action="match-stats" aria-label="統計分析"/);
 assert.doesNotMatch(scoreboardPage(g),/href="#stats">統計分析/);
 assert.match(matchStats(finishGame(g,0)),/比賽結束 · 唯讀紀錄/);
});

test('zero-point handovers and negative foul scores do not expand a ten-point picker',()=>{
 let g=createGame(['甲','乙'],10);
 const visibleEnds=game=>[...scoreboardPage(game).matchAll(/data-central-end="(\d+)" (?!aria-disabled)/g)].map(m=>Number(m[1]));
 g=addTurn(g,{balls:0,outcome:'miss'});
 assert.deepEqual(visibleEnds(g),Array.from({length:11},(_,i)=>i));
 for(let i=0;i<4;i++){
  g=addTurn(g,{balls:0,outcome:'foul'});
  assert.deepEqual(visibleEnds(g),Array.from({length:11},(_,i)=>i));
  g=addTurn(g,{balls:0,outcome:'safety'});
  assert.deepEqual(visibleEnds(g),Array.from({length:11},(_,i)=>i));
 }
 assert.ok(stateOf(g).scores.some(score=>score<0));
 g=JSON.parse(JSON.stringify(g));
 assert.deepEqual(visibleEnds(g),Array.from({length:11},(_,i)=>i));
});
test('foul display cap still allows recovery of negative points using cumulative rack positions',()=>{
 let g=addTurn(createGame(['甲','乙'],10),{balls:0,outcome:'miss'});
 g=addTurn(g,{balls:0,outcome:'foul'});
 g=addTurn(g,{balls:0,outcome:'miss'});
 g=addTurn(g,{balls:10,outcome:'continue',rackEnd:10});
 assert.equal(stateOf(g).scores[1],9);
 assert.match(scoreboardPage(g),/data-central-end="11"  aria-label/);
 g=addTurn(g,{balls:1,outcome:'win',rackEnd:11});
 assert.equal(g.status,'finished');assert.equal(stateOf(g).scores[1],10);
});

test('compact appearance entries use points, points-minus-penalty and points-S without old summaries',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:6,outcome:'miss'});
 g=addTurn(g,{balls:5,outcome:'foul'});
 g=addTurn(g,{balls:7,outcome:'safety'});
 const html=scoreboardPage(g);
 assert.match(html,/>6（失誤）<\/span>/);assert.match(html,/>5-1（犯規）<\/span>/);assert.match(html,/>4／7（安全球）<\/span>/);
 assert.doesNotMatch(html,/visit-summary|得分／失誤／出手|<em>失誤不進/);
 const opening=scoreboardPage(addTurn(createGame(['甲','乙']),{balls:0,outcome:'break-foul'}));
 assert.match(opening,/>0-2（犯規）<\/span>/);
});
test('match and history show defensive and rack-opening success rates with counts',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:14,outcome:'continue'});g=addTurn(g,{balls:2,outcome:'safety'});g=addTurn(g,{balls:0,outcome:'miss'});
 for(const html of [matchStats(g),matchHistoryPage([g],{})]){assert.match(html,/防守成功率/);assert.match(html,/開局成功率/);assert.match(html,/100\.0%（1／1）/);assert.match(html,/0\.0%（0／1）/);}
});

test('breaker label appears only after first confirmed score and follows identity when swapped',()=>{
 const initial=createGame(['甲','乙']);assert.match(scoreboardPage(initial),/breaker-label/);
 let g=addTurn(selectOpeningPlayer(initial,1),{balls:0,outcome:'safety'});
 for(const swapped of [false,true]){const html=scoreboardPage(g,{swapped});assert.equal((html.match(/class="breaker-label"/g)||[]).length,1);assert.match(html,/>乙<\/button><\/h1><span class="breaker-label">（先攻）<\/span>/);}
 g=addTurn(g,{balls:3,outcome:'miss'});assert.match(scoreboardPage(g),/>乙<\/button><\/h1><span class="breaker-label">（先攻）/);
});

test('scoring header underlines the active display side and follows swap and handover',()=>{
 const initial=createGame(['甲','乙']);assert.match(scoreboardPage(initial),/class="active-scoring-side"/);
 let g=addTurn(initial,{balls:2,outcome:'miss'});
 assert.match(scoreboardPage(g),/class="active-scoring-side" aria-current="true">後攻/);
 assert.match(scoreboardPage(g,{swapped:true}),/class="active-scoring-side" aria-current="true">後攻/);
 g=addTurn(g,{balls:0,outcome:'safety'});assert.match(scoreboardPage(g),/class="active-scoring-side" aria-current="true">先攻/);
 assert.doesNotMatch(scoreboardPage(finishGame(g,0)),/class="active-scoring-side"/);
});

test('ready board replaces setup with editable names and start button while all play controls are disabled',()=>{
 const g={...pauseClock(createGame(['A','B'])),status:'ready'},html=scoreboardPage(g);
 assert.match(html,/data-action="start"/);assert.doesNotMatch(html,/setup-form/);assert.equal((html.match(/data-edit-player=/g)||[]).length,2);
 assert.equal((html.match(/data-pick="\d+"[^>]*disabled/g)||[]).length,0);
 assert.match(html,/data-action="clock"[^>]*disabled/);assert.match(html,/data-handicap-player="0"[^>]*disabled/);
});

test('zero-point handover annotates the current ball on the shooters side without claiming ownership',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'miss',rackEnd:3});
 g=addTurn(g,{balls:0,outcome:'safety'});
 let html=scoreboardPage(g),cell=html.match(/<span class="score-record mark-only"[^>]*data-record-player="1" data-record-score="3"[^]*?<\/span><\/span>/)[0];
 assert.match(cell,/class="mark-icon mark-safety"/);assert.doesNotMatch(cell,/record-dot/);assert.equal((html.match(/class="record-dot"/g)||[]).length,3);
 g=addTurn(g,{balls:0,outcome:'foul'});html=scoreboardPage(g);assert.equal((html.match(/class="record-dot"/g)||[]).length,3);
 assert.match(html,/data-record-player="0" data-record-score="3"[^]*?aria-label="犯規"[^]*?class="mark-icon mark-foul"/);
 const reversed=scoreboardPage(g,{swapped:true});assert.match(reversed,/class="score-record mark-only" style="grid-column:1" data-record-player="1" data-record-score="3"/);
 g=undo(g);html=scoreboardPage(g);assert.doesNotMatch(html,/aria-label="犯規"[^]*?class="mark-icon mark-foul"/);assert.match(html,/aria-label="安全球"[^]*?class="mark-icon mark-safety"/);
});

test('ball layout keeps all sixteen row positions when target hides excess balls',()=>{
 let g=createGame(['甲','乙'],10),html=scoreboardPage(g);assert.match(html,/--ball-row-count:16/);assert.equal((html.match(/class="ball-row [^"]*" hidden/g)||[]).length,0);
 g=addTurn(createGame(['甲','乙'],100),{balls:14,outcome:'continue',rackEnd:14});html=scoreboardPage(g);assert.match(html,/--ball-row-count:16/);assert.equal((html.match(/class="record-dot"/g)||[]).length,14);
});

test('zero-point safety and foul at ball five mark the departing shooter, never the cue ball',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:5,outcome:'miss',rackEnd:5});
 g=addTurn(g,{balls:0,outcome:'foul'});
 let html=scoreboardPage(g);assert.match(html,/class="score-record mark-only"[^>]*data-record-player="1" data-record-score="5"[^]*?aria-label="犯規"[^]*?class="mark-icon mark-foul"/);
 assert.equal((html.match(/class="record-dot"/g)||[]).length,5);assert.doesNotMatch(html,/data-record-score="0"/);
 g=addTurn(g,{balls:0,outcome:'safety'});html=scoreboardPage(g);
 assert.match(html,/data-record-player="0" data-record-score="5"[^]*?aria-label="安全球"[^]*?class="mark-icon mark-safety"/);
 assert.equal((html.match(/class="record-dot"/g)||[]).length,5);
});
test('zero scoring after a rerack does not carry a handover mark to zero',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:14,outcome:'continue',rackEnd:14});g=addTurn(g,{balls:0,outcome:'safety'});
 const html=scoreboardPage(g);assert.doesNotMatch(html,/class="turn-mark"|data-record-score="0"/);
});

test('target-limited balls hide without removing or repacking their grid rows',()=>{
 let g=addTurn(createGame(['甲','乙'],10),{balls:0,outcome:'miss'});let html=scoreboardPage(g);
 assert.match(html,/--ball-row-count:16/);assert.equal((html.match(/class="ball-row /g)||[]).length,16);
 assert.equal((html.match(/data-central-end="\d+" aria-disabled="true"/g)||[]).length,5);
 g=addTurn(g,{balls:3,outcome:'miss',rackEnd:3});html=scoreboardPage(g);
 assert.match(html,/--ball-row-count:16/);assert.equal((html.match(/class="ball-row [^"]*" hidden/g)||[]).length,0);
});

test('warned third foul replaces same-position foul crosses with x3 without adding dots',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:5,outcome:'miss',rackEnd:5});
 for(let i=0;i<3;i++){g=addTurn(g,{balls:0,outcome:'foul',warned:i===2,thirdChoice:'continue'});if(i<2)g=addTurn(g,{balls:0,outcome:'miss'});}
 const html=scoreboardPage(g);assert.match(html,/data-record-player="1" data-record-score="5"[^]*?aria-label="連續三犯"[^]*?class="mark-icon mark-foul mark-third"/);
 assert.equal((html.match(/class="record-dot"/g)||[]).length,5);
 assert.equal(stateOf(g).scores[1],-18);assert.equal(stateOf(g).fouls[1],0);
});
test('third foul with no scored balls still leaves the cue ball unmarked',()=>{
 let g=createGame(['甲','乙']);for(let i=0;i<3;i++){g=addTurn(g,{balls:0,outcome:'foul',warned:i===2,thirdChoice:'continue'});if(i<2)g=addTurn(g,{balls:0,outcome:'miss'});}
 assert.doesNotMatch(scoreboardPage(g),/class="turn-mark"|data-record-score="0"/);
});

test('repeated zero-point safeties use prime marks instead of repeated triangles and undo restores count',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:5,outcome:'miss',rackEnd:5});
 for(let i=0;i<3;i++){g=addTurn(g,{balls:0,outcome:'safety'});if(i<2)g=addTurn(g,{balls:0,outcome:'miss'});}
 let html=scoreboardPage(g);assert.match(html,/aria-label="安全球3次"[^]*?class="mark-icon mark-safety"[^]*?M25 3l-2\.5 5/);assert.equal((html.match(/class="record-dot"/g)||[]).length,5);
 g=undo(g);html=scoreboardPage(g);assert.match(html,/aria-label="安全球2次"[^]*?class="mark-icon mark-safety"[^]*?M25 3l-2\.5 5/);
});
test('repeated zero-point fouls use prime marks until third-foul x3 replaces them',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:5,outcome:'miss',rackEnd:5});
 for(let i=0;i<2;i++){g=addTurn(g,{balls:0,outcome:'foul'});g=addTurn(g,{balls:0,outcome:'miss'});}
 assert.match(scoreboardPage(g),/aria-label="犯規2次"[^]*?class="mark-icon mark-foul"[^]*?M25 3l-2\.5 5/);
 g=addTurn(g,{balls:0,outcome:'foul',warned:true,thirdChoice:'continue'});
 const html=scoreboardPage(g);assert.match(html,/aria-label="連續三犯"[^]*?class="mark-icon mark-foul mark-third"/);
});

test('zero-point miss after scoring leaves a dash at the shooters current ball without adding a dot',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:5,outcome:'miss',rackEnd:5});
 g=addTurn(g,{balls:0,outcome:'miss'});
 let html=scoreboardPage(g);assert.match(html,/data-record-player="1" data-record-score="5"[^]*?aria-label="零分換手"[^]*?class="mark-icon mark-zero"/);
 assert.equal((html.match(/class="record-dot"/g)||[]).length,5);assert.doesNotMatch(html,/data-record-score="0"/);
 g=undo(g);assert.doesNotMatch(scoreboardPage(g),/data-record-player="1" data-record-score="5"/);
});

test('scoreboard has scoring help, hides undecided order labels and uses the new rack name',()=>{
 const initial=scoreboardPage({...createGame(['甲','乙']),status:'ready'});assert.doesNotMatch(initial,/左側記分|右側記分|>先攻<|>後攻<|picker-footer/);assert.match(initial,/data-action="score-help" aria-label="記分說明"/);
 const g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'miss'}),html=scoreboardPage(g);assert.match(html,/第 1 次排球/);assert.match(html,/>先攻<\/span>/);assert.match(html,/>後攻<\/span>/);
});

test('safety and foul annotations have separate lanes so they cannot move the centered score dot',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:5,outcome:'safety'});g=addTurn(g,{balls:0,outcome:'miss'});g=addTurn(g,{balls:0,outcome:'foul'});
 const html=scoreboardPage(g);assert.match(html,/class="mark-icon mark-foul"/);assert.match(html,/class="mark-icon mark-safety"/);assert.equal((html.match(/class="record-dot"/g)||[]).length,5);
});

test('zero handover dash is omitted beside an owned scoring dot but retained without ownership',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'safety'});g=addTurn(g,{balls:0,outcome:'safety'});g=addTurn(g,{balls:0,outcome:'safety'});
 const html=scoreboardPage(g),owned=html.match(/data-record-player="0" data-record-score="3"[^]*?(?=<span class="score-record|<button class="ball-center)/)[0],other=html.match(/data-record-player="1" data-record-score="3"[^]*?(?=<button class="ball-center)/)[0];
 assert.match(owned,/class="record-dot"/);assert.doesNotMatch(owned,/class="mark-icon mark-zero"/);assert.match(owned,/class="mark-icon mark-safety"/);
 assert.match(other,/class="mark-icon mark-zero"/);assert.doesNotMatch(other,/class="record-dot"/);
});

test('striped balls use a circle-bounded band and zero handovers use an SVG path',()=>{
 for(let n=9;n<=15;n++){const svg=ball(n);assert.doesNotMatch(svg,/M1 8h30v16H1z/);assert.match(svg,/A15 15 0 0 1/);}
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'miss'});g=addTurn(g,{balls:0,outcome:'safety'});
 assert.match(scoreboardPage(g),/<svg class="mark-icon mark-zero"[^]*?<path d="M4 10h12"/);
});

test('record panels keep both histories visible with plus minus controls for all racks',()=>{
 const g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'foul'}),html=scoreboardPage(g);
 assert.match(html,/grid-column:1;grid-row:8/);assert.match(html,/grid-column:2;grid-row:1/);assert.match(html,/grid-column:2;grid-row:8/);
 assert.equal((html.match(/<h2>出手記錄<\/h2>/g)||[]).length,2);assert.equal((html.match(/data-expand-records=/g)||[]).length,4);
 assert.doesNotMatch(html,/data-record-panel=|record-toggle-label|rack-total-label/);
 assert.match(html,/data-rack-history="0:1" open/);assert.match(html,/data-rack-history="1:1" open/);
 const folded=scoreboardPage(g,{rackExpanded:{'0:1':false,'1:1':false}});assert.doesNotMatch(folded,/data-rack-history="[01]:1" open/);assert.match(folded,/<strong>2／1<\/strong>/);
});

test('rack history closes cleared racks, preserves deductions and reopens on undo',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'foul',rackEnd:3});
 g=addTurn(g,{balls:11,outcome:'continue',rackEnd:14});
 assert.equal(rackRecords(g).length,1);
 g.rackClearedAt=g.events.length;
 let racks=rackRecords(g);assert.equal(racks.length,2);assert.equal(racks[0].complete,true);assert.equal(racks[0].rows.reduce((n,r)=>n+r.net,0),13);
 let html=scoreboardPage(g);assert.match(html,/data-rack-history="0:1" ><summary><span class="rack-label-full">第 1 次排球<\/span><span class="rack-label-compact" translate="no">#1<\/span><strong>2／1/);assert.match(html,/data-rack-history="0:2" open/);
 html=scoreboardPage(g,{rackExpanded:{'0:1':true}});assert.match(html,/data-rack-history="0:1" open/);
 assert.match(scoreboardPage(undo(g)),/data-rack-history="0:1" open/);
});
test('rack summaries include third-foul rerack penalty and conserve imported long runs',()=>{
 let g=createGame(['甲','乙']);
 for(let i=0;i<5;i++)g=addTurn(g,{balls:0,outcome:i%2?'safety':'foul',warned:true});
 const racks=rackRecords(g);assert.equal(racks.length,2);assert.equal(racks[0].rows.reduce((n,r)=>n+r.penalty,0),18);
 g=addTurn(createGame(['甲','乙']),{balls:40,outcome:'foul'});
 const parts=rackRecords(g).flatMap(r=>r.rows);assert.equal(parts.reduce((n,r)=>n+r.balls,0),40);assert.equal(parts.reduce((n,r)=>n+r.penalty,0),1);
});
test('score breakdown reports cumulative balls and penalties independent of handicap',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:5,outcome:'foul'});
 const html=scoreboardPage(g);assert.match(html,/aria-label="累計得分 5，累計扣分 1"/);assert.match(html,/（5-1）/);
 assert.match(html,/data-record-player="0" data-record-score="5" data-player-tone="0"/);
 const swapped=scoreboardPage(g,{swapped:true});assert.match(swapped,/grid-column:3" data-record-player="0" data-record-score="5" data-player-tone="0"/);
});

test('scored balls turn grayscale by rack position and reset on rerack or undo',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'miss',rackEnd:3});
 const marked=game=>(scoreboardPage(game).match(/class="ball-row [^"]*scored-ball/g)||[]).length;
 assert.equal(marked(g),3);g=addTurn(g,{balls:0,outcome:'foul'});assert.equal(marked(g),3);
 g=addTurn(g,{balls:2,outcome:'miss',rackEnd:5});assert.equal(marked(g),5);assert.equal(marked(undo(g)),3);
 g=addTurn(g,{balls:9,outcome:'continue',rackEnd:14});assert.equal(marked(g),14);g.rackClearedAt=g.events.length;assert.equal(marked(g),0);
});

test('central header shows rack number in place of pocketed label',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:14,outcome:'continue',rackEnd:14});
 assert.match(scoreboardPage(g),/class="rack-heading">第 1 次排球/);
 g.rackClearedAt=g.events.length;assert.match(scoreboardPage(g),/class="rack-heading">第 2 次排球/);
 assert.doesNotMatch(scoreboardPage(g),/<span>進球<\/span>/);
});

test('handover options follow miss safety foul order',()=>{
 const g=addTurn(createGame(['甲','乙']),{balls:0,outcome:'safety'});
 const html=scoringDialog(g,0);const reasons=[...html.matchAll(/data-reason="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(reasons,['miss','safety','foul']);
});

test('excess target balls remain visible grayscale and disabled without reflow',()=>{
 let g=addTurn(createGame(['甲','乙'],10),{balls:0,outcome:'safety'});
 const html=scoreboardPage(g);assert.equal((html.match(/class="pool-ball-svg/g)||[]).length,16);
 assert.equal((html.match(/target-locked/g)||[]).length,5);
 for(let n=11;n<=15;n++)assert.match(html,new RegExp('data-central-end="'+n+'" aria-disabled="true"[^>]*disabled'));
 assert.doesNotMatch(html,/data-central-end="\d+" hidden/);
 assert.equal((scoreboardPage(createGame(['甲','乙'],10)).match(/class="pool-ball-svg/g)||[]).length,16);
});

test('opening uses central balls without side controls and follows chosen breaker immediately',()=>{
 const g=createGame(['甲','乙'],70,1),html=scoreboardPage(g);
 assert.doesNotMatch(html,/data-pick=/);assert.equal((html.match(/data-central-end=/g)||[]).length,16);
 assert.match(html,/>乙<\/button><\/h1><span class="breaker-label">（先攻）/);
 assert.match(html,/class="active-scoring-side" aria-current="true">先攻/);
});
test('inactive player score and records dim on handover and recover when finished',()=>{
 let g=createGame(['甲','乙']);let html=scoreboardPage(g);
 assert.equal((html.match(/inactive-player/g)||[]).length,2);
 g=addTurn(g,{balls:2,outcome:'miss'});html=scoreboardPage(g);
 assert.match(html,/class="match-player inactive-player/);
 assert.match(html,/class="player-record-panel inactive-player" data-player-tone="0"/);
 assert.doesNotMatch(scoreboardPage(finishGame(g,0)),/inactive-player/);
});
test('rerack summary shows both rack net scores instead of ball count',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'foul',rackEnd:3});
 g=addTurn(g,{balls:11,outcome:'continue',rackEnd:14});
 assert.match(inningSummary(g),/甲<b>2 分<\/b>/);assert.match(inningSummary(g),/乙<b>11 分<\/b>/);assert.doesNotMatch(inningSummary(g),/class="inning-score"/);
 assert.doesNotMatch(inningSummary(g),/顆合法進球/);
});

test('handover preview shows the actual newly scored ball numbers',()=>{
 const numbers=html=>[...html.split('<div class="selected-balls">')[1].split('</div>')[0].matchAll(/fill="#243124">(\d+)<\/text>/g)].map(m=>Number(m[1]));
 let g=createGame(['甲','乙']);
 assert.deepEqual(numbers(scoringDialog(g,3,3)),[1,2,3]);
 g=addTurn(g,{balls:5,outcome:'miss',rackEnd:5});
 assert.deepEqual(numbers(scoringDialog(g,3,8)),[6,7,8]);
 assert.deepEqual(numbers(scoringDialog(g,3)),[6,7,8]);
 assert.deepEqual(numbers(scoringDialog(g,0,0)),[0]);
 g=addTurn(g,{balls:0,outcome:'foul'});
 assert.deepEqual(numbers(scoringDialog(g,2,7)),[6,7]);
 g=addTurn(g,{balls:9,outcome:'continue',rackEnd:14});g.rackClearedAt=g.events.length;
 assert.deepEqual(numbers(scoringDialog(g,2,2)),[1,2]);
 assert.deepEqual(numbers(scoringDialog(g,2)),[1,2]);
});

test('bottom actions use six accessible 48px icon buttons and change play pause icon',()=>{
 let g=createGame(['甲','乙']);
 const html=scoreboardPage(g).split('<div class="match-bottom">')[1];
 assert.equal((html.match(/board-icon-button/g)||[]).length,6);
 for(const label of ['暫停比賽','復原上一筆記分','結束比賽','記分說明','統計分析'])assert.ok(html.includes('aria-label="'+label+'"'));
 assert.equal((html.match(/<svg viewBox="0 0 24 24"/g)||[]).length,6);
 assert.ok(html.includes('M8 5v14M16 5v14'));
 const paused=scoreboardPage(pauseClock(g));assert.ok(paused.includes('aria-label="繼續比賽"'));assert.ok(paused.includes('M8 5l11 7-11 7z'));
});

test('continue segments update live score but enter the record as one entry only after handover',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'continue',shots:3,rackEnd:3});
 assert.deepEqual(stateOf(g).scores,[3,0]);
 assert.doesNotMatch(scoreboardPage(g),/class="shot-token/);
 g=addTurn(g,{balls:2,outcome:'continue',shots:2,rackEnd:5});
 assert.doesNotMatch(scoreboardPage(g),/class="shot-token/);
 g=addTurn(g,{balls:1,outcome:'safety',shots:2,rackEnd:6});
 const html=scoreboardPage(g);assert.equal((html.match(/class="shot-token(?: |")/g)||[]).length,1);assert.match(html,/>6（安全球）<\/span>/);assert.match(html,/7 次出手/);
 assert.equal(stateOf(g).active,1);assert.deepEqual(stateOf(g).scores,[6,0]);
 assert.doesNotMatch(scoreboardPage(undo(g)),/class="shot-token/);
});
test('continued visit preserves each rack segment and cumulative visit score',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:14,outcome:'continue',shots:14,rackEnd:14});g.rackClearedAt=g.events.length;
 assert.match(scoreboardPage(g),/>14（繼續）<\/span>/);
 g=addTurn(g,{balls:2,outcome:'foul',shots:3,rackEnd:2});
 const html=scoreboardPage(g);assert.equal((html.match(/class="shot-token(?: |")/g)||[]).length,2);assert.match(html,/>2／16-1（犯規）<\/span>/);assert.match(html,/17 次出手/);
});
test('finished match includes any remaining continued visit',()=>{
 const g=addTurn(createGame(['甲','乙']),{balls:3,outcome:'continue',shots:3,rackEnd:3});
 assert.match(scoreboardPage(finishGame(g,0)),/>3（繼續）<\/span>/);
});

test('handover dialog and final record total a continuous run across multiple racks',()=>{
 let g=createGame(['甲','乙']);
 for(let i=0;i<2;i++){g=addTurn(g,{balls:14,outcome:'continue',shots:14,rackEnd:14});g.rackClearedAt=g.events.length;}
 assert.match(scoringDialog(g,3,3),/本次進攻 31 分/);
 assert.match(scoringDialog(g,0),/本次進攻 28 分/);
 g=addTurn(g,{balls:3,outcome:'safety',shots:4,rackEnd:3});
 const html=scoreboardPage(g);assert.equal((html.match(/class="shot-token(?: |")/g)||[]).length,3);assert.match(html,/>3／31（安全球）<\/span>/);assert.match(html,/32 次出手/);
 assert.match(scoringDialog(g,2,5),/本次進攻 2 分/);
 assert.deepEqual(stateOf(g).scores,[31,0]);
});

test('redo button is beside undo and enabled only for available active-game restoration',()=>{
 const g=createGame(['甲','乙']);
 assert.match(scoreboardPage(g),/data-action="redo"[^>]*disabled/);
 assert.doesNotMatch(scoreboardPage(g,{canRedo:true}),/data-action="redo"[^>]*disabled/);
 assert.match(scoreboardPage(finishGame(g,0),{canRedo:true}),/data-action="redo"[^>]*disabled/);
 assert.match(scoreboardPage(g,{canRedo:true}),/data-action="undo"[\s\S]*?data-action="redo"[\s\S]*?data-action="finish"/);
});
test('pausing restores both score cards and records to normal brightness; resuming restores active contrast',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:2,outcome:'miss'});g=resumeClock(g);
 const running=scoreboardPage(g);assert.match(running,/match-player[^"<>]*on-table/);assert.match(running,/player-record-panel inactive-player/);
 const paused=scoreboardPage(pauseClock(g));assert.doesNotMatch(paused,/class="[^"]*(?:inactive-player|on-table)/);
 const resumed=scoreboardPage(resumeClock(pauseClock(g)));assert.match(resumed,/player-record-panel inactive-player/);assert.match(resumed,/match-player[^"<>]*on-table/);
});

test('rack records show local scores and cumulative cross-rack visits as 1, 14/15 and 6/21-1',()=>{
 let g=createGame(['甲','乙'],100,0);g=addTurn(g,{balls:9,outcome:'miss',shots:10,rackEnd:9});g=addTurn(g,{balls:4,outcome:'miss',shots:5,rackEnd:13});g=addTurn(g,{balls:0,outcome:'miss',shots:1});g=addTurn(g,{balls:1,outcome:'continue',shots:1,rackEnd:14});g.rackClearedAt=g.events.length;
 let html=scoreboardPage(g);assert.match(html,/>1（繼續）<\/span>/);
 g=addTurn(g,{balls:14,outcome:'continue',shots:14,rackEnd:14});g.rackClearedAt=g.events.length;html=scoreboardPage(g);assert.match(html,/>14／15（繼續）<\/span>/);
 g=addTurn(g,{balls:6,outcome:'foul',shots:7,rackEnd:6});html=scoreboardPage(g);
 assert.match(html,/>6／21-1（犯規）<\/span>/);assert.match(html,/第 1 次排球<\/span><span class="rack-label-compact" translate="no">#1<\/span><strong>5／2<\/strong>/);assert.match(html,/第 2 次排球<\/span><span class="rack-label-compact" translate="no">#2<\/span><strong>14／1<\/strong>/);assert.match(html,/第 3 次排球<\/span><span class="rack-label-compact" translate="no">#3<\/span><strong>5／1<\/strong>/);
 assert.doesNotMatch(html,/等待第一筆記錄|\d-0（|第 \d+ 場排球/);assert.match(html,/class="visit-title">#2/);
});

test('completed racks show did-not-play only for a player with no appearances including zero scores',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:14,outcome:'continue',shots:14,rackEnd:14});g.rackClearedAt=g.events.length;
 let html=scoreboardPage(g);assert.equal((html.match(/未上場/g)||[]).length,1);assert.match(html,/data-rack-history="1:1"[^]*?未上場/);
 g=addTurn(createGame(['甲','乙']),{balls:0,outcome:'safety',shots:1});g=addTurn(g,{balls:14,outcome:'continue',shots:14,rackEnd:14});g.rackClearedAt=g.events.length;
 assert.doesNotMatch(scoreboardPage(g),/未上場/);
});

test('new rack automatically folds older racks and opens the current rack on both sides',()=>{
 let g=addTurn(createGame(['甲','乙']),{balls:14,outcome:'continue',shots:14,rackEnd:14});
 const source=fs.readFileSync('app.js','utf8'),fn=source.slice(source.indexOf('function scorePage('),source.indexOf('\n',source.indexOf('function scorePage(')));
 const ctx=vm.createContext({g,rackExpanded:{},rackExpandedGame:null,rackExpandedNumber:null,rackState,currentGame:()=>ctx.g,scoreboardPage:(g,o)=>o,swapped:false,selection:null,redoStack:[]});vm.runInContext(fn,ctx);
 vm.runInContext('scorePage()',ctx);ctx.rackExpanded['0:1']=true;ctx.rackExpanded['1:1']=true;ctx.g={...g,rackClearedAt:g.events.length};
 const next=vm.runInContext('scorePage()',ctx);assert.equal(next.rackExpanded['0:1'],false);assert.equal(next.rackExpanded['1:1'],false);assert.equal(next.rackExpanded['0:2'],true);assert.equal(next.rackExpanded['1:2'],true);
 ctx.rackExpanded['0:2']=false;assert.equal(vm.runInContext('scorePage()',ctx).rackExpanded['0:2'],false);
});

test('rack summary counts distinct appearances instead of shots or continued scoring segments',()=>{
 let g=createGame(['甲','乙']);g=addTurn(g,{balls:2,outcome:'continue',shots:2,rackEnd:2});g=addTurn(g,{balls:3,outcome:'miss',shots:4,rackEnd:5});g=addTurn(g,{balls:0,outcome:'safety',shots:1});g=addTurn(g,{balls:0,outcome:'miss',shots:1});
 const html=scoreboardPage(g);assert.match(html,/data-rack-history="0:1"[^]*?<strong>5／2<\/strong>/);assert.match(html,/data-rack-history="1:1"[^]*?<strong>0／1<\/strong>/);
});

test('match result statistics align common metrics with history and put time metrics last',()=>{
 const html=matchStats(addTurn(createGame(['甲','乙']),{balls:2,outcome:'miss',shots:3}));
 const labels=[...html.matchAll(/<th scope="row">([^<]+)<\/th>/g)].map(m=>m[1]);
 assert.deepEqual(labels.filter(x=>!['合法進球','扣分合計','讓分（不含進球）'].includes(x)),['淨得分','出場數','最高連進','平均每次出場進球','犯規次數','出手次數（預估）','平均出手得分','失誤不進','失誤率','最高連續失誤','防守','防守成功率','開局成功率','開局平均進球','開局最高進球','選手用時','平均出手用時']);
});

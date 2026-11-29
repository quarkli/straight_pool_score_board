import test from 'node:test';import assert from 'node:assert/strict';
import {splitMatchStorage,restoreMatchStorage} from './match-storage.js';
import {createGame,addTurn,pauseClock,resumeClock,finishGame,stateOf} from './engine.js';
const roundtrip=x=>JSON.parse(JSON.stringify(x));
test('refresh retains every event and exact timer of active and paused games without adding history',()=>{
 for(const paused of [false,true]){let g=resumeClock(createGame(['甲','乙'],70),1000);g=addTurn(g,{balls:5,outcome:'safety',shots:6,rackEnd:5},6000);if(paused)g=pauseClock(g,8000);
 const split=roundtrip(splitMatchStorage([g],g.id,new Map()));assert.equal(split.history.games.length,0);
 const restored=restoreMatchStorage(split.history,split.session);assert.equal(restored.current,g.id);assert.deepEqual(restored.games[0],g);
 }
});
test('pending win survives update fully intact and remains absent from confirmed history',()=>{
 let g=createGame(['甲','乙'],10);g=addTurn(g,{balls:10,outcome:'win',shots:10,rackEnd:10});
 const split=roundtrip(splitMatchStorage([g],g.id,new Map([[g.id,g]]))),restored=restoreMatchStorage(split.history,split.session);
 assert.equal(split.history.games.length,0);assert.equal(restored.current,g.id);assert.equal(restored.pendingResults.has(g.id),true);assert.deepEqual(restored.games[0].events,g.events);assert.deepEqual(stateOf(restored.games[0]).scores,[10,0]);
 const confirmed=splitMatchStorage(restored.games,g.id,new Map());assert.equal(confirmed.history.games.length,1);assert.equal(confirmed.session.games.length,0);
});
test('legacy histories migrate active games without dropping saved records or overwriting IDs',()=>{
 const active=createGame(['甲','乙'],70),finished=finishGame(createGame(['丙','丁']),0);
 const restored=restoreMatchStorage({schemaVersion:1,games:[finished,active]},null);assert.equal(restored.current,active.id);assert.equal(restored.games.length,2);
 const split=roundtrip(splitMatchStorage(restored.games,restored.current,restored.pendingResults));const again=restoreMatchStorage(split.history,split.session);assert.equal(again.games.length,2);assert.equal(again.current,active.id);assert.equal(split.history.games.length,1);
 const none=splitMatchStorage([],null,new Map());assert.equal(restoreMatchStorage(none.history,none.session).games.length,0);
});

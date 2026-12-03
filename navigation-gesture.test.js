import test from 'node:test';
import assert from 'node:assert/strict';
import {swipePage} from './navigation-gesture.js';
test('horizontal swipes follow navigation order without wrapping',()=>{
 assert.equal(swipePage({route:'score',dx:-100,dy:5,elapsed:250}), 'practice');
 assert.equal(swipePage({route:'history',dx:100,dy:5,elapsed:250}), 'stats');
 assert.equal(swipePage({route:'score',dx:100,dy:0,elapsed:250}),null);
 assert.equal(swipePage({route:'history',dx:-100,dy:0,elapsed:250}),null);
});
test('scrolls, taps, slow drags and tablet short swipes do not navigate',()=>{
 for(const gesture of [{dx:20,dy:1,elapsed:100},{dx:80,dy:60,elapsed:200},{dx:100,dy:0,elapsed:900},{dx:100,dy:0,elapsed:200,width:1000}])assert.equal(swipePage(gesture),null);
});

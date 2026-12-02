import test from 'node:test';import assert from 'node:assert/strict';
import {practiceIdleChoice} from './practice.js';
function clock(){let now=0,id=0;const tasks=new Map();return {schedule(fn,ms){tasks.set(++id,{fn,at:now+ms});return id;},cancel(id){tasks.delete(id);},tick(ms){now+=ms;for(const [id,t] of [...tasks])if(t.at<=now){tasks.delete(id);t.fn();}}};}
test('practice idle choice fires exactly once after five idle seconds',()=>{const c=clock();let calls=0;practiceIdleChoice(()=>calls++,c);c.tick(4999);assert.equal(calls,0);c.tick(1);assert.equal(calls,1);c.tick(5000);assert.equal(calls,1);});
test('practice interaction restarts timeout and manual choice or dismissal cancels it',()=>{const c=clock();let calls=0;const choice=practiceIdleChoice(()=>calls++,c);c.tick(4000);choice.reset();c.tick(4999);assert.equal(calls,0);c.tick(1);assert.equal(calls,1);const dismissed=practiceIdleChoice(()=>calls++,c);dismissed.dispose();dismissed.reset();c.tick(10000);assert.equal(calls,1);});

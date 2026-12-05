import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
test('cell whitespace triggers its score once and respects disabled and pre-match cells',()=>{
 let clicks=0;const cells=[false,true,null].map(disabled=>{const button=disabled===null?null:{disabled,click:()=>clicks++};return{button,querySelector:()=>button,classList:{toggle(){}}};});
 const source=fs.readFileSync('app.js','utf8').split('\n').find(line=>line.includes("querySelectorAll('.ball-row')"));
 vm.runInNewContext(source,{document:{querySelectorAll:()=>cells}});
 const blank={target:{closest:()=>null}};cells[0].onclick(blank);assert.equal(clicks,1);
 cells[0].onclick({target:{closest:()=>cells[0].button}});assert.equal(clicks,1);
 cells[1].onclick(blank);cells[2].onclick(blank);assert.equal(clicks,1);
});

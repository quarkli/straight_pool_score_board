import test from 'node:test';import assert from 'node:assert/strict';import {languages,validLanguage,translateText} from './i18n.js';import {translations} from './translations.js';
test('all languages have the same interface keys and valid persisted language fallback',()=>{for(const [code] of languages){assert.equal(validLanguage(code),code);if(code!=='zh-Hant')assert.deepEqual(Object.keys(translations[code]),Object.keys(translations.en));}assert.equal(validLanguage('bad'),'zh-Hant');});
test('translation matches long phrases first and can restore source Chinese',()=>{assert.equal(translateText('開局最高進球 / 最高連續失誤','en'),'Highest opening run / Longest miss streak');assert.equal(translateText('比賽進行時間 01:02:03','ja'),'試合経過時間 01:02:03');assert.equal(translateText('A 15 B 8','de'),'A 15 B 8');assert.equal(translateText('安全球','zh-Hant'),'安全球');});

import {untranslatedText} from './i18n.js';import {rules,cases,tableDiagram,rulesPage} from './rules.js';import fs from 'node:fs';
const catalog=JSON.parse(fs.readFileSync(new URL('./locale-source.json',import.meta.url)));
test('every catalogued source fragment has manually authored coverage in all six languages',()=>{
 for(const language of ['en','ja','de','pl','nl','sv'])for(const source of catalog){assert.equal(untranslatedText(source,language),'',`${language}: ${source}`);const output=translateText(source,language);if(language!=='ja')assert.ok(!/[\u3400-\u9fff]/.test(output),`${language}: ${output}`);}
});
test('all rule paragraphs and every racking case are translated without omitting numbers',()=>{
 for(const language of ['en','ja','de','pl','nl','sv'])for(const source of [...rules.flatMap(r=>r.slice(0,2)),...cases.flatMap(c=>[c.title,c.text])]){assert.equal(untranslatedText(source,language),'');const output=translateText(source,language);for(const n of source.match(/\d+/g)||[])assert.ok(output.includes(n),`${language}: missing ${n}`);}
});
test('long notes, validation errors and dynamic accessible names have translations',()=>{
 for(const language of ['en','ja','de','pl','nl','sv']){assert.equal(untranslatedText('編輯選手 A 姓名',language),'');assert.equal(untranslatedText('記至第 10 顆進球',language),'');assert.equal(untranslatedText('未達開球碰岸要求，已扣 2 分。',language),'');}
 assert.equal(translateText('This game is finished.','ja'),'この試合は終了済みです。');assert.equal(translateText('This game is finished.','zh-Hant'),'本場已結束。');
});

test('Traditional Chinese keeps rack labels, units and punctuation unchanged',()=>{for(const source of ['第 3 次排球',' 分 ✎','本次排球進球 2 分，犯規。'])assert.equal(translateText(source,'zh-Hant'),source);for(const language of ['en','ja','de','pl','nl','sv'])assert.ok(!translateText('第 3 次排球',language).includes('undefined'));assert.equal(translateText('記至第 10 顆進球','en'),'Record through ball 10');});

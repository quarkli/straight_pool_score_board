import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const scope='https://example.com/straight_pool_score_board/';
function worker(fetcher=async()=>{throw Error('offline')}){const handlers={},stored=new Map(),deleted=[];const context={URL,Request,fetch:fetcher,caches:{open:async()=>({addAll:async files=>{for(const request of files){assert.equal(request.cache,'reload');const file=new URL(request.url).pathname.replace('/straight_pool_score_board/','./');assert.ok(fs.existsSync(file));stored.set(request.url,{cached:true});}},match:async key=>stored.get(typeof key==='string'?key:key.url),put:async()=>{}}),keys:async()=>['other-app','straight-pool-app-old','straight-pool-app-20261205.130'],delete:async k=>deleted.push(k)},self:{registration:{scope},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}}};vm.runInNewContext(fs.readFileSync('sw.js','utf8'),context);return{handlers,stored,deleted};}
test('PWA manifest has scoped standalone launch and actual 192/512 PNG icons',()=>{const m=JSON.parse(fs.readFileSync('manifest.webmanifest'));assert.equal(m.scope,'./');assert.equal(m.display,'standalone');assert.match(m.start_url,/^\.\//);for(const icon of m.icons){const bytes=fs.readFileSync(icon.src),size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);}});
test('offline app shell is complete and running tabs retain their cached version',async()=>{const w=worker();let pending;await w.handlers.install({waitUntil:p=>pending=p});await pending;await w.handlers.activate({waitUntil:p=>pending=p});await pending;assert.deepEqual(w.deleted,[]);let response;w.handlers.fetch({request:{url:scope+'?source=pwa',method:'GET',mode:'navigate'},respondWith:p=>response=p,waitUntil:()=>{}});assert.deepEqual(await response,{cached:true});});
test('worker ignores unrelated origins, paths and writes',()=>{const w=worker();for(const request of [{url:'https://other.example/',method:'GET'},{url:'https://example.com/another-app/',method:'GET'},{url:scope,method:'POST'}])w.handlers.fetch({request,respondWith:()=>assert.fail('unrelated request intercepted')});});

test('online app navigation revalidates HTTP cache rather than accepting a fresh stale page',async()=>{
 let options;const w=worker(async(request,init)=>{options=init;return {ok:true,clone:()=>({online:true})};});let response;
 w.handlers.fetch({request:{url:scope,method:'GET',mode:'navigate'},respondWith:p=>response=p,waitUntil:()=>{}});
 assert.equal((await response).ok,true);assert.equal(options.cache,'no-cache');
});

test('cached startup does not wait for a hung network request',async()=>{
 let calls=0;const w=worker(()=>{calls++;return new Promise(()=>{});});let install;w.handlers.install({waitUntil:p=>install=p});await install;
 let response;w.handlers.fetch({request:{url:scope,method:'GET',mode:'navigate'},respondWith:p=>response=p,waitUntil:()=>{}});
 assert.deepEqual(await response,{cached:true});assert.equal(calls,0);
});
test('prepared update prompts instead of automatically reloading a running match',()=>{
 const code=fs.readFileSync('pwa.js','utf8');
 const handlers={},elements=[];let reloads=0;
 const element=()=>({setAttribute(){},append(){},remove(){},className:'',textContent:''});
 const context={URL,Date,location:{reload:()=>reloads++},window:{addEventListener(){},matchMedia:()=>({matches:false})},document:{readyState:'loading',querySelector:()=>null,createElement:()=>{const el=element();elements.push(el);return el;},body:{append(){}},addEventListener(){}},navigator:{serviceWorker:{controller:{},addEventListener:(name,fn)=>handlers[name]=fn}}};
 vm.runInNewContext(code.replace(/export /g,'').replace(/import.meta.url/g,JSON.stringify(scope+'pwa.js')),context);
 handlers.controllerchange();assert.equal(reloads,0);assert.equal(elements[2].textContent,'立即更新');elements[3].onclick();assert.equal(reloads,0);elements[2].onclick();assert.equal(reloads,1);
});

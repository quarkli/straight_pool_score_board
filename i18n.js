import {translations} from './translations.js?v=20261203.122';
export const languages=[['zh-Hant','繁體中文'],['en','English'],['ja','日本語'],['de','Deutsch'],['pl','Polski'],['nl','Nederlands'],['sv','Svenska']];
const KEY='straight-pool-language';
export function validLanguage(value){return languages.some(([code])=>code===value)?value:'zh-Hant';}
const patterns=new Map();
export function translateText(text,language){
 const dictionary=translations[language];if(!dictionary)return text;
 let pattern=patterns.get(language);if(!pattern){const keys=Object.keys(dictionary).sort((a,b)=>b.length-a.length);pattern=new RegExp(keys.map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');patterns.set(language,pattern);}
 if(text.length>80&&/[\u3400-\u9fff]/.test(text))return text;
 if(dictionary[text.trim()])return text.replace(text.trim(),dictionary[text.trim()]);
 const rack=text.match(/^(\s*)第\s*(\d+)\s*次排球(\s*)$/);if(rack)return rack[1]+dictionary['次排球']+' '+rack[2]+rack[3];
 if(/^\s*分\s*[✎]?\s*$/.test(text))return text.replace('分',language==='ja'?'点':language==='en'?' pts':'');
 // Unknown sentences retain their source instead of mixing translated fragments with Chinese.
 if(/[\u3400-\u9fff]/.test(text.replace(pattern,'')))return text;
 return text.replace(pattern,k=>dictionary[k]);
}
export function installLanguages(){
 let language='zh-Hant';try{language=validLanguage(localStorage.getItem(KEY));}catch{}
 const originals=new WeakMap(),attributes=new WeakMap();
 const header=document.querySelector('header'),brand=header.querySelector('.brand');
 const button=document.createElement('button');button.type='button';button.className='language-button';button.setAttribute('aria-label','Language / 語言');button.title='Language / 語言';button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h12M9 2v2M5 4c1 5 4 8 9 10M13 4c-1 5-4 8-10 11M13 21l4-10 4 10M14.5 17h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';brand.after(button);
 const dialog=document.createElement('dialog');dialog.className='language-dialog';dialog.setAttribute('aria-labelledby','language-title');dialog.innerHTML='<div class="dialog-head"><h2 id="language-title">Language / 語言</h2><button type="button" class="dialog-close" aria-label="Close / 關閉">×</button></div><div class="language-options">'+languages.map(([code,label])=>`<button type="button" lang="${code}" data-language="${code}">${label}</button>`).join('')+'</div><p class="language-note"></p>';document.body.append(dialog);
 const notice={en:'Interface translation. Detailed rules, diagrams and explanatory notes retain their Traditional Chinese source where a translation is not yet available.',ja:'画面表示を翻訳します。未翻訳の詳細ルール・図解・説明文は繁体字中国語の原文を表示します。',de:'Oberflächenübersetzung. Noch nicht übersetzte Detailregeln, Diagramme und Hinweise bleiben im traditionellen Chinesisch.',pl:'Tłumaczenie interfejsu. Nieprzetłumaczone szczegółowe zasady, diagramy i objaśnienia pozostają w tradycyjnym chińskim.',nl:'Interfacevertaling. Nog niet vertaalde regels, diagrammen en toelichtingen blijven in traditioneel Chinees.',sv:'Gränssnittsöversättning. Detaljerade regler, diagram och förklaringar som ännu inte översatts visas på traditionell kinesiska.','zh-Hant':'語言設定保存在此裝置。尚未翻譯的詳細規則、圖解與說明保留繁體中文原文。'};
 const protectedNames=()=>{const names=new Set();for(const key of ['straight-pool-v1','straight-pool-session-v1','straight-pool-practice-v1'])try{const data=JSON.parse(localStorage.getItem(key)||'null');for(const g of data?.games||[])for(const n of g.players||[])names.add(n);for(const s of data?.sessions||[])names.add(s.name);}catch{}return names;};
 let observer;
 function apply(){
 observer?.disconnect();document.documentElement.lang=language;const names=protectedNames();
 const skip=node=>node.parentElement?.closest('script,style,textarea,input,.language-dialog,.language-button,.name,.box-player strong,[data-action="rename"],[data-edit-name]');
 const translate=source=>{if(names.has(source.trim()))return source;const saved=[];let value=source;for(const name of [...names].filter(Boolean).sort((a,b)=>b.length-a.length))if(value.includes(name)){const token=`\uE000${saved.length}\uE001`;saved.push(name);value=value.split(name).join(token);}value=translateText(value,language);return value.replace(/\uE000(\d+)\uE001/g,(_,i)=>saved[Number(i)]);};
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let node;while((node=walker.nextNode())){if(skip(node))continue;let entry=originals.get(node);if(!entry||node.nodeValue!==entry.output)entry={source:node.nodeValue};entry.output=translate(entry.source);originals.set(node,entry);if(node.nodeValue!==entry.output)node.nodeValue=entry.output;}
 for(const element of document.querySelectorAll('[aria-label],[title],[placeholder]')){if(element.closest('.language-dialog,.language-button'))continue;let map=attributes.get(element)||{};for(const key of ['aria-label','title','placeholder']){if(!element.hasAttribute(key))continue;let entry=map[key];const value=element.getAttribute(key);if(!entry||value!==entry.output)entry={source:value};entry.output=translate(entry.source);map[key]=entry;if(value!==entry.output)element.setAttribute(key,entry.output);}attributes.set(element,map);}
 for(const b of dialog.querySelectorAll('[data-language]'))b.setAttribute('aria-pressed',String(b.dataset.language===language));dialog.querySelector('.language-note').textContent=notice[language];document.title=language==='zh-Hant'?'14.1｜連續撞球計分室':'14.1 | '+translations[language]['連續撞球'];
 observer?.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','title','placeholder']});
 }
 observer=new MutationObserver(apply);button.onclick=()=>{apply();dialog.showModal();};dialog.querySelector('.dialog-close').onclick=()=>dialog.close();dialog.querySelectorAll('[data-language]').forEach(b=>b.onclick=()=>{language=b.dataset.language;try{localStorage.setItem(KEY,language);}catch{}apply();dialog.close();});apply();
}

import {validateHistory} from './engine.js?v=20261129.105';
export function splitMatchStorage(games,current,pendingResults){
 const pendingIds=[...pendingResults.keys()];
 return {history:{schemaVersion:1,app:'straight_pool_score_board',games:games.filter(g=>g.status==='finished'&&!pendingResults.has(g.id))},session:{schemaVersion:1,current,pendingIds,games:games.filter(g=>g.status==='active'||pendingResults.has(g.id))}};
}
export function restoreMatchStorage(history,session){
 const archived=history?validateHistory(history):[],live=session?validateHistory(session):[];
 const merged=new Map(archived.map(g=>[g.id,g]));for(const g of live)merged.set(g.id,g);
 const games=[...merged.values()],pendingResults=new Map(live.filter(g=>session.pendingIds?.includes(g.id)&&g.status==='finished').map(g=>[g.id,g]));
 const current=games.some(g=>g.id===session?.current&&(g.status==='active'||pendingResults.has(g.id)))?session.current:games.find(g=>g.status==='active'||pendingResults.has(g.id))?.id||null;
 return {games,current,pendingResults};
}

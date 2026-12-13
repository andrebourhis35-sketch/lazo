// Same parser for the canvas, the dry run and the WhatsApp webhook.
export const folded = value => String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
export const phrases = value => [...new Set(String(value??'').split(/[,\n]/).map(folded).filter(Boolean))];
export function cleanRules(raw={}) {
  const str=(key,max)=>{
    const v=raw[key]??'';
    if(typeof v!=='string'||v.length>max)throw Error('Campo de activación inválido.');
    return v.trim();
  };
  const num=(key,def,min,max)=>{
    const v=Number(raw[key]??def);
    if(!Number.isInteger(v)||v<min||v>max)throw Error('Usa valores enteros en prioridad y peso.');
    return v;
  };
  const ads=phrases(str('ads',2200));
  if(ads.length>50||ads.some(a=>!/^\d{1,40}$/.test(a)))throw Error('Usa hasta 50 IDs de anuncios numéricos.');
  const country=str('country',2).toUpperCase();
  if(country&&!/^[A-Z]{2}$/.test(country))throw Error('Usa dos letras para el país.');
  const from=str('from',5),to=str('to',5);
  if((from||to)&&(![from,to].every(v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v))||from>=to))
    throw Error('Revisa el horario de seguimiento.');
  return {folder:str('folder',60),country,ads:ads.join(', '),priority:num('priority',0,0,99),repeat:raw.repeat!==false,
    fallback:raw.fallback===true,experiment:str('experiment',50),weight:num('weight',1,1,100),from,to};
}
export function entry(graph){
  const start=graph.nodes.find(n=>n.data.kind==='trigger')?.data;
  const rules=cleanRules(start?.rules);
  return {...rules,terms:phrases(start?.value),adIds:phrases(rules.ads)};
}
export function collision(a,b){
  if(a.priority!==b.priority)return false;
  const sameGroup=folded(a.experiment)&&folded(a.experiment)===folded(b.experiment);
  if(sameGroup)return false;
  return a.fallback&&b.fallback||a.adIds.some(id=>b.adIds.includes(id))||a.terms.some(t=>b.terms.includes(t));
}
export function matchEntry(rules,text,adId){
  const value=folded(text);
  if(adId&&rules.adIds.includes(adId))return {rank:3,detail:'ID de anuncio',length:0};
  const term=rules.terms.filter(t=>value.includes(t)).sort((a,b)=>b.length-a.length)[0];
  if(term)return {rank:2,detail:'Frase «'+term+'»',length:term.length};
  if(rules.fallback)return {rank:1,detail:'Bienvenida de la línea',length:0};
  return null;
}
export function candidates(items,text,adId){
  const ranked=items.map(item=>({...item,match:matchEntry(item.rules,text,adId)})).filter(x=>x.match);
  const compare=(a,b)=>b.match.rank-a.match.rank||b.rules.priority-a.rules.priority||b.match.length-a.match.length;
  ranked.sort(compare);
  return ranked.filter(item=>!compare(ranked[0],item));
}
// Lima, Quito and Panama share UTC-5. Only follow-ups are deferred.
export function scheduledAt(time,rules){
  if(!rules?.from||!rules.to)return time;
  const day=86400000;
  const base=Math.floor((time-5*3600000)/day)*day+5*3600000;
  const at=v=>base+(Number(v.slice(0,2))*60+Number(v.slice(3)))*60000;
  return time<at(rules.from)?at(rules.from):time>=at(rules.to)?at(rules.from)+day:time;
}

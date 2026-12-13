import {entry,folded,collision,candidates} from './routing.js';
import {digest,now,requireThat} from './core.js';

export function flowRouter(store,wa){
  function check(company,id,graph,numbers){
    const rules=entry(graph);
    requireThat(rules.terms.length<=50&&rules.terms.every(term=>term.length<=200),'Usa hasta 50 frases de 200 caracteres cada una.');
    requireThat(rules.terms.length||rules.adIds.length||rules.fallback,'Define frases o anuncios o activa la bienvenida de la línea.');
    const signature=(x,lines)=>JSON.stringify([[...x.terms].sort(),[...x.adIds].sort(),x.fallback,x.priority,x.repeat,[...lines].sort()]);
    for(const other of store.all('SELECT published,published_numbers FROM flows WHERE company_id=? AND active=1 AND id<>?',company,id)){
      const live=JSON.parse(other.published),r=entry(live),lines=JSON.parse(other.published_numbers);
      if(rules.experiment&&folded(r.experiment)===folded(rules.experiment)){
        requireThat(signature(rules,numbers)===signature(r,lines),'Las variantes de una prueba deben compartir números, activadores, repetición y prioridad.',409);
      }
      if(!numbers.some(n=>lines.includes(n)))continue;
      requireThat(!collision(rules,r),'Activador repetido con «'+live.name+'». Cambia la prioridad o agrupa las variantes en una prueba A/B.',409);
    }
  }
  function versions(company,id,revision){
    requireThat(store.get('SELECT 1 FROM flows WHERE company_id=? AND id=?',company,id),'Flujo no encontrado.',404);
    if(revision){
      const row=store.get('SELECT * FROM flow_versions WHERE flow_id=? AND revision=?',id,Number(revision));
      requireThat(row,'Versión no encontrada.',404);
      return {graph:JSON.parse(row.graph),phoneIds:JSON.parse(row.numbers)};
    }
    return {versions:store.all('SELECT revision,created FROM flow_versions WHERE flow_id=? ORDER BY revision DESC LIMIT 100',id)};
  }
  function route(company,phoneId,body,adId,customer,saveAssignment=false){
    const available=store.all(`SELECT f.* FROM flows f, json_each(f.published_numbers) n
      WHERE f.company_id=? AND f.active=1 AND n.value=? ORDER BY f.id`,company,phoneId)
      .map(row=>({row,rules:entry(JSON.parse(row.published))}));
    const options=candidates(available,body,adId);
    if(!options.length)return {reason:'Ningún activador publicado coincide en esta línea.'};
    const group=folded(options[0].rules.experiment);
    if(options.length>1&&(!group||options.some(o=>folded(o.rules.experiment)!==group)))
      return {reason:'Hay un empate entre activadores. Ajusta la prioridad.',ambiguous:true};
    let chosen=options[0];
    if(group){
      const key=digest(customer);
      const assigned=store.get('SELECT flow_id FROM flow_assignments WHERE company_id=? AND experiment=? AND customer=?',company,group,key);
      if(assigned){
        chosen=options.find(x=>x.row.id===assigned.flow_id);
        if(!chosen)return {reason:'La variante del cliente está pausada. Revisión manual.',ambiguous:true};
      }else{
        let n=parseInt(digest(company+':'+group+':'+key).slice(0,8),16)%options.reduce((sum,o)=>sum+o.rules.weight,0);
        chosen=options.find(o=>(n-=o.rules.weight)<0);
        if(saveAssignment)store.run('INSERT INTO flow_assignments VALUES(?,?,?,?,?)',company,group,key,chosen.row.id,now());
      }
    }
    return {...chosen,reason:chosen.match.detail+(group?' · A/B '+chosen.rules.experiment:'')};
  }
  function preview(company,data){
    const {phoneId,body='',adId='',customer='simulador'}=data;
    requireThat(store.numbers(company).some(n=>n.phone_id===phoneId)&&[body,adId,customer].every(s=>typeof s==='string'&&s.length<=4000),'Elige una línea e indica el mensaje de prueba.');
    const {row,reason}=route(company,phoneId,body,adId,customer||'simulador');
    return {name:row?JSON.parse(row.published).name:null,reason,ready:wa.credentials(company,phoneId)?.ready};
  }
  function metrics(company){
    const counts=(all)=>store.all(`SELECT r.flow_id,${all?"''":"c.phone_id"} AS phone_id,COUNT(DISTINCT c.phone) customers,
      COUNT(DISTINCT r.id) runs,COUNT(DISTINCT CASE WHEN r.state='done' THEN r.id END) finished,
      COUNT(DISTINCT CASE WHEN r.state IN ('failed','interrupted') THEN r.id END) failed,
      COUNT(DISTINCT CASE WHEN o.confirmed_at IS NOT NULL THEN c.phone END) buyers
      FROM flow_runs r JOIN contacts c ON c.company_id=r.company_id AND c.id=r.contact_id
      LEFT JOIN flow_orders o ON o.company_id=r.company_id AND COALESCE(o.origin_run,o.run_id)=r.id
      WHERE r.company_id=? GROUP BY r.flow_id${all?'':',c.phone_id'}`,company);
    return [...counts(false),...counts(true)];
  }
  return {check,versions,route,metrics,preview};
}

import { mountMetaSignup } from './meta-signup.js?v=20261123-multinumero';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const when=value=>value?new Intl.DateTimeFormat('es-PE',{dateStyle:'short',timeStyle:'short'}).format(new Date(value)):'Sin eventos todavía';

export function mountConnections(root,{connection:c,api,notice,isCurrent,onSaved,onSelect}) {
  const numbers=c.numbers||[];
  const number=n=>n.number||'ID Meta …'+n.phoneId.slice(-6);
  const name=n=>[n.alias,number(n)].filter(Boolean).join(' · ');
  const modeName=n=>n.mode==='paused'?'Envíos pausados':n.mode==='live'?'Comercial':n.testOnly?'Solo pruebas':'Manual';
  const quality=q=>({GREEN:'Alta',YELLOW:'Media',RED:'Baja',UNKNOWN:'Sin calificación'}[q]||'Sin consultar');
  root.innerHTML=`<div class="crm-intro"><div><span class="eyebrow">WHATSAPP CLOUD API</span><h2>Números de WhatsApp</h2><p class="muted">Conecta los números de este espacio. Podrás filtrar sus conversaciones y elegir cuáles atiende cada flujo.</p></div></div>
  ${numbers.length?`<section class="lines-card" aria-label="Líneas de este espacio">
    <div class="lines-heading"><strong>${numbers.length} ${numbers.length===1?'línea':'líneas'} · WhatsApp Cloud API</strong><button type="button" class="send" data-line="new">+ Conectar número</button></div>
    <div class="table-scroll"><table><thead><tr><th>Número y alias</th><th>Recepción</th><th>Envíos</th><th>Último evento</th><th>Calidad de Meta</th><th>Flujos activos</th><th>Acción</th></tr></thead>
    <tbody>${numbers.map(n=>`<tr class="${n.phoneId===c.phoneId?'line-selected':''}">
      <td><strong>${esc(n.alias||number(n))}</strong>${n.alias?`<small>${esc(number(n))}</small>`:''}</td>
      <td data-field="Recepción">${n.webhookAt?'Con eventos':n.verified?'URL verificada':'Pendiente'}</td>
      <td data-field="Envíos"><span class="line-pill" data-mode="${esc(n.mode)}">${esc(modeName(n))}</span></td>
      <td data-field="Último evento">${when(n.webhookAt)}</td><td data-field="Calidad">${quality(n.quality)}${n.qualityAt?`<small>${when(n.qualityAt)}</small>`:''}</td>
      <td data-field="Flujos activos">${Number(n.activeFlows)||0}</td><td><button type="button" class="secondary" data-line="${esc(n.phoneId)}">Configurar</button></td></tr>`).join('')}</tbody></table></div>
    <p class="muted">El estado de recepción indica si llegó algún evento de Meta. Iniciar un chat fuera de la ventana de atención requiere una plantilla aprobada.</p>
  </section>`:''}
  <div class="settings-grid">
    <section class="settings-card"><h2>Números conectados</h2>
      <label>Conexión para revisar o editar<select id="wa-number">
        <option value="new">Agregar otro número</option>
        ${numbers.map(n=>`<option value="${esc(n.phoneId)}" ${n.phoneId===c.phoneId?'selected':''}>${esc(name(n))}</option>`).join('')}
      </select></label>
      ${!numbers.length?'<p class="muted">Todavía no hay números vinculados a este espacio.</p>':''}
      ${c.configured?`
      ${c.isOwner?`<form id="line-settings"><label>Alias para tu equipo<input name="alias" maxlength="50" value="${esc(c.alias)}" placeholder="Ej. Ventas Perú"></label>
      <label>Envíos desde esta línea<select name="mode">
      ${c.canTest||c.mode==='default'?`<option value="default" ${c.mode==='default'?'selected':''}>${c.canTest?'Prueba · solo el destinatario autorizado':'Manual · automatizaciones desactivadas'}</option>`:''}
      <option value="paused" ${c.mode==='paused'?'selected':''}>Pausar todos los envíos</option>
      <option value="live" ${c.mode==='live'?'selected':''} ${!c.webhookVerified||!c.checkedAt||!c.hasAppSecret?'disabled':''}>Comercial · atender clientes</option></select></label>
      <p class="muted">El modo comercial habilita los flujos activos para clientes reales de este número. La pausa conserva la recepción.</p>
      <button class="send" type="submit">Guardar línea</button></form>`:''}
      <button type="button" class="secondary" id="line-quality">Consultar calidad en Meta</button>`:''}
    </section>
    <section class="settings-card" id="meta-signup"></section>
    <details class="settings-card"><summary>Conexión manual avanzada</summary><h2>Credenciales de Meta</h2>
      <p class="muted">${c.configured?'API guardada. Puedes renovar sus credenciales; los identificadores pertenecen a esta conexión.':'Introduce las credenciales de una API que ya tengas configurada en Meta.'}</p>
      <form id="wa-connect" autocomplete="off">
        <label>Identificador del número (Phone Number ID)<input name="phoneId" inputmode="numeric" pattern="[0-9]+" maxlength="50" value="${esc(c.phoneId)}" ${c.configured?'readonly':''} required></label>
        <label>Cuenta de WhatsApp Business (WABA ID)<input name="wabaId" inputmode="numeric" pattern="[0-9]+" maxlength="50" value="${esc(c.wabaId)}" ${c.configured?'readonly':''} required></label>
        <label>Versión de Graph API<input name="graphVersion" pattern="v[0-9]+[.][0-9]+" maxlength="12" value="${esc(c.graphVersion)}" placeholder="La que aparece en tu panel de Meta, por ejemplo v25.0" required></label>
        <label>Token de acceso<input name="accessToken" type="password" autocomplete="new-password" maxlength="4096" ${c.configured?'':'required'} placeholder="${c.configured?'Guardado · vacío conserva el actual':'Pega el token únicamente aquí'}"></label>
        <label>Secreto de la app de Meta<input name="appSecret" type="password" autocomplete="new-password" maxlength="256" ${c.hasAppSecret?'':'required'} placeholder="${c.hasAppSecret?'Guardado · vacío conserva el actual':'Necesario para validar los mensajes entrantes'}"></label>
        <p class="muted">Encontrarás los identificadores y el token en Meta Developers → tu app → WhatsApp → Configuración de la API. El secreto está en Configuración de la app → Básica. Se guardan cifrados en el servidor.</p>
        <button class="send" type="submit">Comprobar con Meta y guardar</button>
        <p id="wa-result" role="status" aria-live="polite" class="muted"></p>
      </form>
      <p class="muted">Esto comprueba el acceso a la cuenta y al número. No envía mensajes, no registra ni migra el número desde otro proveedor.</p>
    </details>
    <section class="settings-card"><h2>Recepción y estado</h2>
      ${c.configured?`<dl><dt>Acceso a la cuenta comprobado</dt><dd>${when(c.checkedAt)}</dd><dt>URL verificada por Meta</dt><dd>${c.webhookVerified?'Sí':'Pendiente'}</dd><dt>Secreto de la app</dt><dd>${c.hasAppSecret?'Guardado':'Pendiente'}</dd><dt>Último evento recibido</dt><dd>${when(c.webhookAt)}</dd></dl>
      <p class="muted">${c.mode==='paused'?'Los envíos de esta línea están pausados.':c.testOnly?'Modo de prueba: los envíos siguen limitados al destinatario autorizado.':'El envío depende de los permisos de Meta y de la ventana de atención.'}</p>
      <label>URL de devolución de llamada<input readonly value="${esc(c.callbackUrl)}"></label>
      <label>Token de verificación<input id="wa-verify" type="password" readonly value="${esc(c.verifyToken)}"></label>
      <button class="secondary" id="wa-reveal" type="button">Mostrar token de verificación</button>
      <ol><li>En Meta, abre WhatsApp → Configuración y guarda esta URL y el token de verificación.</li><li>Suscríbete al campo <strong>messages</strong>.</li><li>Vuelve aquí y vincula la app a la cuenta.</li></ol>
      <button class="secondary" id="wa-subscribe" type="button">Vincular app a esta cuenta</button>
      <p id="wa-subscribe-result" class="muted" role="status" aria-live="polite"></p>
      <p class="muted">Después, envía un mensaje desde tu WhatsApp al número conectado y comprueba que aparece en Conversaciones. Una comprobación de credenciales no acredita la entrega de mensajes.</p>`:'<p class="muted">Guarda primero las credenciales para obtener la URL y el token de verificación. Después podrás configurar la recepción en Meta.</p>'}
    </section>
  </div>`;
  for(const btn of root.querySelectorAll?.('[data-line]')||[])btn.onclick=async()=>{
    if(!isCurrent())return;
    try{await onSelect(btn.dataset.line);root.querySelector(btn.dataset.line==='new'?'#meta-signup':'#wa-number')?.scrollIntoView({block:'center'});}
    catch(error){notice(error.message,true);}
  };
  const line=root.querySelector('#line-settings');
  if(line)line.onsubmit=async event=>{
    event.preventDefault();if(!isCurrent())return;
    const {alias,mode}=Object.fromEntries(new FormData(line));
    if(mode!==c.mode&&!window.confirm(`${name(c)}\n${mode==='live'?'Los flujos activos podrán responder a clientes reales.':'Cambiará el modo de envío.'} Se cancelarán los recorridos pendientes de esta línea, incluidos los que esperan un pago. Los pedidos se conservarán. ¿Continuar?`))return;
    line.inert=true;
    try{
      await api('/whatsapp/line',{method:'PUT',body:{phoneId:c.phoneId,alias,mode,previous:c.mode,confirmLive:mode==='live'}});
      if(isCurrent()){notice('Línea actualizada.');await onSaved(c.phoneId);}
    }catch(error){if(isCurrent())notice(error.message,true);}
    finally{line.inert=false;}
  };
  const check=root.querySelector('#line-quality');
  if(check)check.onclick=async()=>{
    if(!isCurrent())return;check.disabled=true;
    try{
      const data=await api('/whatsapp/quality?phoneId='+encodeURIComponent(c.phoneId),{method:'POST',body:{}});
      if(isCurrent()){notice('Calidad de Meta · '+quality(data.quality));await onSaved(c.phoneId);}
    }catch(error){if(isCurrent())notice(error.message,true);}
    finally{check.disabled=false;}
  };
  const select=root.querySelector('#wa-number');
  if(select)select.onchange=()=>onSelect(select.value).catch(error=>notice(error.message,true));
  const meta=root.querySelector('#meta-signup');
  if(meta)mountMetaSignup(meta,{api,notice,isCurrent,onSaved,connection:c});
  const form=root.querySelector('#wa-connect');
  form.onsubmit=async event=>{
    event.preventDefault();if(!isCurrent())return;
    const button=form.querySelector('button'),result=root.querySelector('#wa-result');
    button.disabled=true;form.inert=true;result.textContent='Comprobando el acceso con Meta…';
    try {
      const data=Object.fromEntries(new FormData(form));
      for(const key of Object.keys(data))data[key]=data[key].trim();
      const saved=await api('/whatsapp',{method:'PUT',body:data});
      // Never retain credential fields after a successful save, even if the view changed.
      form.elements.accessToken.value='';form.elements.appSecret.value='';
      if(!isCurrent())return;
      notice('Credenciales comprobadas con Meta y guardadas. Revisa el estado de recepción.');await onSaved(saved.phoneId);
    } catch(error){if(isCurrent()){result.textContent=error.message;notice(error.message,true);}}
    finally{button.disabled=false;form.inert=false;}
  };
  const reveal=root.querySelector('#wa-reveal');
  if(reveal)reveal.onclick=()=>{const field=root.querySelector('#wa-verify');field.type=field.type==='password'?'text':'password';reveal.textContent=field.type==='password'?'Mostrar token de verificación':'Ocultar token de verificación';};
  const subscribe=root.querySelector('#wa-subscribe');
  if(subscribe)subscribe.onclick=async()=>{
    if(!isCurrent())return;subscribe.disabled=true;
    const result=root.querySelector('#wa-subscribe-result');result.textContent='Vinculando…';
    try {await api('/whatsapp/subscribe?phoneId='+encodeURIComponent(c.phoneId),{method:'POST',body:{}});if(isCurrent())result.textContent='Meta confirmó la suscripción de la app a la cuenta. Comprueba ahora un mensaje entrante real.';}
    catch(error){if(isCurrent())result.textContent=error.message;}
    finally{subscribe.disabled=false;}
  };
}

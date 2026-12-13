import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { openStore } from './store.js';
import { authentication } from './auth.js';
import { whatsapp } from './whatsapp.js';
import { HttpError, requireThat, digest } from './core.js';
import { workspaceTools } from './workspace.js';
import { mediaLimits } from './media.js';
import { mailService } from './mail.js';
import { automationFlows } from './flows.js';
import { flowAI } from './flow-ai.js';
import { salesDashboard } from './sales-dashboard.js';
import { salesCatalog } from './sales-catalog.js';
import { embeddedSignup } from './embedded-signup.js';

const root=fileURLToPath(new URL('../public/',import.meta.url));
const assets={
  '/app/':['index.html','text/html; charset=utf-8'], '/app/app.js':['app.js','text/javascript; charset=utf-8'],
  '/app/app.css':['app.css','text/css; charset=utf-8'],
  '/app/chat-compact.css':['chat-compact.css','text/css; charset=utf-8'],
  '/app/connections-ui.js':['connections-ui.js','text/javascript; charset=utf-8'],
  '/app/meta-signup.js':['meta-signup.js','text/javascript; charset=utf-8'],
  '/app/sales-ui.js':['sales-ui.js','text/javascript; charset=utf-8'],
  '/app/sales-globe.js':['sales-globe.js','text/javascript; charset=utf-8'],
  '/app/sales-map.js':['sales-map.js','text/javascript; charset=utf-8'],
  '/app/sales.css':['sales.css','text/css; charset=utf-8'],
  '/app/work-ui.js':['work-ui.js','text/javascript; charset=utf-8'],
  '/app/visual-preview.js':['visual-preview.js','text/javascript; charset=utf-8'],
  '/app/visual-preview.css':['visual-preview.css','text/css; charset=utf-8'],
  '/app/workspace-theme.js':['workspace-theme.js','text/javascript; charset=utf-8'],
  '/app/marca-volumen.svg':['marca-volumen.svg','image/svg+xml'],
  '/app/styles.css':['styles.css','text/css; charset=utf-8'],
  '/app/crm.css':['crm.css','text/css; charset=utf-8'],
  '/app/marca.svg':['marca.svg','image/svg+xml']
};
const headers={ 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
  'Content-Security-Policy':"default-src 'self'; script-src 'self' https://connect.facebook.net; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' blob:; media-src blob:; connect-src 'self' https://graph.facebook.com https://www.facebook.com https://connect.facebook.net; frame-src https://www.facebook.com https://web.facebook.com https://staticxx.facebook.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
export function createServer(config,{store=openStore(config.database),fetchImpl=fetch,mailTransportFactory}={}) {
  const catalog=salesCatalog(store);
  const mail=mailService(store,config,mailTransportFactory);
  let flows;
  const auth=authentication(store,config,mail),wa=whatsapp(store,config,fetchImpl,message=>flows.enqueue(message)),workspace=workspaceTools(store);
  const ai=flowAI(store,config,fetchImpl);
  flows=automationFlows(store,wa,ai);
  const signup=embeddedSignup(store,config,wa,fetchImpl);
  let fileUploads=0;
  const origin=new URL(config.origin);
  const cookieName=config.secureCookies?'__Host-lazo_session':'lazo_dev_session';
  const cookie=(value,expire=false)=>`${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; ${config.secureCookies?'Secure; ':''}Max-Age=${expire?0:43200}`;
  const response=(res,status,data,type='application/json; charset=utf-8',extra={})=>{
    res.writeHead(status,{...headers,'Content-Type':type,...extra});res.end(type.startsWith('application/json')?JSON.stringify(data):data);
  };
  async function raw(req,max=64*1024) {
    const chunks=[];let size=0;
    for await(const part of req){size+=part.length;if(size>max)throw new HttpError(413,'Solicitud demasiado grande.');chunks.push(part);}
    return Buffer.concat(chunks);
  }
  async function json(req,max=64*1024) {
    requireThat((req.headers['content-type']||'').split(';')[0]==='application/json','Se esperaba JSON.',415);
    try {const result=JSON.parse((await raw(req,max)).toString());requireThat(result&&typeof result==='object'&&!Array.isArray(result),'Formulario no válido.');return result;}
    catch(e){if(e instanceof HttpError)throw e;throw new HttpError(400,'Formulario no válido.');}
  }
  function currentSession(req) {
    const value=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
    return value.length===43?store.member(digest(value)):null;
  }
  function assertSession(s) {
    const fresh=store.member(s.hash);
    requireThat(fresh&&fresh.user_id===s.user_id&&fresh.company_id===s.company_id&&fresh.role===s.role,
      'Tu sesión cambió o caducó. Inicia sesión de nuevo.',401);
    return fresh;
  }
  async function authorizedJson(req,s,action,max) {
    const data=await json(req,max);
    assertSession(s);
    return action(data); // Apply immediately after validation, without another await boundary.
  }
  const admin=s=>requireThat(['admin','owner'].includes(s.role),'Acceso exclusivo para administradores.',403);
  const members=company=>store.all('SELECT u.id,u.name,u.email,m.role FROM memberships m JOIN users u ON m.user_id=u.id WHERE m.company_id=? ORDER BY u.name',company);
  const server=http.createServer(async(req,res)=>{
    try {
      const pathname=new URL(req.url,'http://localhost').pathname;
      requireThat([origin.host,`127.0.0.1:${server.address().port}`,`localhost:${server.address().port}`].includes(req.headers.host),'Host no permitido.',421);
      if(pathname==='/healthz'&&req.method==='GET')return response(res,200,{ok:true});
      if(pathname==='/webhooks/whatsapp') {
        const url=new URL(req.url,config.origin);
        if(req.method==='GET')return response(res,200,wa.verify(url.searchParams),'text/plain; charset=utf-8');
        if(req.method==='POST') {
          const result=wa.receive(await raw(req,1024*1024),req.headers['x-hub-signature-256']);
          void wa.media.warm().catch(()=>{});
          void flows.flush().catch(()=>{});
          return response(res,200,result);
        }
        throw new HttpError(405,'Método no admitido.');
      }
      if(pathname==='/app'&&req.method==='GET')return response(res,302,'','text/plain',{Location:'/app/'});
      if(assets[pathname]&&req.method==='GET') {
        const [file,type,folder=root]=assets[pathname];return response(res,200,await readFile(folder+file),type);
      }
      requireThat(pathname.startsWith('/api/crm/'),'No encontrado.',404);
      const route=pathname.slice('/api/crm'.length),method=req.method;
      const s=currentSession(req);
      if(s&&route!=='/session'&&!['/login','/bootstrap','/invitations/info','/invitations/accept','/password/forgot','/password/reset'].includes(route)) {
        if(req.headers['x-lazo-company']!==s.company_id||req.headers['x-lazo-user']!==s.user_id) {
          return response(res,409,{error:'Tu sesión cambió en otra pestaña. Recarga para confirmar la empresa activa.',code:'CONTEXT_CHANGED'});
        }
      }
      if(!['GET','HEAD'].includes(method)) {
        requireThat(req.headers.origin===config.origin&&req.headers['x-lazo-client']==='1','Origen no autorizado.',403);
        if(s)requireThat(req.headers['x-csrf-token']===s.csrf,'Sesión no válida. Recarga la página.',403);
      }
      const ip=req.socket.remoteAddress==='127.0.0.1'||req.socket.remoteAddress==='::ffff:127.0.0.1'?String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',')[0]:req.socket.remoteAddress;
      if(method==='POST'&&route==='/password/forgot') {
        const result=await auth.requestReset(await json(req),ip);
        void mail.flush().catch(()=>{});return response(res,202,result);
      }
      if(method==='POST'&&route==='/password/reset') {
        const result=await auth.resetPassword(await json(req),ip);
        void mail.flush().catch(()=>{});return response(res,200,result,'application/json; charset=utf-8',{'Set-Cookie':cookie('',true)});
      }
      if(method==='GET'&&route==='/setup')return response(res,200,{available:auth.bootstrapAvailable()});
      if(method==='POST'&&['/login','/bootstrap','/invitations/accept','/invitations/info'].includes(route)) {
        store.limit('authip:'+digest(ip),50,15*60*1000);
        const data=await json(req);
        let session;
        if(route==='/login') {
          store.limit('login:'+digest(String(data.email||'').toLowerCase()),10,15*60*1000);
          session=await auth.login(data,ip);
        } else if(route==='/bootstrap') {
          session=await auth.bootstrap(data,ip);
          if(config.initialWhatsApp) {
            const owner=store.member(digest(session.secret));
            wa.saveRaw(owner.company_id,config.initialWhatsApp);
            store.run('UPDATE connections SET checked=0 WHERE company_id=?',owner.company_id);
          }
        }
        else if(route==='/invitations/accept')session=await auth.acceptInvite(data,s);
        else {
          const i=auth.inviteInfo(data.token);
          return response(res,200,{email:i.email,company:i.company_name,existing:!!store.get('SELECT 1 FROM users WHERE email=?',i.email)});
        }
        if(s)store.run('DELETE FROM sessions WHERE hash=?',s.hash);
        return response(res,200,{ok:true},'application/json; charset=utf-8',{'Set-Cookie':cookie(session.secret)});
      }
      requireThat(s,'Inicia sesión para continuar.',401);
      if(method==='GET'&&route==='/session')return response(res,200,{...auth.identity(s),chatTextSize:store.get('SELECT chat_text_size FROM user_preferences WHERE user_id=?',s.user_id)?.chat_text_size||'normal',emailEnabled:mail.available,companies:store.all('SELECT c.id,c.name,m.role FROM companies c JOIN memberships m ON m.company_id=c.id WHERE m.user_id=?',s.user_id)});
      if(method==='PATCH'&&route==='/preferences/chat-text') {
        return response(res,200,await authorizedJson(req,s,data=>{
          const size=data.size;
          requireThat(['small','normal','large','extra'].includes(size),'Elige un tamaño de texto válido.');
          store.run('INSERT INTO user_preferences(user_id,chat_text_size) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET chat_text_size=excluded.chat_text_size',s.user_id,size);
          return {chatTextSize:size};
        }));
      }
      if(method==='POST'&&route==='/logout') {store.run('DELETE FROM sessions WHERE hash=?',s.hash);return response(res,200,{ok:true},'application/json; charset=utf-8',{'Set-Cookie':cookie('',true)});}
      if(method==='POST'&&route==='/companies')return response(res,201,await authorizedJson(req,s,data=>auth.newCompany(s,data)));
      if(method==='POST'&&route==='/companies/switch') {
        const data=await json(req);assertSession(s);requireThat(store.get('SELECT 1 FROM memberships WHERE company_id=? AND user_id=?',data.companyId,s.user_id),'Empresa no disponible.',403);
        const fresh=store.session(s.user_id,data.companyId,{parentHash:s.hash});store.run('DELETE FROM sessions WHERE hash=?',s.hash);
        return response(res,200,{ok:true},'application/json; charset=utf-8',{'Set-Cookie':cookie(fresh.secret)});
      }
      if(method==='GET'&&route==='/members')return response(res,200,{members:members(s.company_id)});
      if(route==='/flow-ai') {
        requireThat(s.role==='owner','Solo el propietario puede gestionar la clave de IA.',403);
        if(method==='GET')return response(res,200,ai.settings(s.company_id));
        if(method==='POST')return response(res,200,await authorizedJson(req,s,data=>ai.save(s.company_id,data,s.user_id)));
      }
      if(route==='/flow-preview'&&method==='POST'){
        admin(s);return response(res,200,await authorizedJson(req,s,data=>flows.preview(s.company_id,data)));
      }
      if(route==='/flow-metrics'&&method==='GET'){admin(s);return response(res,200,{metrics:flows.metrics(s.company_id)});}
      if(route==='/flow-files'){
        admin(s);
        if(method==='GET')return response(res,200,{files:store.all(`SELECT a.id,a.filename,a.mime,a.size FROM flow_files f
          JOIN media_assets a ON a.id=f.id AND a.company_id=f.company_id WHERE f.company_id=? AND a.state='ready' ORDER BY f.created DESC`,s.company_id)});
        if(method==='POST'){
          store.limit('flow-files:'+s.company_id,60,60000);
          requireThat(fileUploads<2,'Hay otros archivos en proceso.',429);
          requireThat((req.headers['content-type']||'').startsWith('multipart/form-data;'),'Selecciona un archivo.',415);
          fileUploads++;
          try{
            const bytes=await raw(req,10*1024*1024+65536);
            let form;try{form=await new Request('http://localhost/upload',{method:'POST',headers:{'Content-Type':req.headers['content-type']},body:bytes}).formData();}catch{throw new HttpError(400,'Archivo no válido.');}
            const file=form.get('file');
            requireThat(file&&typeof file.arrayBuffer==='function'&&form.getAll('file').length===1,'Selecciona un archivo.');
            const content=Buffer.from(await file.arrayBuffer());assertSession(s);
            const id=store.tx(()=>{
              const fileId=wa.media.saveUpload(s.company_id,{bytes:content,mime:file.type,filename:file.name},true);
              store.run('INSERT INTO flow_files VALUES(?,?,?)',fileId,s.company_id,Date.now());return fileId;
            });
            return response(res,201,{file:wa.media.describe(s.company_id,id)});
          }finally{fileUploads--;}
        }
      }
      if(route==='/flows') {
        admin(s);
        if(method==='GET')return response(res,200,{flows:flows.list(s.company_id)});
        if(method==='POST')return response(res,201,await authorizedJson(req,s,data=>flows.save(s.company_id,null,data,s.user_id),2*1024*1024));
      }
      if(method==='GET'&&route==='/flow-workspaces'){
        admin(s);
        const workspaces=store.all(`SELECT c.id,c.name,(SELECT w.phone_id FROM connections w WHERE w.company_id=c.id ORDER BY rowid LIMIT 1) AS phoneId,
          (SELECT COUNT(*) FROM flows f WHERE f.company_id=c.id) AS flowCount
          FROM memberships m JOIN companies c ON c.id=m.company_id
          WHERE m.user_id=? AND m.role IN ('owner','admin') ORDER BY c.name,c.id`,s.user_id);
        return response(res,200,{workspaces});
      }
      if(method==='GET'&&route==='/flow-number'){
        admin(s);
        store.limit('flow-number:'+s.user_id,30,60000);
        const connection=await wa.flowNumber(s.company_id);
        assertSession(s);
        return response(res,200,connection);
      }
      const flowMatch=route.match(/^\/flows\/([a-f\d-]+)(?:\/(activate|pause|runs|versions))?$/);
      if(flowMatch) {
        admin(s);const [,id,action]=flowMatch;
        if(method==='GET'&&action==='versions')return response(res,200,flows.versions(s.company_id,id,new URL(req.url,config.origin).searchParams.get('revision')));
        if(method==='GET'&&action==='runs')return response(res,200,{runs:flows.runs(s.company_id,id)});
        if(method==='PUT'&&!action)return response(res,200,await authorizedJson(req,s,data=>flows.save(s.company_id,id,data,s.user_id),2*1024*1024));
        if(method==='POST'&&action==='activate')return response(res,200,await authorizedJson(req,s,data=>flows.publish(s.company_id,id,data,s.user_id)));
        if(method==='POST'&&action==='pause')return response(res,200,await authorizedJson(req,s,()=>flows.pause(s.company_id,id,s.user_id)));
      }
      if(method==='GET'&&route==='/pipeline')return response(res,200,{stages:workspace.pipeline(s.company_id)});
      if(method==='POST'&&route==='/pipeline/stages') {admin(s);return response(res,201,{stages:await authorizedJson(req,s,data=>workspace.addStage(s.company_id,data,s.user_id))});}
      if(method==='PUT'&&route==='/pipeline/order') {admin(s);return response(res,200,{stages:await authorizedJson(req,s,data=>workspace.orderStages(s.company_id,data.ids,s.user_id))});}
      const stageMatch=route.match(/^\/pipeline\/stages\/([a-f\d-]+)$/);
      if(stageMatch&&['PATCH','DELETE'].includes(method)) {
        admin(s);const stages=method==='DELETE'?workspace.removeStage(s.company_id,stageMatch[1],s.user_id):await authorizedJson(req,s,data=>workspace.updateStage(s.company_id,stageMatch[1],data,s.user_id));
        return response(res,200,{stages});
      }
      if(method==='GET'&&route==='/quick-replies')return response(res,200,{replies:workspace.replies(s.company_id)});
      if(method==='POST'&&route==='/quick-replies') {admin(s);return response(res,201,{replies:await authorizedJson(req,s,data=>workspace.saveReply(s.company_id,null,data,s.user_id))});}
      const replyMatch=route.match(/^\/quick-replies\/([a-f\d-]+)$/);
      if(replyMatch&&['PATCH','DELETE'].includes(method)) {
        admin(s);const replies=method==='DELETE'?workspace.removeReply(s.company_id,replyMatch[1],s.user_id):await authorizedJson(req,s,data=>workspace.saveReply(s.company_id,replyMatch[1],data,s.user_id));
        return response(res,200,{replies});
      }
      if(route==='/sales-catalog') {
        admin(s);
        if(method==='GET')return response(res,200,{offers:catalog.list(s.company_id)});
        if(method==='POST')return response(res,201,{offers:await authorizedJson(req,s,data=>catalog.save(s.company_id,null,data,s.user_id))});
      }
      const offerMatch=route.match(/^\/sales-catalog\/([a-f\d-]+)$/);
      if(offerMatch&&['PUT','DELETE'].includes(method)){
        admin(s);
        return response(res,200,{offers:await authorizedJson(req,s,data=>method==='PUT'
          ?catalog.save(s.company_id,offerMatch[1],data,s.user_id)
          :catalog.archive(s.company_id,offerMatch[1],s.user_id))});
      }
      if(method==='GET'&&route==='/sales-dashboard') {
        store.limit('sales-dashboard:'+s.user_id,90,60000);
        return response(res,200,salesDashboard(store,s.company_id,new URL(req.url,config.origin).searchParams));
      }
      if(method==='GET'&&route==='/statistics') {
        store.limit('stats:'+s.company_id,90,60000);
        return response(res,200,workspace.statistics(s.company_id,Number(new URL(req.url,config.origin).searchParams.get('days')||30)));
      }
      if(method==='POST'&&route==='/invitations') {
        store.limit('invite:'+s.company_id,30,3600000);
        const result=await authorizedJson(req,s,data=>auth.invite(s,data));void mail.flush().catch(()=>{});return response(res,201,result);
      }
      const invitationMail=route.match(/^\/invitations\/email\/([a-f\d-]+)$/);
      if(method==='GET'&&invitationMail) {
        admin(s);
        const job=store.get("SELECT state,expires FROM mail_jobs WHERE id=? AND company_id=? AND kind='invite'",invitationMail[1],s.company_id);
        requireThat(job,'Invitación no encontrada.',404);return response(res,200,job);
      }
      const memberMatch=route.match(/^\/members\/([a-f\d-]+)$/);
      if(method==='DELETE'&&memberMatch) {
        admin(s);const member=store.get('SELECT * FROM memberships WHERE company_id=? AND user_id=?',s.company_id,memberMatch[1]);
        requireThat(member&&member.role!=='owner'&&member.user_id!==s.user_id,'No se puede retirar este usuario.',403);
        requireThat(s.role==='owner'||member.role==='agent','Solo el propietario puede retirar administradores.',403);
        store.tx(()=>{store.run('DELETE FROM sessions WHERE company_id=? AND user_id=?',s.company_id,member.user_id);store.run('UPDATE contacts SET owner_id=? WHERE company_id=? AND owner_id=?',s.user_id,s.company_id,member.user_id);store.run('DELETE FROM memberships WHERE company_id=? AND user_id=?',s.company_id,member.user_id);store.audit(s.company_id,s.user_id,'member.removed');});
        return response(res,200,{ok:true});
      }
      if(method==='GET'&&route==='/inbox-overview') {
        const url=new URL(req.url,config.origin),company=url.searchParams.get('company')||null,phoneId=url.searchParams.get('phoneId')||null;
        const sources=store.all(`SELECT c.id,c.name,w.phone_id,w.display_number FROM memberships m JOIN companies c ON c.id=m.company_id
          JOIN connections w ON w.company_id=c.id WHERE m.user_id=? ORDER BY c.name,c.id,w.rowid`,s.user_id);
        requireThat(sources.some(source=>(!company||source.id===company)&&(!phoneId||source.phone_id===phoneId))||(!company&&!phoneId),'Número no disponible.',403);
        const conversations=store.all(`SELECT c.id,c.company_id,c.name,c.unread,c.updated,company.name AS source,w.phone_id,w.display_number,
          (SELECT body FROM messages m WHERE m.company_id=c.company_id AND m.contact_id=c.id ORDER BY m.created DESC,m.id DESC LIMIT 1) AS last_message
          FROM contacts c JOIN memberships access ON access.company_id=c.company_id AND access.user_id=?
          JOIN companies company ON company.id=c.company_id JOIN connections w ON w.company_id=c.company_id AND w.phone_id=c.phone_id
          WHERE (? IS NULL OR c.company_id=?) AND (? IS NULL OR c.phone_id=?) AND EXISTS(SELECT 1 FROM messages m WHERE m.company_id=c.company_id AND m.contact_id=c.id)
          ORDER BY c.updated DESC,c.id LIMIT 100`,s.user_id,company,company,phoneId,phoneId);
        return response(res,200,{sources,conversations});
      }
      if(method==='GET'&&route==='/contacts'){
        const query=new URL(req.url,config.origin).searchParams;
        const line=query.get('phoneId'),before=query.get('before');
        const params=[s.company_id];
        let where='c.company_id=?';
        if(line){where+=' AND c.phone_id=?';params.push(line);}
        if(before){
          const cursor=store.contact(s.company_id,before);
          where+=' AND (c.updated,c.id)<(?,?)';params.push(cursor.updated,cursor.id);
        }
        const contacts=store.all(`SELECT c.*,(SELECT body FROM messages m WHERE m.company_id=c.company_id AND m.contact_id=c.id ORDER BY m.created DESC,m.id DESC LIMIT 1) AS last_message FROM contacts c WHERE ${where} ORDER BY c.updated DESC,c.id DESC LIMIT 1001`,...params);
        return response(res,200,{contacts:contacts.slice(0,1000),hasMore:contacts.length>1000});
      }
      if(method==='POST'&&route==='/contacts')return response(res,201,await authorizedJson(req,s,data=>store.addContact(s.company_id,data,s.user_id)));
      const fileMatch=route.match(/^\/messages\/([a-f\d-]+)\/attachment$/);
      if(method==='GET'&&fileMatch) {
        store.limit('download:'+s.company_id,120,60000);
        const file=await wa.media.forMessage(s.company_id,fileMatch[1]);
        assertSession(s);
        const name=encodeURIComponent(file.filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
        const extension=file.mime==='audio/ogg'?'.ogg':file.mime==='application/pdf'?'.pdf':file.mime==='image/png'?'.png':'.jpg';
        return response(res,200,file.bytes,file.mime,{'Content-Disposition':"attachment; filename=\"archivo"+extension+"\"; filename*=UTF-8''"+name,'Content-Length':String(file.bytes.length),'Content-Security-Policy':"sandbox; default-src 'none'"});
      }
      const voiceMatch=route.match(/^\/messages\/([a-f\d-]+)\/transcription$/);
      if(method==='POST'&&voiceMatch){
        const transcript=await authorizedJson(req,s,async()=>{
          const id=voiceMatch[1];
          const voice=store.get("SELECT attachment_id FROM messages WHERE id=? AND company_id=? AND direction='in' AND type='audio'",id,s.company_id);
          requireThat(voice?.attachment_id,'Nota de voz no disponible.',404);
          const text=await ai.transcribe(s.company_id,id,()=>wa.media.forMessage(s.company_id,id),()=>assertSession(s));
          assertSession(s);
          return text;
        });
        return response(res,200,{transcript});
      }
      const contactMatch=route.match(/^\/contacts\/([a-f\d-]+)(?:\/(messages|read|attachments|automation|orders))?$/);
      if(contactMatch) {
        const id=contactMatch[1],action=contactMatch[2],contact=store.contact(s.company_id,id);
        if(method==='GET'&&!action)return response(res,200,{contact});
        if(method==='PATCH'&&!action)return response(res,200,await authorizedJson(req,s,data=>store.updateContact(s.company_id,id,data,s.user_id)));
        if(action==='orders'&&method==='GET')return response(res,200,{orders:flows.sales.list(s.company_id,id)});
        if(action==='orders'&&method==='POST') {
          admin(s);
          const result=await authorizedJson(req,s,data=>{
            const {orderId,requestId}=data;
            if(data.action==='offer')return flows.sales.offer(s.company_id,id,data,s.user_id);
            if(data.action==='read-proof')return (async()=>{
              requireThat(ai.settings(s.company_id).enabled,'Habilita la IA en Ajustes para leer comprobantes.',409);
              const proof=store.get(`SELECT o.proof_id,m.type FROM flow_orders o JOIN messages m ON m.id=o.proof_id
                AND m.company_id=o.company_id AND m.contact_id=o.contact_id AND m.direction='in'
                WHERE o.id=? AND o.company_id=? AND o.contact_id=?`,orderId,s.company_id,id);
              requireThat(['image','document'].includes(proof?.type),'El pedido debe tener un comprobante en imagen o PDF.',404);
              const file=await wa.media.forMessage(s.company_id,proof.proof_id);
              assertSession(s);
              const receipt=await ai.readReceipt(s.company_id,file);
              assertSession(s);
              return {receipt};
            })();
            if(data.action==='retry-file')return flows.sales.retryFile(s.company_id,id,orderId,data.assetId,data.attempts,s.user_id);
            if(data.action==='deliver')return flows.sales.deliverManual(s.company_id,id,orderId,s.user_id);
            if(data.action==='resend')return flows.sales.resend(s.company_id,id,orderId,requestId,s.user_id);
            return flows.sales.confirm(s.company_id,id,orderId,data,s.user_id);
          });
          void flows.flush().catch(()=>{});
          return response(res,200,result);
        }
        if(action==='automation'&&method==='GET')return response(res,200,{paused:Boolean(contact.automation_paused),optedOut:!!store.get('SELECT 1 FROM flow_optouts WHERE company_id=? AND phone=?',s.company_id,contact.phone),runs:flows.contactHistory(s.company_id,id)});
        if(action==='automation'&&method==='POST')return response(res,200,await authorizedJson(req,s,data=>{
          requireThat(typeof data.paused==='boolean','Estado no válido.');
          return flows.setAutomation(s.company_id,id,data.paused,s.user_id);
        }));
        if(method==='POST'&&action==='read') {store.run('UPDATE contacts SET unread=0 WHERE company_id=? AND id=?',s.company_id,id);return response(res,200,{ok:true});}
        if(method==='GET'&&action==='messages') {
          const before=new URL(req.url,config.origin).searchParams.get('before');
          const params=[s.company_id,id];
          if(before){
            const cursor=store.get('SELECT id,created FROM messages WHERE company_id=? AND contact_id=? AND id=?',...params,before);
            requireThat(cursor,'Mensaje no encontrado.',404);
            params.push(cursor.created,cursor.id);
          }
          const page=store.all(`SELECT * FROM messages WHERE company_id=? AND contact_id=? ${before?'AND (created,id)<(?,?)':''} ORDER BY created DESC,id DESC LIMIT 101`,...params);
          const messages=page.slice(0,100).reverse();
          return response(res,200,{messages:messages.map(m=>({...m,attachment:wa.media.describe(s.company_id,m.attachment_id),
            ...(m.type==='audio'&&m.attachment_id?{transcript:ai.transcript(s.company_id,m.id)}:{})})),limit:100,hasMore:page.length>100});
        }
        if(method==='POST'&&action==='attachments') {
          store.limit('send:'+s.company_id,30,60000);
          requireThat(fileUploads<2,'Hay otros archivos en proceso. Intenta de nuevo en unos segundos.',429);
          requireThat((req.headers['content-type']||'').startsWith('multipart/form-data;'),'Selecciona un archivo.',415);
          fileUploads++;
          try {
            const bytes=await raw(req,10*1024*1024+65536);
            let form;try{form=await new Request('http://localhost/upload',{method:'POST',headers:{'Content-Type':req.headers['content-type']},body:bytes}).formData();}catch{throw new HttpError(400,'No se pudo leer el archivo.');}
            const file=form.get('file'),clientId=form.get('clientId');
            requireThat(file&&typeof file.arrayBuffer==='function'&&form.getAll('file').length===1,'Selecciona un único archivo.');
            requireThat(mediaLimits[file.type]&&file.size<=mediaLimits[file.type]&&file.size>0,'Usa JPG/PNG de hasta 5 MB o PDF de hasta 10 MB.',413);
            requireThat(typeof clientId==='string'&&/^[a-f\d-]{36}$/.test(clientId),'Identificador de envío no válido.');
            const content=Buffer.from(await file.arrayBuffer());assertSession(s);
            flows.cancelReminder(s.company_id,id,'Un asesor intervino.');
            const result=await wa.send(s.company_id,id,{type:file.type==='application/pdf'?'document':'image',text:form.get('caption')||'',clientId,file:{bytes:content,mime:file.type,filename:file.name}},s.user_id);
            return response(res,200,result);
          } finally {fileUploads--;}
        }
        if(method==='POST'&&action==='messages') {
          store.limit('send:'+s.company_id,30,60000);const data=await json(req);assertSession(s);
          requireThat(typeof data.clientId==='string'&&/^[a-f\d-]{36}$/.test(data.clientId),'Identificador de envío no válido.');
          flows.cancelReminder(s.company_id,id,'Un asesor intervino.');
          return response(res,200,await wa.send(s.company_id,id,data,s.user_id));
        }
      }
      if(route==='/whatsapp/signup'&&method==='GET') {admin(s);return response(res,200,signup.settings());}
      if(route==='/whatsapp/signup/start'&&method==='POST') {admin(s);store.limit('signup:'+s.company_id,10,60000);return response(res,200,await authorizedJson(req,s,()=>signup.start(s)));}
      if(route==='/whatsapp/signup/exchange'&&method==='POST') {admin(s);return response(res,200,await authorizedJson(req,s,data=>signup.exchange(s,data,()=>assertSession(s))));}
      if(route==='/whatsapp/signup/complete'&&method==='POST') {admin(s);return response(res,200,await authorizedJson(req,s,data=>signup.complete(s,data,()=>assertSession(s))));}
      if(route==='/whatsapp/numbers'&&method==='GET'){
        const numbers=wa.numbers(s.company_id);
        const legacy=numbers.find(number=>!number.number);
        if(legacy){
          await wa.flowNumber(s.company_id,legacy.phoneId);
          assertSession(s);
        }
        return response(res,200,{numbers:wa.numbers(s.company_id)});
      }
      const phoneId=new URL(req.url,config.origin).searchParams.get('phoneId')||undefined;
      if(route==='/whatsapp/line'&&method==='PUT'){
        requireThat(s.role==='owner','Solo el propietario puede cambiar el modo de una línea.',403);
        return response(res,200,await authorizedJson(req,s,data=>wa.setLine(s.company_id,data,s.user_id)));
      }
      if(route==='/whatsapp/quality'&&method==='POST'){
        admin(s);store.limit('line-quality:'+s.company_id,30,60000);
        return response(res,200,await wa.checkQuality(s.company_id,phoneId,()=>assertSession(s)));
      }
      if(route==='/whatsapp'&&method==='GET') {admin(s);return response(res,200,{...(phoneId==='new'?{configured:false}:wa.safe(s.company_id,phoneId)),isOwner:s.role==='owner',numbers:wa.numbers(s.company_id)});}
      if(route==='/whatsapp'&&method==='PUT') {admin(s);store.limit('connect:'+s.company_id,10,60000);return response(res,200,await authorizedJson(req,s,data=>wa.connect(s.company_id,data,s.user_id,()=>assertSession(s))));}
      if(route==='/whatsapp/subscribe'&&method==='POST') {admin(s);return response(res,200,await wa.subscribe(s.company_id,s.user_id,phoneId));}
      if(route==='/templates'&&method==='GET')return response(res,200,{templates:await wa.templates(s.company_id,phoneId)});
      throw new HttpError(404,'Ruta no encontrada.');
    } catch(error) {
      if(error instanceof HttpError)return response(res,error.status,{error:error.message});
      if(String(error.code||'').includes('CONSTRAINT'))return response(res,409,{error:'Los datos ya existen o la operación entra en conflicto.'});
      // Do not log request data, Graph responses, credentials or customer messages.
      console.error('LAZO CRM: fallo interno de solicitud.');response(res,500,{error:'No se pudo completar la operación. Intenta de nuevo.'});
    }
  });
  server.requestTimeout=60000;server.headersTimeout=10000;
  server.keepAliveTimeout=5000;
  server.lazo={store,auth,wa,workspace,mail,flows};return server;
}

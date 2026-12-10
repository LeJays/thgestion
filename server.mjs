import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDatabase, closeDatabase } from './server/platform/database.mjs';
import { migrateLegacyLocalBlobs } from './server/platform/blobs.mjs';
import { authenticate, admin, createPasswordReset, createSession, destroySession, getUser, resetPassword, runWithRequest, sessionCookie, setPassword } from './server/platform/identity.mjs';
import { sameOrigin, workspaceFromKey, normalizeEmail } from './server/lib/finance.mjs';

const root = process.cwd();
const routes = {
  account:()=>import('./server/routes/account.mts'),
  business:()=>import('./server/routes/business.mts'),
  'company-expenses':()=>import('./server/routes/company-expenses.mts'),
  document:()=>import('./server/routes/document.mts'),
  'finance-files':()=>import('./server/routes/finance-files.mts'),
  finances:()=>import('./server/routes/finances.mts'),
  payroll:()=>import('./server/routes/payroll.mts'),
  'shared-docs':()=>import('./server/routes/shared-docs.mts'),
  'wedding-programs':()=>import('./server/routes/wedding-programs.mts'),
};
const sessionCookieValue=(token,clear=false)=>`${sessionCookie}=${token}; Path=/; HttpOnly; SameSite=Lax${clear?'; Max-Age=0':''}${process.env.VERCEL?'; Secure':''}`;
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf','.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};

function loadEnv() {
  try {
    const source = requireEnvFile();
    for (const line of source.split(/\r?\n/)) {
      const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
}
function requireEnvFile() { return readFileSync(resolve(root,'.env'),'utf8'); }
function cookieValue(req, name) { return (req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(name+'='))?.slice(name.length+1)||''; }
function json(res,status,data,headers={}) { res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data)); }
async function bodyJson(req) { const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>8*1024*1024)throw Object.assign(new Error('Requête trop volumineuse.'),{status:413});chunks.push(chunk)}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{throw Object.assign(new Error('Requête JSON invalide.'),{status:400})} }

async function migrate() {
  const pool=getDatabase().pool;
  await pool.query('CREATE TABLE IF NOT EXISTS local_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const files=[];
  async function collect(dir){for(const entry of await readdir(dir,{withFileTypes:true})){if(entry.name.startsWith('._')||entry.name.startsWith('.'))continue;const file=resolve(dir,entry.name);if(entry.isDirectory())await collect(file);else if(entry.name==='migration.sql'||entry.name.endsWith('.sql'))files.push(file)}}
  await collect(resolve(root,'db/migrations'));
  files.sort();
  for(const name of files){
    const id=name.slice(resolve(root,'db/migrations').length+1);
    const done=await pool.query('SELECT 1 FROM local_migrations WHERE name=$1',[id]);if(done.rowCount)continue;
    const sql=await readFile(name,'utf8');
    const client=await pool.connect();
    try{await client.query('BEGIN');await client.query(sql.replace(/^--> statement-breakpoint\s*$/gm,''));await client.query('INSERT INTO local_migrations(name) VALUES($1)',[id]);await client.query('COMMIT')}
    catch(error){await client.query('ROLLBACK');throw new Error(`Migration ${id} échouée : ${error.message}`)}finally{client.release()}
  }
}

function headerValue(value){return Array.isArray(value)?value.join(','):value||''}
function authRequest(req,url){
  return new Request(url,{headers:new Headers({
    origin:headerValue(req.headers.origin),
    'x-workspace-key':headerValue(req.headers['x-workspace-key']),
  })});
}
async function authRoute(req,res,url){
  if(url.pathname==='/api/auth/register-manager'&&req.method==='POST'){
    const incoming=authRequest(req,url);
    sameOrigin(incoming);
    const workspace=workspaceFromKey(incoming);
    if(!workspace)return json(res,401,{error:'Espace local invalide. Recharge la page puis réessaie.'});
    const data=await bodyJson(req),email=normalizeEmail(data.email),name=String(data.name||'').trim();
    if(!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email))return json(res,400,{error:'Adresse email invalide.'});
    if(!name||name.length>120)return json(res,400,{error:'Indique ton nom.'});
    if(typeof data.password!=='string'||data.password.length<8||data.password.length>200)return json(res,400,{error:'Le mot de passe doit contenir au moins 8 caractères.'});
    const pool=getDatabase().pool;
    const member=(await pool.query("SELECT email FROM workspace_members WHERE workspace=$1 AND role IN ('gerant','admin') AND lower(email)=$2 LIMIT 1",[workspace,email])).rows[0];
    if(!member)return json(res,403,{error:'Cette adresse ne correspond pas au compte gérant ou administrateur de cet espace.'});
    try{await admin.createUser({email,password:data.password,data:{user_metadata:{full_name:name}}})}
    catch(error){return json(res,error.status===422?409:500,{error:error.status===422?'Un compte local existe déjà avec cette adresse. Connecte-toi.':'Création du compte impossible.'})}
    const token=await createSession(email);
    return json(res,201,{ok:true,user:{email,name}},{'Set-Cookie':sessionCookieValue(token)});
  }
  if(url.pathname==='/api/auth/login'&&req.method==='POST'){
    const data=await bodyJson(req),user=await authenticate(data.email,data.password);
    if(!user)return json(res,401,{error:'Email ou mot de passe incorrect.'});
    const token=await createSession(user.email);return json(res,200,{user},{'Set-Cookie':sessionCookieValue(token)});
  }
  if(url.pathname==='/api/auth/logout'&&req.method==='POST'){
    await destroySession(cookieValue(req,sessionCookie));return json(res,200,{ok:true},{'Set-Cookie':sessionCookieValue('',true)});
  }
  if(url.pathname==='/api/auth/me'&&req.method==='GET'){
    const user=await runWithRequest(new Request(url,{headers:req.headers}),getUser);return json(res,200,{user});
  }
  if(url.pathname==='/api/auth/password'&&req.method==='POST'){
    const data=await bodyJson(req);if(typeof data.password!=='string'||data.password.length<8||data.password.length>200)return json(res,400,{error:'Le mot de passe doit contenir au moins 8 caractères.'});
    if(data.resetToken){const result=await resetPassword(data.resetToken,data.password);if(!result)return json(res,400,{error:'Ce lien de réinitialisation est invalide ou expiré.'});const token=await createSession(result.email);return json(res,200,{ok:true},{'Set-Cookie':sessionCookieValue(token)})}
    const request=new Request(url,{headers:new Headers({cookie:req.headers.cookie||''})}),user=await runWithRequest(request,getUser);if(!user)return json(res,401,{error:'Connectez-vous.'});
    await setPassword(user.email,data.password);return json(res,200,{ok:true});
  }
  if(url.pathname==='/api/auth/recovery'&&req.method==='POST'){
    const data=await bodyJson(req),reset=await createPasswordReset(data.email);
    if(reset){const link=`${url.origin}/?reset=${encodeURIComponent(reset.token)}`;console.log(`Lien local de réinitialisation pour ${reset.email} (valable 30 minutes) : ${link}`);return json(res,200,{ok:true,local:true})}
    return json(res,200,{ok:true,local:true});
  }
  return false;
}

async function serveStatic(url,res){
  let pathname=decodeURIComponent(url.pathname);if(pathname==='/')pathname='/index.html';
  if(pathname.includes('..')||pathname.startsWith('/.')||pathname.startsWith('/server/')||pathname.startsWith('/db/')||pathname.startsWith('/tests/')||pathname.startsWith('/documents/')||pathname.startsWith('/local-data/')){res.writeHead(404);return res.end('Not found')}
  const filename=resolve(root,'.'+pathname);if(!filename.startsWith(root+sep)){res.writeHead(404);return res.end('Not found')}
  try{const data=await readFile(filename);res.writeHead(200,{'Content-Type':mime[extname(filename)]||'application/octet-stream','X-Content-Type-Options':'nosniff'});res.end(data)}catch{res.writeHead(404);res.end('Not found')}
}

loadEnv();
let runtimeReady;
export function initializeRuntime(){
  if(!runtimeReady)runtimeReady=migrate();
  return runtimeReady;
}

function requestUrl(req){
  const host=headerValue(req.headers['x-forwarded-host']||req.headers.host||'localhost').split(',')[0].trim();
  const proto=headerValue(req.headers['x-forwarded-proto']||(process.env.VERCEL?'https':'http')).split(',')[0].trim();
  const raw=req.url||'/';
  const absolute=/^https?:\/\//i.test(raw)?new URL(raw):null;
  const path=(absolute?absolute.pathname+absolute.search:raw)||'/';
  return new URL(path.startsWith('/')?path:`/${path}`,`${proto}://${host}`);
}

export async function handleRequest(req,res,{serverless=false}={}){
  try{
    await initializeRuntime();
    let url=requestUrl(req);
    if(url.pathname.startsWith('/api/auth/')){const result=await authRoute(req,res,url);if(result!==false)return}
    let handler,context={};
    if(url.pathname.startsWith('/api/')){
      const parts=url.pathname.slice(5).split('/').filter(Boolean),name=parts[0];
      if(routes[name]){
        handler=(await routes[name]()).default;
        if(name==='document')context.params={token:parts[1]||url.searchParams.get('token')||''};
        if(name==='document'&&url.searchParams.get('legacy')==='1'){
          const legacyUrl=new URL('/d/'+encodeURIComponent(context.params.token),url.origin);
          const headers=new Headers(req.headers);
          req=new Request(legacyUrl,{method:'GET',headers});
          url=legacyUrl;
        }
      }
    }
    else if((url.pathname.startsWith('/document/')||url.pathname.startsWith('/d/'))&&req.method==='GET'){
      context.params={token:url.pathname.split('/').filter(Boolean).at(-1)};handler=(await routes.document()).default;
    }
    if(handler){
      const headers=new Headers(req.headers),origin=headers.get('origin');
      const request=new Request(url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:req,duplex:'half'});
      const response=await runWithRequest(request,()=>handler(request,context));
      res.writeHead(response.status,Object.fromEntries(response.headers.entries()));if(response.body)for await(const chunk of response.body)res.write(chunk);return res.end();
    }
    if(url.pathname.startsWith('/api/'))return json(res,404,{error:'Route introuvable.'});
    if(serverless){res.writeHead(404);return res.end('Not found')}
    return serveStatic(url,res);
  }catch(error){
    console.error(error);
    const coded=/^(400|401|403|409):(.+)$/.exec(error.message||'');
    const status=error.status||(coded?Number(coded[1]):500);
    return json(res,status,{error:error.status?error.message:coded?coded[2]:'Erreur du serveur local.'});
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT)||8889;
  try{await initializeRuntime();await migrateLegacyLocalBlobs()}catch(error){console.error(error.message);process.exitCode=1;await closeDatabase();process.exit()}
  const server=createServer((req,res)=>handleRequest(req,res));
  server.listen(port,'127.0.0.1',()=>console.log(`Application locale : http://localhost:${port}`));
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(async()=>{await closeDatabase();process.exit(0)}));
}

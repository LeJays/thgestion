import {createHash,randomUUID} from 'node:crypto';
import {AsyncLocalStorage} from 'node:async_hooks';
import {getDatabase} from '../platform/database.mjs';
import {getUser} from '../platform/identity.mjs';
// Compte connecté pour la requête en cours : il est inscrit dans le journal d'activité.
const actorStore=new AsyncLocalStorage<{email:string}>();
export const withActor=(fn:(req:Request)=>Promise<Response>)=>(req:Request)=>actorStore.run({email:''},()=>fn(req));
export const ROLES=['gerant','admin','assistant'] as const;
export type Role=typeof ROLES[number];
export const isManagerRole=(role:Role)=>role==='gerant'||role==='admin';
// Le nom d'hôte suffit : sur Vercel la requête interne est en http, le navigateur envoie https.
export function sameOrigin(req:Request){
 const origin=req.headers.get('Origin');
 if(!origin)return;
 let sent:URL;
 try{sent=new URL(origin)}catch{throw new Error('403:Origine refusée.')}
 if(sent.hostname.toLowerCase()!==new URL(req.url).hostname.toLowerCase())throw new Error('403:Origine refusée.');
}
// Ancienne clé d'espace liée au navigateur : sert uniquement à rattacher les dossiers existants au compte du gérant.
export function workspaceFor(req:Request){
 const key=req.headers.get('X-Workspace-Key')||'';
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(key))throw new Error('401:Accès non autorisé.');
 sameOrigin(req);
 return createHash('sha256').update(key).digest('hex');
}
export function workspaceFromKey(req:Request){try{return workspaceFor(req)}catch{return null}}
export const normalizeEmail=(e:unknown)=>typeof e==='string'?e.trim().toLowerCase():'';
// Accès : un compte local connecté ET inscrit dans l'équipe d'un espace.
export async function accessFor(req:Request):Promise<{workspace:string,role:Role,email:string}>{
 sameOrigin(req);
 const user=await getUser();
 const email=normalizeEmail(user?.email);
 if(!user||!email)throw new Error('401:Connectez-vous pour accéder à l’espace de gestion.');
 const r=await getDatabase().pool.query('SELECT workspace,role FROM workspace_members WHERE email=$1',[email]);
 if(!r.rows.length)throw new Error('403:Votre compte n’a pas encore accès à l’espace. Demandez au gérant de vous ajouter.');
 const current=actorStore.getStore();if(current)current.email=email;
 return {workspace:r.rows[0].workspace,role:r.rows[0].role,email};
}
export function requireManager(role:Role){if(!isManagerRole(role))throw new Error('403:Cette partie est réservée au gérant ou à l’administrateur.')}
// Vue d'un assistant : aucune donnée financière (montants, trésorerie, salaires, factures, dettes, journal).
export function viewFor(data:any,role:Role){
 if(isManagerRole(role)||!data||!Array.isArray(data.weddings))return data;
 return {...data,weddings:data.weddings.map(hideWeddingFinance),movements:[],goals:{},history:[],expenses:[],employees:[],invoices:[],equipment:[],debts:[]};
}
export function hideWeddingFinance(w:any){
 return {...w,price:0,deposit:0,specificCosts:Object.fromEntries(Object.keys(w.specificCosts||{}).map(k=>[k,0])),vendors:(w.vendors||[]).map((v:any)=>({...v,price:0,paid:0})),expenses:[]};
}
// Un assistant modifie tout sauf les montants : ceux-ci sont repris de la version enregistrée.
export function keepWeddingFinance(w:any,old:any){
 const oldVendors=new Map((old?.vendors||[]).map((v:any)=>[v.id,v]));
 const vendors=(Array.isArray(w.vendors)?w.vendors:[]).map((v:any)=>{const o:any=oldVendors.get(v?.id);return {...v,price:o?.price||0,paid:o?.paid||0}});
 const kept=new Set(vendors.map((v:any)=>v.id));
 // Un prestataire déjà rémunéré ne peut pas disparaître du dossier sans le gérant.
 for(const o of (old?.vendors||[]))if(!kept.has(o.id)&&((o.price||0)>0||(o.paid||0)>0))vendors.push(o);
 return {...w,price:old?.price||0,deposit:old?.deposit||0,specificCosts:old?.specificCosts||{usb:0,album:0,book:0,frame:0,snap:0,pre:0},vendors,expenses:old?.expenses||[]};
}
export function validAmount(n:unknown,zero=false){return Number.isSafeInteger(n)&&Number(n)>=(zero?0:1)&&Number(n)<=2147483647}
export function validDate(s:unknown){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s}
export function validId(s:unknown){return typeof s==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(s)}
export async function transaction(workspace:string,fn:(c:any)=>Promise<any>){
 const c=await getDatabase().pool.connect();
 try{await c.query('BEGIN');await c.query('INSERT INTO finance_workspaces(workspace) VALUES($1) ON CONFLICT DO NOTHING',[workspace]);await c.query('SELECT revision FROM finance_workspaces WHERE workspace=$1 FOR UPDATE',[workspace]);const result=await fn(c);await c.query('COMMIT');return result}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
export async function audit(c:any,workspace:string,action:string,data:any){await c.query('INSERT INTO finance_audit(workspace,id,date,action,data,actor) VALUES($1,$2,$3,$4,$5,$6)',[workspace,randomUUID(),new Date().toISOString(),action,JSON.stringify(data),actorStore.getStore()?.email||''])}
// Un seul aller-retour vers la base : toutes les collections sont agrégées en JSON par Postgres.
// L'historique envoyé au navigateur exclut les marqueurs techniques de synchronisation et les copies
// complètes avant/après des mariages (conservées en base pour l'audit, inutiles à l'affichage).
const SNAPSHOT_SQL=`SELECT
 COALESCE((SELECT revision FROM finance_workspaces WHERE workspace=$1),0) AS revision,
 COALESCE((SELECT json_agg(data ORDER BY id) FROM wedding_records WHERE workspace=$1),'[]') AS weddings,
 COALESCE((SELECT json_agg(json_build_object('id',id,'account',account,'kind',kind,'amount',amount,'date',date::text,'description',description,'weddingId',wedding_id) ORDER BY date DESC,id) FROM finance_movements WHERE workspace=$1),'[]') AS movements,
 COALESCE((SELECT json_object_agg(account,amount) FROM savings_goals WHERE workspace=$1),'{}') AS goals,
 COALESCE((SELECT json_agg(json_build_object('id',id,'date',date,'action',action,'actor',actor,'data',CASE WHEN action LIKE 'Mariage%' THEN data-'before'-'after' ELSE data END) ORDER BY date DESC,id) FROM finance_audit WHERE workspace=$1 AND action<>'Synchronisation'),'[]') AS history,
 COALESCE((SELECT json_agg(json_build_object('id',id,'date',date::text,'category',category,'detail',detail,'amount',amount,'paymentMethod',payment_method,'description',description,'receipt',receipt,'employeeId',employee_id,'payPeriod',pay_period,'payKind',pay_kind) ORDER BY date DESC,id) FROM company_expenses WHERE workspace=$1),'[]') AS expenses,
 COALESCE((SELECT json_agg(json_build_object('id',id,'name',name,'role',role,'phone',phone,'salary',salary,'startDate',start_date::text,'active',active) ORDER BY active DESC,name,id) FROM employees WHERE workspace=$1),'[]') AS employees,
 COALESCE((SELECT json_agg(data||jsonb_build_object('id',id,'weddingId',wedding_id,'kind',kind,'number',number,'issueDate',issue_date::text,'dueDate',due_date::text,'status',status,'client',client,'total',total,'paid',paid,'sourceId',source_id) ORDER BY issue_date DESC,number DESC) FROM invoices WHERE workspace=$1),'[]') AS invoices,
 COALESCE((SELECT json_agg(json_build_object('id',id,'name',name,'category',category,'serial',serial,'purchaseDate',purchase_date::text,'purchasePrice',purchase_price,'currentValue',current_value,'status',status,'notes',notes) ORDER BY name,id) FROM equipment WHERE workspace=$1),'[]') AS equipment,
 COALESCE((SELECT json_agg(json_build_object('id',id,'name',name,'phone',phone,'role',role,'notes',notes) ORDER BY lower(name),id) FROM vendor_contacts WHERE workspace=$1),'[]') AS vendors,
 COALESCE((SELECT json_agg(json_build_object('id',id,'direction',direction,'person',person,'phone',phone,'reason',reason,'amount',amount,'date',date::text,'dueDate',due_date::text,'notes',notes,'payments',payments) ORDER BY date DESC,id) FROM debts WHERE workspace=$1),'[]') AS debts,
 COALESCE((SELECT json_agg(json_build_object('id',id,'number',number,'date',date::text,'person',person,'phone',phone,'role',role,'amount',amount,'paymentMethod',payment_method,'purpose',purpose,'weddingId',wedding_id,'notes',notes) ORDER BY date DESC,number DESC) FROM vendor_receipts WHERE workspace=$1),'[]') AS vendor_receipts,
 (SELECT data FROM billing_settings WHERE workspace=$1) AS billing`;
export async function snapshot(c:any,w:string){
 const r=(await c.query(SNAPSHOT_SQL,[w])).rows[0];
 return {revision:r.revision,weddings:r.weddings,movements:r.movements,goals:r.goals,history:r.history,expenses:r.expenses,employees:r.employees,invoices:r.invoices,equipment:r.equipment,vendors:r.vendors,debts:r.debts,vendorReceipts:r.vendor_receipts,billing:r.billing};
}
// Lecture seule : une requête unique est déjà cohérente, sans transaction ni verrou.
export async function readSnapshot(w:string){return snapshot(getDatabase().pool,w)}
export async function syncAlreadyApplied(c:any,w:string,requestId:string){return (await c.query("SELECT 1 FROM finance_audit WHERE workspace=$1 AND id=$2 AND action='Synchronisation'",[w,requestId])).rows.length>0}
export function errorResponse(e:any){const match=/^(400|401|403|409):(.+)$/.exec(e.message||'');return Response.json({error:match?match[2]:'Service indisponible. Réessayez sans fermer cette page.'},{status:match?Number(match[1]):503,headers:{'Cache-Control':'no-store'}})}

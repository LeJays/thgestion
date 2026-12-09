const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const math=require('../finance-math.js');
const wedding=(extra={})=>({id:'w1',client:'Aïcha & Karim',price:500000,deposit:200000,date:'2026-11-01',vendors:[],expenses:[],tasks:[],deliverables:[],reminders:[],specificCosts:{},cover:'',...extra});
function load(path,imports,globals={}){const exports={};const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.runInNewContext(code,{exports,require:id=>id in imports?imports[id]:require(id),Response,Request,URL,Date,Buffer,Set,Map,...globals});return exports}
function fakeDate(now){const Real=Date;return class extends Real{constructor(...a){super(...(a.length?a:[now]))}static now(){return new Real(now).getTime()}}}
function harness(now){
 let state={revision:0,weddings:[wedding()],expenses:[],movements:[],goals:{},history:[]};
 const statements=[];
 const lib=load('netlify/lib/finance.mts',{'@netlify/database':{getDatabase(){throw Error('Unexpected database access')}}});
 const client={async query(sql,p){statements.push(sql);
  if(sql.startsWith('INSERT INTO finance_movements'))state.movements.push({id:p[1],account:p[2],kind:p[3],amount:p[4],date:p[5],description:p[6],weddingId:p[7]});
  else if(sql.startsWith('INSERT INTO company_expenses'))state.expenses.push({id:p[1],date:p[2],category:p[3],detail:p[4],amount:p[5],paymentMethod:p[6],description:p[7]});
  else if(sql.startsWith('INSERT INTO wedding_records')){const w=JSON.parse(p[2]);state.weddings=state.weddings.filter(x=>x.id!==w.id).concat(w)}
  else if(sql.startsWith('DELETE FROM wedding_records'))state.weddings=state.weddings.filter(w=>w.id!==p[1]);
  else if(sql.startsWith('UPDATE finance_workspaces'))state.revision++;
  else if(sql.startsWith('INSERT INTO finance_audit'))state.history.push({id:p[1],date:p[2],action:p[3],data:JSON.parse(p[4])});
  else if(sql.startsWith('INSERT INTO savings_goals'))state.goals[p[1]]=p[2];
  return {rows:[]};
 }};
 let queue=Promise.resolve();
 const mock={...lib,accessFor:async req=>{lib.sameOrigin(req);return {workspace:lib.workspaceFor(req),role:req.headers.get('X-Test-Role')||'gerant',email:'test@example.com'}},withActor:fn=>fn,snapshot:async()=>structuredClone(state),readSnapshot:async()=>structuredClone(state),syncAlreadyApplied:async(c,w,id)=>state.history.some(h=>h.id===id&&h.action==='Synchronisation'),transaction:async(w,fn)=>{const run=queue.then(async()=>{const before=structuredClone(state);try{return await fn(client)}catch(e){state=before;throw e}});queue=run.catch(()=>{});return run},audit:async(c,w,action,data)=>{state.history.push({id:require('node:crypto').randomUUID(),date:new Date().toISOString(),action,data:structuredClone(data)})}};
 const handler=load('netlify/functions/finances.mts',{'../lib/finance.mjs':mock,'../../finance-math.js':math,'@netlify/blobs':{getStore(){throw Error('Unexpected file access')}}},now?{Date:fakeDate(now)}:{}).default;
 const request=async(body,headers={})=>handler(new Request('http://localhost/.netlify/functions/finances',{method:body?'POST':'GET',headers:{'X-Workspace-Key':'12345678-1234-4123-8123-123456789abc','Content-Type':'application/json',...headers},...(body?{body:JSON.stringify(body)}:{})}));
 const put=async body=>handler(new Request('http://localhost/.netlify/functions/finances',{method:'PUT',headers:{'X-Workspace-Key':'12345678-1234-4123-8123-123456789abc','Content-Type':'application/json'},body:JSON.stringify(body)}));
 const movement=(extra={})=>({action:'movement',id:'m1',account:'reserve',kind:'withdraw',amount:30000,date:'2027-05-01',description:'Retrait annuel',weddingId:null,...extra});
 return {request,put,movement,get state(){return state},statements,lib};
}
test('20 % de chaque encaissement est mis de côté automatiquement',()=>{const t=math.totals([wedding()],[],[]);assert.equal(t.generated,40000);assert.equal(t.reserved,40000);assert.equal(t.cash,160000);assert.equal(t.receivables,300000);assert.equal(math.totals([wedding({deposit:0})],[],[]).cash,0)});
test('L’argent disponible déduit prestataires, dépenses des événements, réserve et dépenses de l’entreprise',()=>{const t=math.totals([wedding({vendors:[{price:100000,paid:30000}],expenses:[{actual:10000}],specificCosts:{usb:5000}})],[{id:'e',amount:20000}],[{account:'security',kind:'deposit',amount:15000}]);assert.equal(t.vendorsDue,70000);assert.equal(t.budget,45000);assert.equal(t.cash,10000);assert.equal(t.result,500000-100000-15000-20000)});
test('Les anciens transferts de réserve ne comptent pas deux fois',()=>{const t=math.totals([wedding()],[{id:'reserve_old',amount:10000}],[{account:'reserve',kind:'deposit',amount:40000},{account:'reserve',kind:'withdraw',amount:10000}]);assert.equal(t.reserved,30000);assert.equal(t.companyExpenses,0);assert.equal(t.cash,160000)});
test('Le prochain retrait de réserve est le 1er mai',()=>{assert.equal(math.nextReserveDate('2026-11-23'),'2027-05-01');assert.equal(math.nextReserveDate('2027-03-02'),'2027-05-01');assert.equal(math.nextReserveDate('2027-05-01'),'2027-05-01');assert.ok(math.reserveUnlocked('2027-05-01'));assert.ok(!math.reserveUnlocked('2027-05-02'))});
test('Une clé absente et une origine étrangère sont refusées',async()=>{const h=harness();assert.equal((await h.request(null,{'X-Workspace-Key':''})).status,401);assert.equal((await h.request(null,{Origin:'https://untrusted.example'})).status,403)});
test('Aucun dépôt manuel dans la réserve n’est accepté',async()=>{const h=harness('2027-05-01T10:00:00Z');assert.equal((await h.request(h.movement({kind:'deposit',weddingId:'w1'}))).status,400);assert.equal(h.state.movements.length,0)});
test('La réserve ne peut pas être retirée en dehors du 1er mai',async()=>{const h=harness('2027-04-30T10:00:00Z');const r=await h.request(h.movement({date:'2027-04-30'}));assert.equal(r.status,400);assert.match((await r.json()).error,/1er mai/);assert.equal(h.state.movements.length,0)});
test('Le retrait du 1er mai est plafonné, idempotent et ne crée pas de dépense',async()=>{const h=harness('2027-05-01T10:00:00Z');assert.equal((await h.request(h.movement())).status,200);assert.equal((await h.request(h.movement())).status,200);assert.equal(h.state.movements.length,1);assert.equal(h.state.expenses.length,0);assert.equal((await h.request(h.movement({id:'m2',amount:10001}))).status,400);assert.equal((await h.request(h.movement({id:'m3',date:'2026-05-01'}))).status,400);assert.equal((await h.request(h.movement({amount:100}))).status,409)});
test('Deux retraits simultanés ne peuvent pas dépasser la réserve',async()=>{const h=harness('2027-05-01T10:00:00Z');const results=await Promise.all([h.request(h.movement({id:'a',amount:25000})),h.request(h.movement({id:'b',amount:25000}))]);assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);assert.equal(h.state.movements.length,1)});
test('Les montants décimaux et les dates impossibles sont refusés',async()=>{const h=harness();for(const extra of [{amount:2.5},{amount:-1},{amount:2147483648},{date:'2026-02-30'},{date:'2099-01-01'}])assert.equal((await h.request(h.movement(extra))).status,400)});
test('Un dépôt d’épargne ne peut pas dépasser l’argent disponible',async()=>{const h=harness();assert.equal((await h.request(h.movement({account:'security',kind:'deposit',amount:160001,date:'2026-11-01'}))).status,400);assert.equal((await h.request(h.movement({account:'security',kind:'deposit',amount:160000,date:'2026-11-01'}))).status,200)});
test('Les encaissements ne peuvent pas passer sous la réserve déjà retirée',async()=>{const h=harness('2027-05-01T10:00:00Z');await h.request(h.movement({amount:40000}));assert.equal((await h.put({revision:0,requestId:'save1',weddings:[wedding({deposit:250000})]})).status,200);assert.equal(math.totals(h.state.weddings,[],h.state.movements).reserved,10000);assert.equal(h.state.movements.length,1);assert.equal((await h.put({revision:1,requestId:'save2',weddings:[wedding({deposit:100000})]})).status,400)});
test('Les versions concurrentes et les reprises réseau préservent les dossiers',async()=>{const h=harness();const body={revision:0,requestId:'save1',weddings:[wedding({deposit:250000})]};assert.equal((await h.put(body)).status,200);assert.equal((await h.put(body)).status,200);assert.equal(h.state.revision,1);assert.equal((await h.put({...body,requestId:'save2'})).status,409);assert.equal(h.state.history.filter(x=>x.data.paymentDelta).length,1)});
test('La suppression d’un mariage payé est refusée',async()=>{const h=harness();assert.equal((await h.put({revision:0,requestId:'delete1',weddings:[]})).status,400);assert.equal(h.state.weddings.length,1)});
test('Les justificatifs sont validés et isolés par espace',async()=>{
 const lib=load('netlify/lib/finance.mts',{'@netlify/database':{}}),files=new Map();
 const handler=load('netlify/functions/finance-files.mts',{'../lib/finance.mjs':{...lib,accessFor:async req=>({workspace:lib.workspaceFor(req),role:'gerant',email:'test@example.com'}),withActor:fn=>fn},'@netlify/blobs':{getStore(){return {set:async(k,b)=>files.set(k,b),get:async k=>files.get(k)||null}}}}).default;
 const headers={'X-Workspace-Key':'12345678-1234-4123-8123-123456789abc','Content-Type':'application/pdf'};
 const upload=await handler(new Request('http://localhost/files',{method:'POST',headers,body:'%PDF-1.7 test fixture'}));assert.equal(upload.status,200);const {key}=await upload.json();
 assert.equal((await handler(new Request('http://localhost/files?key='+key,{headers}))).status,200);
 assert.equal((await handler(new Request('http://localhost/files?key='+key,{headers:{'X-Workspace-Key':'12345678-1234-4123-8123-123456789abd'}}))).status,403);
 assert.equal((await handler(new Request('http://localhost/files',{method:'POST',headers,body:'<html>not a PDF</html>'}))).status,400);
 assert.equal((await handler(new Request('http://localhost/files',{method:'POST',headers:{...headers,'Content-Type':'image/svg+xml'},body:'<svg/>'}))).status,400);
});
test('Les dépenses sont auditées, idempotentes et protégées contre les modifications concurrentes',async()=>{
 let rows=[],auditCount=0;const calls=[];
 const client={release(){},async query(sql,p){calls.push(sql);if(sql.startsWith('SELECT id,date'))return {rows:structuredClone(rows)};if(sql.startsWith('INSERT INTO company_expenses')){rows=rows.filter(e=>e.id!==p[1]).concat({id:p[1],date:p[2],category:p[3],detail:p[4],amount:p[5],paymentMethod:p[6],description:p[7],receipt:p[8]})}if(sql.startsWith('DELETE FROM company_expenses'))rows=rows.filter(e=>e.id!==p[1]);if(sql.startsWith('INSERT INTO finance_audit'))auditCount++;return {rows:[]}}};
 const lib=load('netlify/lib/finance.mts',{'@netlify/database':{getDatabase:()=>({pool:{connect:async()=>client}})}});
 const handler=load('netlify/functions/company-expenses.mts',{'../lib/finance.mjs':{...lib,accessFor:async req=>{lib.sameOrigin(req);return {workspace:lib.workspaceFor(req),role:req.headers.get('X-Test-Role')||'gerant',email:'test@example.com'}},withActor:fn=>fn,snapshot:async()=>({weddings:[wedding()],expenses:structuredClone(rows),movements:[]})},'../../finance-math.js':math}).default;
 const request=(method,body)=>handler(new Request('http://localhost/expenses',{method,headers:{'X-Workspace-Key':'12345678-1234-4123-8123-123456789abc','Content-Type':'application/json'},body:JSON.stringify(body)}));
 const expense={id:'e1',date:'2026-11-01',category:'Matériel photographique',detail:'Objectif',amount:45000,paymentMethod:'Espèces',description:'Achat',receipt:'',previous:null};
 assert.equal((await request('PUT',expense)).status,200);assert.equal((await request('PUT',expense)).status,200);assert.equal(rows.length,1);assert.equal(auditCount,1);
 assert.equal((await request('PUT',{...expense,amount:50000})).status,409);assert.equal(rows[0].amount,45000);
 assert.equal((await request('PUT',{...expense,previous:rows[0],amount:50000})).status,200);assert.equal(auditCount,2);
 assert.equal((await request('DELETE',{id:'e1',previous:rows[0]})).status,200);assert.equal(rows.length,0);assert.equal(auditCount,3);
 assert.equal((await request('PUT',{...expense,id:'reserve_locked'})).status,400);
 assert.ok(calls.some(q=>q.includes('FOR UPDATE')));assert.ok(calls.includes('COMMIT'));assert.ok(calls.includes('ROLLBACK'));
});
test('Une dépense est refusée quand le solde de l’entreprise est insuffisant',async()=>{
 let rows=[];
 const client={release(){},async query(sql,p){if(sql.startsWith('SELECT id,date'))return {rows:structuredClone(rows)};if(sql.startsWith('INSERT INTO company_expenses'))rows=rows.filter(e=>e.id!==p[1]).concat({id:p[1],date:p[2],category:p[3],detail:p[4],amount:p[5],paymentMethod:p[6],description:p[7],receipt:p[8]});return {rows:[]}}};
 const lib=load('netlify/lib/finance.mts',{'@netlify/database':{getDatabase:()=>({pool:{connect:async()=>client}})}});
 const handler=load('netlify/functions/company-expenses.mts',{'../lib/finance.mjs':{...lib,accessFor:async req=>{lib.sameOrigin(req);return {workspace:lib.workspaceFor(req),role:req.headers.get('X-Test-Role')||'gerant',email:'test@example.com'}},withActor:fn=>fn,snapshot:async()=>({weddings:[wedding()],expenses:structuredClone(rows),movements:[]})},'../../finance-math.js':math}).default;
 const request=body=>handler(new Request('http://localhost/expenses',{method:'PUT',headers:{'X-Workspace-Key':'12345678-1234-4123-8123-123456789abc','Content-Type':'application/json'},body:JSON.stringify(body)}));
 const expense={id:'e1',date:'2026-11-01',category:'Matériel photographique',detail:'Objectif',amount:160001,paymentMethod:'Espèces',description:'',receipt:'',previous:null};
 const r=await request(expense);assert.equal(r.status,400);assert.match((await r.json()).error,/insuffisant/);assert.equal(rows.length,0);
 assert.equal((await request({...expense,amount:100000})).status,200);
 assert.equal((await request({...expense,id:'e2',amount:60001})).status,400);assert.equal(rows.length,1);
 assert.equal((await request({...expense,previous:rows[0],amount:160000})).status,200);assert.equal(rows[0].amount,160000);
});

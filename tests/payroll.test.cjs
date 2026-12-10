const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const math=require('../finance-math.js');
function load(path,imports){const exports={};const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.runInNewContext(code,{exports,require:id=>id in imports?imports[id]:require(id),Response,Request,URL,Date,Buffer,Set,Map});return exports}
function harness(role='gerant'){
 let state={revision:0,weddings:[{id:'w1',client:'A',price:500000,deposit:200000,vendors:[],expenses:[],specificCosts:{}}],expenses:[],movements:[],goals:{},history:[],employees:[]};
 const lib=load('server/lib/finance.mts',{'../platform/database.mjs':{getDatabase(){throw Error('Unexpected database access')}},'../platform/identity.mjs':{getUser:async()=>null}});
 const client={async query(sql,p){
  if(sql.startsWith('INSERT INTO employees')){const e={id:p[1],name:p[2],role:p[3],phone:p[4],salary:p[5],startDate:p[6],active:p[7]};state.employees=state.employees.filter(x=>x.id!==e.id).concat(e)}
  else if(sql.startsWith('INSERT INTO company_expenses'))state.expenses.push({id:p[1],date:p[2],category:p[3],detail:p[4],amount:p[5],paymentMethod:p[6],description:p[7],receipt:p[8],employeeId:p[9],payPeriod:p[10],payKind:p[11]});
  else if(sql.startsWith('DELETE FROM company_expenses'))state.expenses=state.expenses.filter(e=>e.id!==p[1]);
  return {rows:[]};
 }};
 let queue=Promise.resolve();
 const mock={...lib,accessFor:async req=>{lib.sameOrigin(req);return {workspace:lib.workspaceFor(req),role:req.headers.get('X-Test-Role')||role,email:'test@example.com'}},withActor:fn=>fn,snapshot:async()=>structuredClone(state),transaction:async(w,fn)=>{const run=queue.then(async()=>{const before=structuredClone(state);try{return await fn(client)}catch(e){state=before;throw e}});queue=run.catch(()=>{});return run},audit:async(c,w,action,data)=>{state.history.push({action,data})}};
 const handler=load('server/routes/payroll.mts',{'../lib/finance.mjs':mock,'../../finance-math.js':math}).default;
 const post=body=>handler(new Request('http://localhost/api/payroll',{method:'POST',headers:{'X-Workspace-Key':'12345678-1234-4123-8123-123456789abc','X-Test-Role':role,'Content-Type':'application/json'},body:JSON.stringify(body)}));
 return {post,get state(){return state}};
}
const employee={action:'employee',id:'emp1',name:'Moussa',role:'Assistant',phone:'',salary:50000,startDate:'2026-01-01',active:true};
const salary=(extra={})=>({action:'pay',id:'pay_1',employeeId:'emp1',kind:'salary',period:'2026-10',amount:50000,date:'2026-10-31',paymentMethod:'Espèces',description:'',...extra});
test('Le salaire mensuel est payé une seule fois par mois et réduit l’argent disponible',async()=>{
 const h=harness();assert.equal((await h.post(employee)).status,200);
 assert.equal((await h.post(salary())).status,200);
 assert.equal((await h.post(salary())).status,200,'même référence : idempotent');
 assert.equal(h.state.expenses.length,1);
 assert.equal((await h.post(salary({id:'pay_2'}))).status,400,'deuxième salaire du même mois refusé');
 assert.equal((await h.post(salary({id:'pay_3',period:'2026-11',date:'2026-11-01'}))).status,200);
 const t=math.totals(h.state.weddings,h.state.expenses,h.state.movements);assert.equal(t.companyExpenses,100000);assert.equal(t.cash,160000-100000);
 assert.equal(h.state.expenses[0].category,'Salaires');
});
test('Une prime exige un motif et peut être versée plusieurs fois',async()=>{
 const h=harness();await h.post(employee);
 assert.equal((await h.post(salary({id:'pay_b0',kind:'bonus',amount:10000}))).status,400);
 assert.equal((await h.post(salary({id:'pay_b1',kind:'bonus',amount:10000,description:'Mariage réussi'}))).status,200);
 assert.equal((await h.post(salary({id:'pay_b2',kind:'bonus',amount:5000,description:'Heures supplémentaires'}))).status,200);
 assert.deepEqual(h.state.expenses.map(e=>e.category),['Primes de travail','Primes de travail']);
});
test('Un paiement dépassant l’argent disponible est toujours refusé',async()=>{
 const h=harness();await h.post(employee);
 const r=await h.post(salary({amount:200000}));assert.equal(r.status,400);assert.match((await r.json()).error,/insuffisant/);
 assert.equal((await h.post(salary({amount:200000,confirmOverdraft:true}))).status,400);assert.equal(h.state.expenses.length,0);
});
test('Les paiements invalides, futurs ou pour un employé inactif sont refusés, l’annulation fonctionne',async()=>{
 const h=harness();await h.post(employee);
 for(const extra of [{id:'x1'},{employeeId:'nobody'},{amount:1.5},{period:'2026-13'},{date:'2099-01-01'}])assert.equal((await h.post(salary(extra))).status,400);
 await h.post(salary());assert.equal((await h.post({action:'cancel',id:'pay_1'})).status,200);assert.equal(h.state.expenses.length,0);
 await h.post({...employee,active:false});assert.equal((await h.post(salary({id:'pay_9'}))).status,400);
 assert.equal((await h.post({...employee,salary:0})).status,400);
});
test('Un administrateur peut ajouter un employé',async()=>{
 const h=harness('admin');
 assert.equal((await h.post(employee)).status,200);
 assert.equal(h.state.employees[0].name,employee.name);
});

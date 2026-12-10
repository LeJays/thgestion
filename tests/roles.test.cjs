const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const math=require('../finance-math.js');
function load(path,imports){const exports={};const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.runInNewContext(code,{exports,require:id=>id in imports?imports[id]:require(id),Response,Request,URL,Date,Buffer,Set,Map});return exports}
const lib=load('server/lib/finance.mts',{'../platform/database.mjs':{getDatabase(){throw Error('Unexpected database access')}},'../platform/identity.mjs':{getUser:async()=>null}});
const wedding={id:'w1',type:'mariage',client:'Aïcha & Karim',price:500000,deposit:200000,date:'2026-11-01',vendors:[{id:'v1',name:'Vidéaste',price:80000,paid:30000}],expenses:[{id:'e1',category:'Transport',planned:10000,actual:8000}],tasks:[],deliverables:[],reminders:[],specificCosts:{usb:5000},cover:'',reservePct:20};
function harness(role){
 let state={revision:1,weddings:[structuredClone(wedding)],expenses:[{id:'x',amount:1000}],movements:[{id:'m',account:'security',kind:'deposit',amount:5000}],goals:{security:1},history:[{id:'h',action:'Dépense ajoutée',data:{}}],employees:[{id:'p',salary:100000}],invoices:[{id:'i'}],equipment:[{id:'q'}],debts:[{id:'d'}],vendors:[],billing:null};
 const client={async query(sql,p){
  if(sql.startsWith('INSERT INTO wedding_records')){const w=JSON.parse(p[2]);state.weddings=state.weddings.filter(x=>x.id!==w.id).concat(w)}
  else if(sql.startsWith('UPDATE finance_workspaces'))state.revision++;
  return {rows:[]};
 }};
 const mock={...lib,accessFor:async()=>({workspace:'w',role,email:role+'@example.com'}),withActor:fn=>fn,snapshot:async()=>structuredClone(state),readSnapshot:async()=>structuredClone(state),syncAlreadyApplied:async()=>false,transaction:async(w,fn)=>fn(client),audit:async()=>{}};
 const imports={'../lib/finance.mjs':mock,'../../finance-math.js':math,'../platform/blobs.mjs':{getStore(){throw Error('Unexpected file access')}}};
 const finances=load('server/routes/finances.mts',imports).default;
 const payroll=load('server/routes/payroll.mts',imports).default;
 const call=(handler,method,body)=>handler(new Request('http://localhost/x',{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}));
 return {finances:(m,b)=>call(finances,m,b),payroll:b=>call(payroll,'POST',b),get state(){return state}};
}
test('Un assistant ne reçoit aucun montant ni donnée financière',async()=>{
 const h=harness('assistant');const data=await (await h.finances('GET')).json();
 const w=data.weddings[0];
 assert.equal(w.price,0);assert.equal(w.deposit,0);assert.equal(w.vendors[0].price,0);assert.equal(w.vendors[0].paid,0);assert.equal(w.vendors[0].name,'Vidéaste');assert.deepEqual(w.expenses,[]);assert.equal(w.specificCosts.usb,0);
 for(const k of ['expenses','movements','history','employees','invoices','equipment','debts'])assert.deepEqual(data[k],[],k);
 assert.deepEqual(data.goals,{});
});
test('Le gérant reçoit toutes les données',async()=>{
 const data=await (await harness('gerant').finances('GET')).json();
 assert.equal(data.weddings[0].price,500000);assert.equal(data.employees.length,1);
});
test('L’administrateur reçoit toutes les données',async()=>{
 const data=await (await harness('admin').finances('GET')).json();
 assert.equal(data.weddings[0].price,500000);assert.equal(data.employees.length,1);
});
test('Les modifications d’un assistant gardent les montants enregistrés',async()=>{
 const h=harness('assistant');const view=(await (await h.finances('GET')).json()).weddings[0];
 const edited={...view,client:'Aïcha & Karim N.',price:1,deposit:999999,vendors:[{...view.vendors[0],paid:80000},{id:'v2',name:'Drone',price:50000,paid:50000}],expenses:[{id:'e9',category:'Faux',planned:0,actual:400000}]};
 const r=await h.finances('PUT',{requestId:'r1',revision:1,weddings:[edited]});assert.equal(r.status,200);
 const saved=h.state.weddings[0];
 assert.equal(saved.client,'Aïcha & Karim N.');assert.equal(saved.price,500000);assert.equal(saved.deposit,200000);
 assert.deepEqual(saved.vendors.map(v=>[v.id,v.price,v.paid]),[['v1',80000,30000],['v2',0,0]]);
 assert.deepEqual(saved.expenses,wedding.expenses);assert.deepEqual(saved.specificCosts,{usb:5000});
 const back=await r.json();assert.equal(back.weddings[0].price,0);
});
test('Un assistant ne peut pas retirer un prestataire déjà rémunéré',async()=>{
 const h=harness('assistant');const view=(await (await h.finances('GET')).json()).weddings[0];
 await h.finances('PUT',{requestId:'r2',revision:1,weddings:[{...view,vendors:[]}]});
 assert.deepEqual(h.state.weddings[0].vendors.map(v=>v.id),['v1']);
});
test('Les opérations financières sont réservées au gérant',async()=>{
 const h=harness('assistant');
 assert.equal((await h.finances('POST',{action:'goal',account:'security',amount:5})).status,403);
 assert.equal((await h.payroll({action:'cancel',id:'pay_x'})).status,403);
});

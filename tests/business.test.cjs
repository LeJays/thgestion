const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const math=require('../finance-math.js'),biz=require('../business-math.js');
function load(path,imports){const exports={};const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.runInNewContext(code,{exports,require:id=>id in imports?imports[id]:require(id),Response,Request,URL,Date,Buffer,Set,Map,JSON,Number,String,Array,Object,Error}); return exports}
function harness(){
 let state={revision:0,weddings:[{id:'w1',client:'Mme Ruth',date:'2026-10-01',price:500000,deposit:200000,vendors:[],expenses:[],specificCosts:{}}],expenses:[],movements:[],goals:{},history:[],employees:[],invoices:[],equipment:[],billing:null};
 const lib=load('netlify/lib/finance.mts',{'@netlify/database':{getDatabase(){throw Error('Unexpected database access')}}});
 const client={async query(sql,p){
  if(sql.startsWith('INSERT INTO invoices')){const [,id,weddingId,kind,number,issueDate,dueDate,status,client,total,paid,data,sourceId]=p;state.invoices=state.invoices.filter(i=>i.id!==id).concat({...JSON.parse(data),id,weddingId,kind,number,issueDate,dueDate,status,client,total,paid,sourceId:state.invoices.find(i=>i.id===id)?.sourceId??sourceId})}
  else if(sql.startsWith("UPDATE invoices SET status='Convertie'"))state.invoices.find(i=>i.id===p[1]).status='Convertie';
  else if(sql.startsWith('DELETE FROM invoices'))state.invoices=state.invoices.filter(i=>i.id!==p[1]);
  else if(sql.startsWith('INSERT INTO equipment')){const [,id,name,category,serial,purchaseDate,purchasePrice,currentValue,status,notes]=p;state.equipment=state.equipment.filter(e=>e.id!==id).concat({id,name,category,serial,purchaseDate,purchasePrice,currentValue,status,notes})}
  else if(sql.startsWith('DELETE FROM equipment'))state.equipment=state.equipment.filter(e=>e.id!==p[1]);
  else if(sql.startsWith('INSERT INTO vendor_receipts')){const [,id,number,date,person,phone,role,amount,paymentMethod,purpose,weddingId,notes]=p;state.vendorReceipts=(state.vendorReceipts||[]).filter(r=>r.id!==id).concat({id,number,date,person,phone,role,amount,paymentMethod,purpose,weddingId,notes})}
  else if(sql.startsWith('DELETE FROM vendor_receipts'))state.vendorReceipts=state.vendorReceipts.filter(r=>r.id!==p[1]);
  else if(sql.startsWith('INSERT INTO billing_settings'))state.billing=JSON.parse(p[1]);
  return {rows:[]};
 }};
 const mock={...lib,accessFor:async req=>{lib.sameOrigin(req);return {workspace:lib.workspaceFor(req),role:req.headers.get('X-Test-Role')||'gerant',email:'test@example.com'}},withActor:fn=>fn,snapshot:async()=>structuredClone(state),transaction:async(w,fn)=>{const before=structuredClone(state);try{return await fn(client)}catch(e){state=before;throw e}},audit:async(c,w,action,data)=>{state.history.push({action,data})}};
 const handler=load('netlify/functions/business.mts',{'../lib/finance.mjs':mock,'../../business-math.js':biz}).default;
 const post=async body=>{const r=await handler(new Request('http://localhost/.netlify/functions/business',{method:'POST',headers:{'X-Workspace-Key':'12345678-1234-4123-8123-123456789abc','Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,body:await r.json()}};
 return {post,get state(){return state}};
}
const invoice=(extra={})=>({action:'invoice',id:'inv_1',weddingId:'w1',kind:'facture',number:'',issueDate:'2026-10-02',dueDate:'2026-10-17',status:'Émise',client:'Mme Ruth',clientContact:'',title:'COUVERTURE PHOTO',description:'• Photos',items:[{label:'Pack basic',qty:1,unitPrice:500000}],discount:0,paid:200000,conditions:'',notes:'',...extra});

test('Une facture est numérotée automatiquement et son total est recalculé par le serveur',async()=>{
 const h=harness();
 const r=await h.post(invoice({total:1}));assert.equal(r.status,200);
 assert.equal(h.state.invoices[0].number,'FAC-2026-001');assert.equal(h.state.invoices[0].total,500000);
 assert.equal((await h.post(invoice({id:'inv_2'}))).status,200);
 assert.equal(h.state.invoices.find(i=>i.id==='inv_2').number,'FAC-2026-002');
 assert.equal((await h.post(invoice({id:'inv_1',items:[{label:'Pack',qty:2,unitPrice:150000}],discount:50000,paid:0,number:'FAC-2026-001'}))).status,200,'facture modifiable');
 assert.equal(h.state.invoices.find(i=>i.id==='inv_1').total,250000);
});
test('Numéro imposé ignoré, avance trop élevée et prestation inconnue sont refusés',async()=>{
 const h=harness();await h.post(invoice({number:'A-1'}));
 assert.equal(h.state.invoices[0].number,'FAC-2026-001','le numéro est toujours automatique');
 assert.equal((await h.post(invoice({id:'inv_2',number:'FAC-2026-001'}))).status,200);
 assert.equal(h.state.invoices.find(i=>i.id==='inv_2').number,'FAC-2026-002');
 assert.equal((await h.post(invoice({id:'inv_3',paid:600000}))).status,400);
 assert.equal((await h.post(invoice({id:'inv_4',weddingId:'nope'}))).status,400);
 assert.equal((await h.post(invoice({id:'inv_5',items:[]}))).status,400);
 assert.equal((await h.post(invoice({id:'inv_6',kind:'proforma',status:'Payée'}))).status,400,'statut propre au type');
});
test('Une proforma se convertit une seule fois en facture',async()=>{
 const h=harness();
 await h.post(invoice({id:'pro_1',kind:'proforma',status:'Envoyée',paid:0}));
 assert.equal(h.state.invoices[0].number,'PRO-2026-001');
 assert.equal((await h.post({action:'convert',id:'pro_1',newId:'inv_9',issueDate:'2026-10-05'})).status,200);
 const f=h.state.invoices.find(i=>i.id==='inv_9');
 assert.equal(f.kind,'facture');assert.equal(f.number,'FAC-2026-001');assert.equal(f.sourceId,'pro_1');assert.equal(f.dueDate,'2026-10-20');
 assert.equal(h.state.invoices.find(i=>i.id==='pro_1').status,'Convertie');
 assert.equal((await h.post({action:'convert',id:'pro_1',newId:'inv_9',issueDate:'2026-10-05'})).status,200,'double clic idempotent');
 assert.equal((await h.post({action:'convert',id:'pro_1',newId:'inv_10',issueDate:'2026-10-05'})).status,400);
 assert.equal(h.state.invoices.length,2);
});
test('Le matériel et les coordonnées de facturation sont validés',async()=>{
 const h=harness();
 assert.equal((await h.post({action:'equipment',id:'eq1',name:'Sony A7 III',category:'Boîtier photo',purchaseDate:'2025-01-01',purchasePrice:1200000,currentValue:900000,status:'En service'})).status,200);
 assert.equal((await h.post({action:'equipment',id:'eq2',name:'',currentValue:1})).status,400);
 assert.equal((await h.post({action:'equipment',id:'eq3',name:'Drone',currentValue:1,status:'Inconnu'})).status,400);
 assert.equal(h.state.equipment.length,1);
 assert.equal((await h.post({action:'equipment-delete',id:'eq1'})).status,200);assert.equal(h.state.equipment.length,0);
 assert.equal((await h.post({action:'billing',companyName:'TH PHOTOGRAPHY',phone:'+237',dueDays:10})).status,200);
 assert.equal(h.state.billing.dueDays,10);
 assert.equal((await h.post({action:'billing',companyName:'',dueDays:10})).status,400);
});
test('Les alertes signalent factures échues, soldes clients, prestataires, salaires et trésorerie',()=>{
 const weddings=[
  {id:'a',client:'A',date:'2026-09-01',price:300000,deposit:100000,vendors:[{name:'Vidéaste',price:50000,paid:0}]},
  {id:'b',client:'B',date:'2026-09-10',price:200000,deposit:50000,vendors:[]},
  {id:'c',client:'C',date:'2026-12-10',price:200000,deposit:0,vendors:[]}];
 const invoices=[{id:'i1',kind:'facture',status:'Émise',weddingId:'a',number:'FAC-1',client:'A',dueDate:'2026-10-01',total:300000,paid:100000},
  {id:'i2',kind:'facture',status:'Payée',weddingId:'b',number:'FAC-2',dueDate:'2026-10-01',total:200000,paid:50000},
  {id:'i3',kind:'proforma',status:'Envoyée',weddingId:'c',number:'PRO-1',dueDate:'2026-10-01',total:200000,paid:0}];
 const employees=[{id:'e',name:'Moussa',salary:50000,active:true,startDate:'2026-01-01'}];
 const list=biz.alerts({weddings,invoices,employees,expenses:[],cash:-10,today:'2026-11-23'});
 const types=list.map(a=>a.type).sort();
 assert.deepEqual(types,['cash','client','invoice','salary','vendor']);
 assert.equal(list.find(a=>a.type==='invoice').amount,200000);
 assert.equal(list.find(a=>a.type==='client').weddingId,'b','pas de doublon avec la facture en retard');
 assert.ok(!biz.alerts({weddings,invoices,employees,expenses:[],cash:0,today:'2026-12-05'}).some(a=>a.type==='salary'),'paie prévue le 5 : pas encore en retard');
 assert.ok(biz.alerts({weddings,invoices,employees,expenses:[],cash:0,today:'2026-12-06'}).some(a=>a.type==='salary'));
});
test('Les indicateurs calculent marge, CA, dépenses du mois, matériel et dettes',()=>{
 const weddings=[{id:'a',date:'2026-03-05',price:400000,deposit:400000,vendors:[{price:100000,paid:50000}],expenses:[],specificCosts:{}},{id:'b',date:'2025-03-05',price:200000,deposit:0,vendors:[],expenses:[],specificCosts:{}}];
 const expenses=[{id:'x',date:'2026-11-02',amount:20000},{id:'reserve_y',date:'2026-11-02',amount:99999}];
 const t=math.totals(weddings,expenses,[]);
 const k=biz.kpis({weddings,expenses,history:[{date:'2026-11-03',data:{costDelta:5000}}],equipment:[{currentValue:700000,purchasePrice:1000000,status:'En service'},{currentValue:5,purchasePrice:5,status:'Vendu'}],totals:t,year:'2026',today:'2026-11-23'});
 assert.equal(k.revenue,400000);assert.equal(k.costs,120000);assert.equal(k.marginPct,70);
 assert.equal(k.revenueByMonth[2],400000);assert.equal(k.growthPct,100);
 assert.equal(k.monthExpenses,25000);assert.equal(k.equipmentValue,700000);assert.equal(k.supplierDebt,50000);
});

test('Les reçus prestataires sont numérotés par année et validés par le serveur',async()=>{
 const h=harness(),rc=(x={})=>({action:'vendor-receipt',id:'vr_1',date:'2026-10-02',person:'Paul Photo',phone:'656000000',role:'Photographe',amount:50000,paymentMethod:'Espèces',purpose:'Paiement',weddingId:'w1',notes:'',...x});
 assert.equal((await h.post(rc())).status,200);
 assert.equal((await h.post(rc({id:'vr_2'}))).status,200);
 assert.deepEqual(h.state.vendorReceipts.map(r=>r.number),['RV-2026-0001','RV-2026-0002']);
 assert.equal((await h.post(rc({amount:75000}))).status,200);
 assert.equal(h.state.vendorReceipts.find(r=>r.id==='vr_1').number,'RV-2026-0001');
 assert.equal((await h.post(rc({id:'vr_3',amount:0}))).status,400);
 assert.equal((await h.post(rc({id:'vr_3',weddingId:'inconnu'}))).status,400);
 assert.equal((await h.post(rc({id:'vr_3',date:'2027-01-05'}))).status,200);
 assert.equal(h.state.vendorReceipts.find(r=>r.id==='vr_3').number,'RV-2027-0001');
 assert.equal((await h.post({action:'vendor-receipt-delete',id:'vr_2'})).status,200);
 assert.equal(h.state.vendorReceipts.length,2);
});

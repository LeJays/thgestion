const {test,expect}=require('@playwright/test');
const mockAccount=page=>page.route('**/.netlify/functions/account',r=>r.fulfill({json:{user:{email:'gerant@example.com'},member:{email:'gerant@example.com',role:'gerant',name:'Gérant'},setup:{available:false,reason:''},members:[]}}));
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const biz=require('../business-math.js');
test.setTimeout(60000);
// Le vrai gestionnaire « business » tourne ici sur un état en mémoire : l'interface est testée de bout en bout.
function load(path,imports){const exports={};const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.runInNewContext(code,{exports,require:id=>id in imports?imports[id]:require(id),Response,Request,URL,Date,Buffer,Set,Map,JSON,Number,String,Array,Object,Error});return exports}
const today=new Date().toISOString().slice(0,10);
async function mockAPI(page){
 const state={revision:1,weddings:[{id:'w1',type:'evenement',client:'Mme Tchoupi Ruth',date:'2026-09-12',venue:'Yaoundé',phone:'+237 600 00 00 00',price:125000,deposit:50000,color:'#5b7fa6',cover:'',notes:'Anniversaire',status:'',deliveryDate:'',deliveryLink:'',deliveryStatus:'Non commencé',reservePct:20,specificCosts:{},vendors:[{id:'v1',role:'Vidéaste',name:'Paul',phone:'',price:30000,paid:10000}],tasks:[],deliverables:[{id:'d1',name:'Galerie privée en ligne',done:false}],expenses:[],reminders:[]}],expenses:[],movements:[],goals:{},history:[],employees:[],invoices:[],equipment:[],billing:null};
 const lib=load('netlify/lib/finance.mts',{'@netlify/database':{getDatabase(){throw Error('no db')}}});
 const client={async query(sql,p){
  if(sql.startsWith('INSERT INTO invoices')){const [,id,weddingId,kind,number,issueDate,dueDate,status,client,total,paid,data,sourceId]=p;const old=state.invoices.find(i=>i.id===id);state.invoices=state.invoices.filter(i=>i.id!==id).concat({...JSON.parse(data),id,weddingId,kind,number,issueDate,dueDate,status,client,total,paid,sourceId:old?.sourceId??sourceId})}
  else if(sql.startsWith("UPDATE invoices SET status='Convertie'"))state.invoices.find(i=>i.id===p[1]).status='Convertie';
  else if(sql.startsWith('DELETE FROM invoices'))state.invoices=state.invoices.filter(i=>i.id!==p[1]);
  else if(sql.startsWith('INSERT INTO equipment')){const [,id,name,category,serial,purchaseDate,purchasePrice,currentValue,status,notes]=p;state.equipment=state.equipment.filter(e=>e.id!==id).concat({id,name,category,serial,purchaseDate,purchasePrice,currentValue,status,notes})}
  else if(sql.startsWith('INSERT INTO billing_settings'))state.billing=JSON.parse(p[1]);
  return {rows:[]};
 }};
 const handler=load('netlify/functions/business.mts',{'../lib/finance.mjs':{...lib,accessFor:async req=>{lib.sameOrigin(req);return {workspace:lib.workspaceFor(req),role:req.headers.get('X-Test-Role')||'gerant',email:'test@example.com'}},withActor:fn=>fn,snapshot:async()=>structuredClone(state),transaction:async(w,fn)=>fn(client),audit:async(c,w,action,data)=>{state.history.push({id:'h'+state.history.length,date:new Date().toISOString(),action,data})}},'../../business-math.js':biz}).default;
 await page.route('**/.netlify/functions/**',async route=>{
  const req=route.request(),endpoint=new URL(req.url()).pathname.split('/').pop();
  if(endpoint==='business'){const r=await handler(new Request('http://localhost/.netlify/functions/business',{method:'POST',headers:{'X-Workspace-Key':req.headers()['x-workspace-key'],'Content-Type':'application/json'},body:req.postData()}));return route.fulfill({status:r.status,json:await r.json()})}
  if(endpoint==='finances'){if(req.method()==='PUT'){const b=req.postDataJSON();state.weddings=b.weddings;state.revision++}return route.fulfill({json:state})}
  if(endpoint==='wedding-programs')return route.fulfill({json:[]});
  return route.fulfill({json:[]});
 });
 return state;
}
for(const [name,width,height] of [['ordinateur',1440,1000],['téléphone',390,844]]){
 test('Factures, alertes, indicateurs et matériel sur '+name,async({page})=>{
  await page.setViewportSize({width,height});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  const state=await mockAPI(page);
  await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
  const view=page.locator('#workspaceView');
  // Alertes automatiques et indicateurs
  await expect(view).toContainText('Paiement client en retard');await expect(view).toContainText('Prestataires à payer');
  await expect(page.locator('#mainNav [data-page="overview"] .nav-badge')).toHaveText('2');
  await expect(view).toContainText('Marge bénéficiaire');await expect(view).toContainText('Dettes fournisseurs');await expect(view).toContainText('20 000 FCFA');
  await page.screenshot({path:`test-results/business-overview-${name}.png`,fullPage:true});
  // Facture depuis la fiche de la prestation
  await page.locator('[data-alert-record="w1"]').first().click();
  await page.locator('#detailTabs [data-tab="invoices"]').click();
  await page.locator('#weddingInvoices [data-new-doc="facture"]').click();
  await expect(page.locator('#invClient')).toHaveValue('Mme Tchoupi Ruth');
  await expect(page.locator('#invPaid')).toHaveValue('50000');
  await page.locator('#invIssue').fill('2026-09-15');await page.locator('#invDue').fill('2026-10-01');
  await page.locator('#invAddLine').click();
  await page.locator('[data-line="1"][data-k="label"]').fill('Clé USB personnalisée');
  await page.locator('[data-line="1"][data-k="unitPrice"]').fill('5000');
  await expect(page.locator('#invLive')).toContainText('130 000');
  await page.screenshot({path:`test-results/business-editor-${name}.png`});
  await page.locator('#invSave').click();
  await expect(page.locator('#invoiceEditor')).not.toBeVisible();
  expect(state.invoices).toHaveLength(1);expect(state.invoices[0].total).toBe(130000);expect(state.invoices[0].number).toBe('FAC-2026-001');
  await expect(page.locator('#weddingInvoices')).toContainText('En retard');
  // Aperçu imprimable
  await page.locator('#weddingInvoices [data-inv-preview]').click();
  await expect(page.locator('#invPreviewPage .inv-doc')).toContainText('NET À PAYER');
  await expect(page.locator('#invPreviewPage .inv-doc')).toContainText('130 000');
  await page.screenshot({path:`test-results/business-preview-${name}.png`});
  await page.locator('#invPreviewClose').click();
  // Proforma convertie en facture
  await page.locator('#weddingInvoices [data-new-doc="proforma"]').click();await page.locator('#invSave').click();
  await expect(page.locator('#invoiceEditor')).not.toBeVisible();
  await page.locator('[data-inv-convert]').click();
  await expect(page.locator('#invoiceEditor')).toBeVisible();await page.locator('#invCancel').click();
  expect(state.invoices.filter(i=>i.kind==='facture')).toHaveLength(2);
  // Page factures : alerte facture en retard
  await page.locator('#mainNav [data-page="invoices"]').click();
  await expect(view).toContainText('Factures en retard');
  await page.locator('#invStatusFilter').selectOption('late');await expect(view.locator('.card:not(#employeeReceipts):not(#vendorReceipts) tbody tr')).toHaveCount(1);
  // Matériel
  await page.locator('#mainNav [data-page="equipment"]').click();
  await page.locator('#eqName').fill('Sony A7 III');await page.locator('#eqPrice').fill('1200000');await page.locator('#eqDate').fill('2025-01-01');
  await page.locator('#eqEstimate').click();await expect(page.locator('#eqValue')).not.toHaveValue('');
  await page.locator('#eqValue').fill('900000');await page.locator('#eqSave').click();
  await expect(view).toContainText('Sony A7 III');expect(state.equipment[0].currentValue).toBe(900000);
  await page.screenshot({path:`test-results/business-equipment-${name}.png`,fullPage:true});
  await page.locator('#mainNav [data-page="overview"]').click();
  await expect(view.locator('.kpi',{hasText:'Valeur du matériel'})).toContainText('900 000');
  await expect(view).toContainText('Facture '+state.invoices.find(i=>i.dueDate==='2026-10-01').number+' en retard');
  expect(errors).toEqual([]);
 });
}
test('Reçu de paiement professionnel pour un employé',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const state=await mockAPI(page);
 const month=today.slice(0,7);
 state.employees=[{id:'e1',name:'Jean Mbarga',role:'Assistant photographe',phone:'+237 690 00 00 00',salary:80000,startDate:'2026-01-01',active:true}];
 state.expenses=[{id:'pay_1',date:today,category:'Salaires',detail:'Salaire · Jean Mbarga',amount:80000,paymentMethod:'Mobile Money',description:'',receipt:'',employeeId:'e1',payPeriod:month,payKind:'salary'}];
 await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
 await page.locator('#mainNav [data-page="invoices"]').click();
 await expect(page.locator('#newDocEmployee')).toHaveCount(0);
 await expect(page.locator('#employeeReceipts')).toContainText('RP-'+today.slice(0,4)+'-0001');await expect(page.locator('#employeeReceipts')).toContainText('Jean Mbarga');
 await page.locator('#mainNav [data-page="payroll"]').click();
 await expect(page.locator('[data-new-emp-invoice]')).toHaveCount(0);
 await expect(page.locator('#employeeReceipts')).toContainText('Voir / imprimer le reçu');
 await page.locator('#employeeReceipts [data-receipt-pay="pay_1"]').click();
 const doc=page.locator('#invPreviewPage .inv-receipt');
 await expect(doc.locator('.rc-copy')).toHaveCount(2);
 await expect(doc).toContainText('Reçu de paiement');await expect(doc).toContainText('RP-'+today.slice(0,4)+'-0001');
 await expect(doc).toContainText('Jean Mbarga');await expect(doc).toContainText('Quatre-vingt-mille francs CFA');
 await expect(doc).toContainText('Mobile Money');await expect(doc).toContainText('Reçu pour acquit');
 await expect(doc).toContainText('Fait à Yaoundé');await expect(doc).toContainText('Original');await expect(doc).toContainText('Duplicata');
 await expect(doc.locator('.inv-cachet')).toHaveCount(2);
 const box=await doc.boundingBox(),sheet=await doc.locator('.inv-sheet').evaluate(el=>({h:el.scrollHeight,t:el.style.transform}));
 expect(sheet.t).toBe('');expect(sheet.h).toBeLessThanOrEqual(Math.ceil(box.height)+2);
 await page.screenshot({path:'test-results/employee-receipt.png'});
 await doc.screenshot({path:'test-results/employee-receipt-doc.png'});
 expect(errors).toEqual([]);
});

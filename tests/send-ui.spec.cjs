const {test,expect}=require('@playwright/test');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const biz=require('../business-math.js');
test.setTimeout(90000);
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
  else if(sql.startsWith('INSERT INTO vendor_receipts')){const [,id,number,date,person,phone,role,amount,paymentMethod,purpose,weddingId,notes]=p;state.vendorReceipts=(state.vendorReceipts||[]).filter(r=>r.id!==id).concat({id,number,date,person,phone,role,amount,paymentMethod,purpose,weddingId,notes})}
  else if(sql.startsWith('INSERT INTO billing_settings'))state.billing=JSON.parse(p[1]);
  return {rows:[]};
 }};
 const handler=load('netlify/functions/business.mts',{'../lib/finance.mjs':{...lib,accessFor:async req=>{lib.sameOrigin(req);return {workspace:lib.workspaceFor(req),role:'gerant',email:'test@example.com'}},withActor:fn=>fn,snapshot:async()=>structuredClone(state),transaction:async(w,fn)=>fn(client),audit:async(c,w,action,data)=>{state.history.push({id:'h'+state.history.length,date:new Date().toISOString(),action,data})}},'../../business-math.js':biz}).default;
 // Liens de consultation : la publication exige un compte gérant (Identity), simulée ici.
 const sharedDocs=new Map();
 await page.context().route('**/document/*',route=>{const d=sharedDocs.get(new URL(route.request().url()).pathname.split('/').pop());if(!d)return route.fulfill({status:404,body:'Document introuvable'});return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="fr"><head><meta charset="utf-8"><base href="http://localhost:8889/"><title>${d.title}</title><link rel="stylesheet" href="finance.css"><link rel="stylesheet" href="business.css"></head><body>${d.html}</body></html>`})});
 await page.route('**/.netlify/functions/**',async route=>{
  const req=route.request(),endpoint=new URL(req.url()).pathname.split('/').pop();
  if(endpoint==='business'){const r=await handler(new Request('http://localhost/.netlify/functions/business',{method:'POST',headers:{'X-Workspace-Key':req.headers()['x-workspace-key'],'Content-Type':'application/json'},body:req.postData()}));return route.fulfill({status:r.status,json:await r.json()})}
  if(endpoint==='finances'){if(req.method()==='PUT'){const b=req.postDataJSON();state.weddings=b.weddings;state.revision++}return route.fulfill({json:state})}
  if(endpoint==='shared-docs'){const {title,html}=req.postDataJSON();const token='doc'+String(sharedDocs.size).padStart(21,'0');sharedDocs.set(token,{title,html});return route.fulfill({json:{url:'http://localhost:8889/document/'+token}})}
  if(endpoint==='wedding-programs')return route.fulfill({json:[]});
  if(endpoint==='account')return route.fulfill({json:{user:{email:'gerant@example.com'},member:{email:'gerant@example.com',role:'gerant',name:'Gérant'},setup:{available:false,reason:''},members:[]}});
  return route.fulfill({json:[]});
 });
 return state;
}
for(const [name,width,height] of [['ordinateur',1440,1000],['téléphone',390,844]]){
 test('Reçu prestataire et envoi des documents sur '+name,async({page,context})=>{
  await page.setViewportSize({width,height});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await mockAPI(page);
  await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
  // Reçu depuis l'onglet Équipe de la prestation
  await page.locator('[data-alert-record="w1"]').first().click();
  await page.locator('#detailTabs [data-tab="team"]').click();
  await page.locator('[data-vr-line="v1"]').click();
  await expect(page.locator('#vrPerson')).toHaveValue('Paul');
  await page.locator('#vrSaveSend').click();
  const send=page.locator('#sendDialog');await expect(send).toBeVisible();
  await expect(page.locator('#sendName')).toHaveValue('Paul');
  // Reçu : envoi direct en PDF, sans lien de consultation
  await expect(page.locator('#sendLink')).toContainText('Reçu prêt',{timeout:20000});
  await expect(page.locator('#sendLink a')).toHaveCount(0);
  const msgText=await page.locator('#sendMessage').inputValue();
  expect(msgText).toContain('RV-');expect(msgText).toContain('ci-joint');expect(msgText).not.toContain('http');
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#sendDownload').click()]);
  expect(download.suggestedFilename()).toMatch(/^Recu-de-paiement-RV-.*\.pdf$/);
  const pdfPath=await download.path();expect(fs.readFileSync(pdfPath).slice(0,5).toString()).toBe('%PDF-');
  expect(fs.statSync(pdfPath).size).toBeGreaterThan(20000);
  // Choisir un autre destinataire : un client
  await page.locator('#sendTo').selectOption('client:w1');
  await expect(page.locator('#sendName')).toHaveValue('Mme Tchoupi Ruth');
  expect(await page.locator('#sendWa').getAttribute('href')).toContain('https://wa.me/237600000000');
  await page.screenshot({path:`test-results/send-dialog-${name}.png`});
  fs.copyFileSync(pdfPath,`test-results/recu-${name}.pdf`);
  await page.locator('#sendClose').click();
  // Proforma envoyée au client, puis à un prestataire
  await page.locator('#detailTabs [data-tab="invoices"]').click();
  await page.locator('#weddingInvoices [data-new-doc="proforma"]').click();
  await page.locator('#invSave').click();await expect(page.locator('#invoiceEditor')).toBeHidden();
  await page.locator('#weddingInvoices [data-inv-send]').first().click();
  await expect(page.locator('#sendName')).toHaveValue('Mme Tchoupi Ruth');
  await expect(page.locator('#sendLink a')).toBeVisible({timeout:15000});
  expect(await page.locator('#sendMessage').inputValue()).toContain('facture proforma');
  const proUrl=await page.locator('#sendLink a').textContent();
  const pro=await context.newPage();await pro.goto(proUrl);await expect(pro.locator('.inv-facture.is-proforma')).toBeVisible();await expect(pro.locator('.inv-cachet')).toHaveCount(0);await expect(pro.locator('.iv-signline')).toHaveCount(0);await expect(pro.locator('body')).not.toContainText('La Direction');await pro.close();
  await page.locator('#sendClose').click();
  // Envoi d'une proforma au client
  expect(errors).toEqual([]);
 });
}

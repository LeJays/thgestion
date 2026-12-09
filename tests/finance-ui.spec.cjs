const {test,expect}=require('@playwright/test');
const mockAccount=page=>page.route('**/.netlify/functions/account',r=>r.fulfill({json:{user:{email:'gerant@example.com'},member:{email:'gerant@example.com',role:'gerant',name:'Gérant'},setup:{available:false,reason:''},members:[]}}));
const math=require('../finance-math.js');
test.setTimeout(45000);
async function mockAPI(page){
 const state={revision:0,weddings:[],expenses:[],movements:[],goals:{},history:[]};let programs=[];
 await page.route('**/.netlify/functions/**',async route=>{
  const req=route.request(),endpoint=new URL(req.url()).pathname.split('/').pop(),body=req.method()==='GET'?null:req.postDataJSON();
  let data={ok:true},status=200;
  if(endpoint==='wedding-programs'){if(req.method()==='GET')data=programs;else if(req.method()==='PUT'){programs=programs.filter(x=>x.weddingId!==body.weddingId).concat(body)}}
  if(endpoint==='company-expenses'){if(req.method()==='GET')data=state.expenses;else{const before=state.expenses.find(e=>e.id===body.id)||null;state.expenses=state.expenses.filter(e=>e.id!==body.id);if(req.method()==='PUT'){const {previous,...value}=body;state.expenses.push(value)}state.history.push({id:'h'+state.history.length,date:new Date().toISOString(),action:req.method()==='PUT'?'Dépense ajoutée':'Dépense supprimée',data:{before,after:req.method()==='PUT'?body:null}})}}
  if(endpoint==='finances'){
   if(req.method()==='PUT'){if(body.revision!==state.revision){status=409;data={error:'Conflit de version'}}else{state.weddings=body.weddings;state.revision++}}
   if(req.method()==='POST'&&body.action==='goal')state.goals[body.account]=body.amount;
   if(req.method()==='POST'&&body.action==='movement'){
    if(body.kind==='withdraw'&&math.balance(state.movements,body.account)<body.amount){status=400;data={error:'Solde insuffisant.'}}else{
     state.movements.push(body);if(body.account==='reserve'&&body.kind==='withdraw')state.expenses.push({id:'reserve_'+body.id,date:body.date,category:'Autres dépenses',detail:'Utilisation de la réserve',amount:body.amount,paymentMethod:'Fonds de réserve',description:body.description,receipt:''});
    }
   }
   if(status===200)data=state;
  }
  await route.fulfill({status,json:data});
 });return state;
}
for(const [name,width,height] of [['ordinateur',1440,1000],['tablette',820,1180],['téléphone',390,844]]){
 test('Parcours financier complet sur '+name,async({page})=>{
  await page.setViewportSize({width,height});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());const state=await mockAPI(page);
  await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
  await page.locator('#newBtn').click();await page.locator('#newClient').fill('Aïcha & Karim');await page.locator('#newDate').fill('2026-12-12');await page.locator('#newPrice').fill('500000');await page.locator('#createWedding').click();await expect(page.locator('#detailTitle')).toHaveText('Aïcha & Karim');
  await page.locator('#deposit').fill('300000');await page.locator('#client').click();await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
  await page.locator('[data-page="reserve"]').click();await expect(page.locator('#workspaceView')).toContainText('60 000 FCFA');
  if(!math.reserveUnlocked(new Date().toISOString().slice(0,10))){await expect(page.locator('#movementForm')).toHaveCount(0);await expect(page.locator('#workspaceView')).toContainText('Le fonds de réserve est bloqué')}
  await page.locator('[data-page="expenses"]').click();await page.locator('#companyDetail').fill('Objectif 85 mm');await page.locator('#companyAmount').fill('50000');await page.locator('#companyDescription').fill('Achat professionnel');await page.locator('#saveCompany').click();await expect(page.locator('#companyRows')).toContainText('Objectif 85 mm');
  await page.locator('[data-edit-company]').click();await page.locator('#companyAmount').fill('45000');await page.locator('#saveCompany').click();await expect(page.locator('#companyRows')).toContainText('45 000 FCFA');expect(state.expenses).toHaveLength(1);await expect(page.locator('#companyBalance')).toContainText('195 000 FCFA');
  await page.locator('#expenseSearch').fill('introuvable');await expect(page.locator('#companyRows')).toContainText('Aucune dépense');await page.locator('#clearExpenseFilters').click();await page.locator('[data-remove-company]').click();await expect(page.locator('#companyRows')).not.toContainText('Objectif 85 mm');
  await page.locator('[data-page="savings"]').click();await page.locator('[data-goal="security"] input').fill('200000');await page.locator('[data-goal="security"] button').click();await expect(page.locator('[data-goal="security"] input')).toHaveValue('200000');
  await page.locator('#movementAmount').fill('50000');await page.locator('#movementDescription').fill('Dépôt de sécurité');await page.locator('#movementSave').click();await expect(page.locator('.saving-card').first()).toContainText('25 %');
  await page.locator('#movementKind').selectOption('withdraw');await page.locator('#movementAmount').fill('10000');await page.locator('#movementDescription').fill('Retour trésorerie');await page.locator('#movementSave').click();await expect(page.locator('.saving-card').first()).toContainText('20 %');
  await page.locator('[data-page="balance"]').click();await expect(page.locator('svg.chart')).toHaveCount(2);await expect(page.locator('#workspaceView')).toContainText('Argent disponible à dépenser');await expect(page.locator('#workspaceView')).toContainText('200 000 FCFA');await page.locator('#financeQuarter').selectOption('4');await page.locator('#financeMonth').selectOption('11');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.screenshot({path:'/tmp/th-finance-'+name+'.png',fullPage:true});
  for(const target of ['overview','weddings','calendar','tasks','clients','team','settings']){await page.locator('[data-page="'+target+'"]').click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true)}
  await page.reload();await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');expect(state.weddings).toHaveLength(1);expect(errors).toEqual([]);
 });
}
test('Une erreur de chargement propose une reprise et ne présente pas de faux solde',async({page})=>{
 await page.route('**/.netlify/functions/**',r=>r.fulfill({status:503,json:{error:'Service temporairement indisponible'}}));await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Service temporairement indisponible');await expect(page.locator('#retryFinance')).toBeVisible();await expect(page.locator('#workspaceView')).not.toContainText('0 FCFA');
});
test('Les dossiers locaux existants sont repris une seule fois avec une réserve de 20 %',async({page})=>{
 const state=await mockAPI(page);
 await page.addInitScript(()=>{if(!localStorage.getItem('thWeddingDeskPro'))localStorage.setItem('thWeddingDeskPro',JSON.stringify({weddings:[{id:'legacy',client:'Nadège & Franck',date:'2026-12-10',price:500000,deposit:100000,reservePct:10,vendors:[],expenses:[],specificCosts:{},tasks:[],deliverables:[],reminders:[]}]}))});
 await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');expect(state.weddings).toHaveLength(1);expect(state.weddings[0].reservePct).toBe(20);expect(state.movements).toHaveLength(0);
 await page.reload();await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');expect(state.weddings).toHaveLength(1);expect(state.revision).toBe(1);
});
test('Une sauvegarde en échec conserve la saisie et propose une reprise',async({page})=>{
 const state=await mockAPI(page);let fail=true;
 await page.route('**/.netlify/functions/finances',r=>{if(r.request().method()==='PUT'&&fail){fail=false;return r.fulfill({status:503,json:{error:'Erreur réseau simulée'}})}return r.fallback()});
 await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');await page.locator('#newBtn').click();await page.locator('#newClient').fill('Estelle & Junior');await page.locator('#newPrice').fill('450000');await page.locator('#createWedding').click();await expect(page.locator('#syncBanner')).toContainText('Erreur réseau simulée');await expect(page.locator('#client')).toHaveValue('Estelle & Junior');await page.locator('#retryFinance').click();await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');expect(state.weddings).toHaveLength(1);
});
test('Les événements et les shootings photo se créent à côté des mariages',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const state=await mockAPI(page);
 await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
 await page.locator('#newBtn').click();await page.locator('#newType').selectOption('shooting');await expect(page.locator('#createWedding')).toHaveText('Créer le shooting');await page.locator('#newClient').fill('Laura K.');await page.locator('#newDate').fill('2026-12-20');await page.locator('#createWedding').click();
 await expect(page.locator('#detailTitle')).toHaveText('Laura K.');await expect(page.locator('#detailSubtitle')).toContainText('Shooting photo');await expect(page.locator('#wType')).toHaveValue('shooting');await expect(page.locator('#taskList')).toContainText('Réaliser la séance photo');
 await page.locator('#backBtn').click();await page.locator('#newBtn').click();await page.locator('#newType').selectOption('evenement');await page.locator('#newClient').fill('Gala ABC');await page.locator('#createWedding').click();await expect(page.locator('#taskList')).toContainText('Faire la couverture de l’événement');
 await page.locator('#backBtn').click();await expect(page.locator('#weddingGrid .wcard')).toHaveCount(2);
 await page.locator('#filterType').selectOption('shooting');await expect(page.locator('#weddingGrid .wcard')).toHaveCount(1);await expect(page.locator('#weddingGrid')).toContainText('Laura K.');await expect(page.locator('#statCountLabel')).toHaveText('Shootings photo enregistrés');
 await page.locator('#filterType').selectOption('');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
 expect(state.weddings.map(w=>w.type).sort()).toEqual(['evenement','shooting']);expect(errors).toEqual([]);
});

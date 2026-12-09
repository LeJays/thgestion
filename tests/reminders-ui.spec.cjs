const {test,expect}=require('@playwright/test');
const mockAccount=page=>page.route('**/.netlify/functions/account',r=>r.fulfill({json:{user:{email:'gerant@example.com'},member:{email:'gerant@example.com',role:'gerant',name:'Gérant'},setup:{available:false,reason:''},members:[]}}));
test.setTimeout(60000);
// Rappels WhatsApp / SMS : 5 décembre = paie de novembre, événement le 7 décembre = J-2.
async function mockAPI(page){
 const state={revision:1,weddings:[{id:'w1',type:'evenement',client:'Mariage Ruth & Eric',date:'2026-12-07',venue:'Hôtel Hilton, Yaoundé',phone:'',price:300000,deposit:300000,color:'#5b7fa6',cover:'',notes:'',status:'',deliveryDate:'',deliveryLink:'',deliveryStatus:'Non commencé',reservePct:20,specificCosts:{},vendors:[{id:'v1',role:'Vidéaste',name:'Alain Kamga',phone:'677 00 00 00',price:30000,paid:30000,status:'Confirmé'},{id:'v2',role:'Drone',name:'Sans numéro',phone:'',price:0,paid:0,status:'Confirmé'}],expenses:[],tasks:[],deliverables:[],reminders:[]}],
  expenses:[],movements:[],goals:{},history:[],employees:[{id:'e1',name:'Paul Mbarga',role:'Assistant',phone:'+237 690 11 22 33',salary:80000,startDate:'2026-01-01',active:true}],invoices:[],equipment:[],billing:null};
 await page.route('**/.netlify/functions/**',async route=>{
  const req=route.request(),endpoint=new URL(req.url()).pathname.split('/').pop();
  if(endpoint==='finances'){if(req.method()==='PUT'){state.weddings=req.postDataJSON().weddings;state.revision++}return route.fulfill({json:state})}
  return route.fulfill({json:[]});
 });
 return state;
}
for(const [name,width,height] of [['ordinateur',1440,1000],['téléphone',390,844]]){
 test('Rappels WhatsApp et SMS sur '+name,async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-05T09:00:00'));
  await page.setViewportSize({width,height});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await mockAPI(page);
  await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
  const card=page.locator('.reminders-card');
  await expect(card).toContainText('3 rappels à envoyer');
  await expect(card).toContainText('Votre salaire de novembre 2026 (80 000 FCFA) vous est versé aujourd’hui');
  await expect(card).toContainText('Plus que 2 jours avant le grand jour ! Nous avons hâte de vivre « Mariage Ruth & Eric » avec vous le lundi 7 décembre 2026');
  await expect(card).toContainText('Numéro manquant');
  const wa=card.locator('a.reminder-btn.wa').first();
  await expect(wa).toHaveAttribute('href',/^https:\/\/wa\.me\/237690112233\?text=Bonjour%20Paul%20%E2%9C%A8/);
  await expect(card.locator('a.reminder-btn.sms').nth(1)).toHaveAttribute('href',/^sms:\+237677000000\?body=Bonjour%20Alain%20%F0%9F%8C%9F/);
  await page.screenshot({path:`test-results/reminders-overview-${name}.png`,fullPage:true});
  await card.locator('a.reminder-btn.sms').first().evaluate(a=>a.addEventListener('click',e=>e.preventDefault()));
  await card.locator('a.reminder-btn.sms').first().click();
  // Une fois envoyé, le rappel quitte le tableau de bord.
  await expect(card.locator('[data-overview-reminder]')).toHaveCount(2);
  await expect(card).toContainText('2 rappels à envoyer');
  // Page Salaires
  await page.evaluate(()=>{const b=document.querySelector('#mainNav [data-page="payroll"]');if(b)b.click();else if(typeof activePage!=='undefined'){activePage='payroll';renderFinancePage()}});
  await expect(page.locator('#workspaceView')).toContainText('Rappel');
  await expect(page.locator('#workspaceView a.reminder-btn.wa')).toHaveCount(1);
  expect(errors).toEqual([]);
 });
}
test('Message de confirmation une fois le salaire payé',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-02T09:00:00'));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const state={revision:1,weddings:[],expenses:[],movements:[],goals:{},history:[],employees:[{id:'e1',name:'Paul Mbarga',role:'Assistant',phone:'690 11 22 33',salary:80000,startDate:'2026-01-01',active:true}],invoices:[],equipment:[],vendors:[],billing:null};
 await page.route('**/.netlify/functions/**',async route=>{
  const req=route.request(),endpoint=new URL(req.url()).pathname.split('/').pop();
  if(endpoint==='payroll'){const b=req.postDataJSON();if(b.action==='pay'){state.expenses.push({id:b.id,date:b.date,category:'Salaires',detail:'Salaire',amount:b.amount,paymentMethod:b.paymentMethod,description:'',receipt:'',employeeId:b.employeeId,payPeriod:b.period,payKind:b.kind});state.revision++}return route.fulfill({json:state})}
  if(endpoint==='finances')return route.fulfill({json:state});
  return route.fulfill({json:[]});
 });
 page.on('dialog',d=>d.accept());
 await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
 await page.locator('#mainNav [data-page="payroll"]').click();
 const view=page.locator('#workspaceView');
 await page.fill('#payrollMonth','2026-11');await page.locator('#payrollMonth').dispatchEvent('change');
 await view.locator('[data-pay-salary="e1"]').click();
 const card=view.locator('.paid-notices');
 await expect(card).toContainText('1 message de confirmation à envoyer');
 await expect(card).toContainText('Bonne nouvelle : votre salaire de novembre 2026 (80 000 FCFA) vous a été versé le 02/12/2026');
 await expect(card.locator('a.reminder-btn.wa')).toHaveAttribute('href',/^https:\/\/wa\.me\/237690112233\?text=Bonjour%20Paul/);
 await page.screenshot({path:'test-results/salary-paid.png',fullPage:true});
 await card.locator('a.reminder-btn.sms').evaluate(a=>a.addEventListener('click',e=>e.preventDefault()));
 await card.locator('a.reminder-btn.sms').click();
 await page.locator('#mainNav [data-page="overview"]').click();
 await expect(page.locator('#workspaceView h1, #workspaceView h2').first()).toBeVisible();
 await expect(page.locator('.reminders-card')).toHaveCount(0);
 expect(errors).toEqual([]);
});

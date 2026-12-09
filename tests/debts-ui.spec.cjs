const {test,expect}=require('@playwright/test');
const mockAccount=page=>page.route('**/.netlify/functions/account',r=>r.fulfill({json:{user:{email:'gerant@example.com'},member:{email:'gerant@example.com',role:'gerant',name:'Gérant'},setup:{available:false,reason:''},members:[]}}));
test.setTimeout(20000);
async function mock(page){
 const state={revision:1,weddings:[{id:'w1',type:'mariage',client:'Mireille & David',date:'2026-11-20',venue:'Yaoundé',phone:'656270894',price:300000,deposit:100000,color:'#c7a66c',cover:'',notes:'',status:'',deliveryDate:'',deliveryLink:'',deliveryStatus:'Non commencé',reservePct:20,specificCosts:{},vendors:[{id:'v1',role:'Vidéaste',name:'Alain',phone:'677000000',price:30000,paid:10000,status:'Confirmé'}],expenses:[],tasks:[],deliverables:[],reminders:[]}],expenses:[],movements:[],goals:{},history:[],employees:[],invoices:[],equipment:[],vendors:[],debts:[],billing:{companyName:'TH PHOTOGRAPHY',phone:'656 27 08 94'}};
 await page.route('**/.netlify/functions/**',async route=>{const req=route.request(),ep=new URL(req.url()).pathname.split('/').pop();
  if(ep==='finances'){if(req.method()==='PUT'){state.weddings=req.postDataJSON().weddings;state.revision++}return route.fulfill({json:state})}
  if(ep==='business'){const b=req.postDataJSON();
   if(b.action==='debt'){const {action,...d}=b;const old=state.debts.find(x=>x.id===d.id);state.debts=state.debts.filter(x=>x.id!==d.id).concat({...d,payments:old?.payments||[]})}
   if(b.action==='debt-payment'){const d=state.debts.find(x=>x.id===b.debtId);d.payments.push({id:b.id,date:b.date,amount:b.amount,note:b.note})}
   return route.fulfill({json:state})}
  return route.fulfill({json:[]})});
}
test('Dettes, argent dehors et remerciement client',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-11-24T09:00:00'));await mock(page);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées',{timeout:30000});
 await page.locator('#mainNav [data-page="debts"]').click();
 const v=page.locator('#workspaceView');await expect(v).toContainText('Dettes et argent dehors');
 await page.fill('#dbPerson','Paul Mbarga');await page.fill('#dbPhone','690000000');await page.fill('#dbReason','Avance sur salaire');await page.fill('#dbAmount','50000');await page.fill('#dbDue','2026-11-20');await page.fill('#dbDate','2026-11-01');
 await page.click('#dbSave');await expect(v).toContainText('Paul Mbarga');await expect(v).toContainText('En retard');
 await page.click('[data-debt-pay]');await page.fill('#dpAmount','20000');await page.click('#dpSave');
 await expect(v.locator('[data-debt-pay]')).toHaveCount(1);await expect(v).toContainText('1 versement');
 await page.click('[data-debt-new="owed"]');await page.fill('#dbPerson','Boutique Photo Pro');await page.fill('#dbAmount','120000');await page.click('#dbSave');
 await expect(v).toContainText('Boutique Photo Pro');

 await expect(v.locator('.finance-stats')).toContainText('140');
 await page.locator('#mainNav [data-page="overview"]').click();await expect(v).toContainText('Mireille & David');await expect(v.locator('.reminders-card')).toContainText('immortaliser votre union');
 await page.locator('#mainNav [data-page="weddings"]').click();await page.click('[data-open="w1"]');await page.click('#detailTabs [data-tab="delivery"]');await expect(page.locator('#clientThanks')).toContainText('immortaliser votre union');await page.locator('.thanks-card').isVisible();
 expect(errors).toEqual([]);
});

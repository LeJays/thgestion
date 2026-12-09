const {test,expect}=require('@playwright/test');
const mockAccount=page=>page.route('**/.netlify/functions/account',r=>r.fulfill({json:{user:{email:'gerant@example.com'},member:{email:'gerant@example.com',role:'gerant',name:'Gérant'},setup:{available:false,reason:''},members:[]}}));
test.setTimeout(60000);
// Tâches assignées aux employés : assignation, date à livrer et notification WhatsApp / SMS.
async function mockAPI(page){
 const state={revision:1,weddings:[{id:'w1',type:'shooting',client:'Awa Ngono',date:'2026-11-20',venue:'',phone:'',price:100000,deposit:0,color:'#6e3f5c',cover:'',notes:'',status:'',deliveryDate:'2026-12-20',deliveryLink:'',deliveryStatus:'Non commencé',reservePct:20,specificCosts:{},vendors:[],expenses:[],tasks:[{id:'t1',name:'Retouche des photos',group:'Postproduction',done:false},{id:'t2',name:'Sélection',group:'Postproduction',done:false,assignee:'e1',dueDate:'2026-11-27'}],deliverables:[],reminders:[]}],
  expenses:[],movements:[],goals:{},history:[],employees:[{id:'e1',name:'Paul Mbarga',role:'Assistant',phone:'+237 690 11 22 33',salary:80000,startDate:'2026-01-01',active:true}],invoices:[],equipment:[],billing:null};
 await page.route('**/.netlify/functions/**',async route=>{
  const req=route.request(),endpoint=new URL(req.url()).pathname.split('/').pop();
  if(endpoint==='finances'){if(req.method()==='PUT'){state.weddings=req.postDataJSON().weddings;state.revision++}return route.fulfill({json:state})}
  return route.fulfill({json:[]});
 });
 return state;
}
for(const [name,width,height] of [['ordinateur',1440,1000],['téléphone',390,844]]){
 test('Notifications des tâches employés sur '+name,async({page})=>{
  await page.clock.setFixedTime(new Date('2026-11-26T09:00:00'));
  await page.setViewportSize({width,height});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const state=await mockAPI(page);
  await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
  const card=page.locator('.reminders-card');
  await expect(card).toContainText('Paul Mbarga');
  await expect(card).toContainText('Sélection — Shooting Awa Ngono');
  await expect(card.locator('.reminder-item.task a.reminder-btn.wa')).toHaveAttribute('href',/^https:\/\/wa\.me\/237690112233\?text=Bonjour%20Paul/);
  await page.locator('#mainNav [data-page="weddings"]').click();await page.click('[data-open="w1"]');await page.click('#detailTabs [data-tab="tasks"]');
  await page.selectOption('[data-task-assign="t1"]','e1');
  await expect(page.locator('#taskNotices')).toContainText('Retouche des photos');
  await expect(page.locator('#taskNotices')).toContainText('Voici vos 2 tâches à livrer');
  await page.fill('[data-task-due="t1"]','2026-11-28');await page.locator('[data-task-due="t1"]').dispatchEvent('change');
  await expect(page.locator('#taskNotices')).toContainText('28/11/2026 (à livrer dans 2 jours)');
  await page.screenshot({path:`test-results/tasks-${name}.png`,fullPage:true});
  await page.click('#detailTabs [data-tab="delivery"]');await expect(page.locator('#clientThanks')).toContainText('réaliser votre séance photo');
  await expect.poll(()=>state.weddings[0].tasks[0]).toMatchObject({assignee:'e1',dueDate:'2026-11-28'});
  await expect(page.locator('#mainNav [data-page="tasks"]')).toHaveCount(0);
  expect(errors).toEqual([]);
 });
}

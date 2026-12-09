const {test,expect}=require('@playwright/test');
const mockAccount=page=>page.route('**/.netlify/functions/account',r=>r.fulfill({json:{user:{email:'gerant@example.com'},member:{email:'gerant@example.com',role:'gerant',name:'Gérant'},setup:{available:false,reason:''},members:[]}}));
test.setTimeout(60000);
// Répertoire des prestataires : enregistrement automatique, ajout manuel et saisie automatique dans une prestation.
async function mockAPI(page){
 const state={revision:1,weddings:[{id:'w1',type:'evenement',client:'Mariage Ruth & Eric',date:'2026-12-07',venue:'Yaoundé',phone:'',price:300000,deposit:100000,color:'#5b7fa6',cover:'',notes:'',status:'',deliveryDate:'',deliveryLink:'',deliveryStatus:'Non commencé',reservePct:20,specificCosts:{},vendors:[{id:'v1',role:'Vidéaste',name:'Alain Kamga',phone:'677 00 00 00',price:30000,paid:10000,status:'Confirmé'}],expenses:[],tasks:[],deliverables:[],reminders:[]}],
  expenses:[],movements:[],goals:{},history:[],employees:[],invoices:[],equipment:[],vendors:[],billing:null};
 let n=0;
 await page.route('**/.netlify/functions/**',async route=>{
  const req=route.request(),endpoint=new URL(req.url()).pathname.split('/').pop();
  if(endpoint==='finances'){if(req.method()==='PUT'){state.weddings=req.postDataJSON().weddings;state.revision++}return route.fulfill({json:state})}
  if(endpoint==='business'){const b=req.postDataJSON();
   if(b.action==='vendor-contacts-merge')for(const it of b.items){const old=state.vendors.find(v=>v.name.toLowerCase()===it.name.toLowerCase());if(!old)state.vendors.push({id:'vc_'+(++n),name:it.name,phone:it.phone,role:it.role,notes:''});else if(!old.phone)old.phone=it.phone}
   if(b.action==='vendor-contact'){const {action,...v}=b;state.vendors=state.vendors.filter(x=>x.id!==v.id).concat(v)}
   return route.fulfill({json:state})}
  return route.fulfill({json:[]});
 });
 return state;
}
test('Répertoire des prestataires',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-01T09:00:00'));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const state=await mockAPI(page);
 await mockAccount(page);await page.goto('http://localhost:8889');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
 // Le prestataire déjà saisi dans la prestation est enregistré automatiquement.
 await expect.poll(()=>state.vendors.map(v=>v.name+'|'+v.phone)).toEqual(['Alain Kamga|677 00 00 00']);
 await page.locator('#mainNav [data-page="team"]').click();
 const view=page.locator('#workspaceView');
 await expect(view).toContainText('Répertoire des prestataires');
 await expect(view).toContainText('Alain Kamga');
 // Ajout manuel
 await page.fill('#vcName','Brice Nana');await page.fill('#vcPhone','699 11 22 33');await page.selectOption('#vcRole','Drone');
 await page.click('#vcSave');
 await expect(view.locator('table').first()).toContainText('Brice Nana');
 await expect(view.locator('a[href^="https://wa.me/237699112233"]')).toHaveCount(1);
 // Saisie automatique dans la prestation
 await view.locator('[data-open-record="w1"]').first().click();
 await page.click('#detailTabs [data-tab="team"]');
 await page.click('#addVendor');
 const name=page.locator('#vendorRows input[data-key="name"]').nth(1);
 await name.fill('Brice Nana');await name.press('Tab');
 await expect(page.locator('#vendorRows input[data-key="phone"]').nth(1)).toHaveValue('699 11 22 33');
 await expect(page.locator('#vendorRows select[data-key="role"]').nth(1)).toHaveValue('Drone');
 // Choix direct dans le répertoire : nom, numéro et rôle remplis en un geste.
 await page.selectOption('#pickVendor',{label:'Brice Nana — Drone · 699 11 22 33'});
 await expect(page.locator('#vendorRows input[data-key="name"]').nth(2)).toHaveValue('Brice Nana');
 await expect(page.locator('#vendorRows input[data-key="phone"]').nth(2)).toHaveValue('699 11 22 33');
 await expect(page.locator('#vendorRows select[data-key="role"]').nth(2)).toHaveValue('Drone');
 await expect(page.locator('#pickVendor')).toHaveValue('');
 await page.screenshot({path:'test-results/vendors.png',fullPage:true});
 expect(errors).toEqual([]);
});

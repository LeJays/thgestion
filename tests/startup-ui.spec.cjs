const {test,expect}=require('@playwright/test');
const path=require('node:path');
const origin='http://localhost:8889';
async function serve(page,brokenScript=false){
 await page.route(origin+'/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname.startsWith('/api/'))return route.fulfill({json:url.pathname.endsWith('/account')?{user:{email:'g@example.com'},member:{email:'g@example.com',role:'gerant',name:'G'},setup:{available:false,reason:''},members:[]}:url.pathname.endsWith('/finances')?{revision:0,weddings:[],expenses:[],movements:[],goals:{},history:[]}:[]});
  if(brokenScript&&url.pathname==='/finance.js')return route.abort();
  const file=url.pathname==='/'||url.pathname==='/legacy.html'?'legacy.html':url.pathname.slice(1);
  if(!['legacy.html','finance.js','finance-math.js','finance.css','business.js','business-math.js','business.css','reminders.js','reminders-math.js','vendors.js','send.js','payslip.js','receipt.js','debts.js','debts-math.js','logo-th-photography.jpeg','auth.js','auth.css','assets/local-identity.js'].includes(file))return route.abort();
  await route.fulfill({path:path.resolve(__dirname,'..',file)});
 });
}
test('L’ancienne interface démarre depuis le serveur local',async({page})=>{
 await page.setViewportSize({width:390,height:844});await serve(page);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/legacy.html');await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
 await expect(page.locator('#startupError')).toBeHidden();expect(errors).toEqual([]);
});
test('Le stockage bloqué affiche une aide sans remplacer l’espace de travail',async({page})=>{
 await serve(page);await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}}));
 await page.goto(origin+'/legacy.html');await expect(page.locator('#startupError')).toBeVisible();
 await expect(page.locator('#startupMessage')).toContainText('Votre navigateur bloque le stockage');
});
test('Un fichier indisponible affiche le panneau de reprise',async({page})=>{
 await serve(page,true);await page.goto(origin+'/legacy.html');
 await expect(page.locator('#startupError')).toBeVisible();await expect(page.locator('#startupError button')).toHaveText('Réessayer');
});

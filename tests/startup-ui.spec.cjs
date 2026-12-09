const {test,expect}=require('@playwright/test');
const path=require('node:path');
const origin='https://gestioncompletedelentreprise.netlify.app';
async function serve(page,brokenScript=false){
 await page.route(origin+'/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname.startsWith('/.netlify/functions/'))return route.fulfill({json:url.pathname.endsWith('/account')?{user:{email:'g@example.com'},member:{email:'g@example.com',role:'gerant',name:'G'},setup:{available:false,reason:''},members:[]}:url.pathname.endsWith('/finances')?{revision:0,weddings:[],expenses:[],movements:[],goals:{},history:[]}:[]});
  if(brokenScript&&url.pathname==='/finance.js')return route.abort();
  const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(!['index.html','finance.js','finance-math.js','finance.css','business.js','business-math.js','business.css','reminders.js','reminders-math.js','vendors.js','send.js','payslip.js','receipt.js','debts.js','debts-math.js','logo-th-photography.jpeg','auth.js','auth.css','assets/identity.js'].includes(file))return route.abort();
  await route.fulfill({path:path.resolve(__dirname,'..',file)});
 });
}
test('Le site démarre sur téléphone',async({page})=>{
 await page.setViewportSize({width:390,height:844});await serve(page);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin);await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
 await expect(page.locator('#startupError')).toBeHidden();expect(errors).toEqual([]);
});
test('Le stockage bloqué affiche une aide sans remplacer l’espace de travail',async({page})=>{
 await serve(page);await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}}));
 await page.goto(origin);await expect(page.locator('#startupError')).toBeVisible();
 await expect(page.locator('#startupMessage')).toContainText('Votre navigateur bloque le stockage');
});
test('Un fichier indisponible propose une reprise',async({page})=>{
 await serve(page,true);await page.goto(origin);
 await expect(page.locator('#startupError')).toBeVisible();await expect(page.locator('#startupError button')).toHaveText('Réessayer');
 await expect(page.locator('#startupError a')).toHaveAttribute('href',origin+'/');
});
test('Une prévisualisation récupère automatiquement l’espace du site principal',async({page})=>{
 const preview='https://deploy-preview-7--gestioncompletedelentreprise.netlify.app';
 const keys=new Set();
 for(const o of [origin,preview])await page.route(o+'/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname.startsWith('/.netlify/functions/')){keys.add(o+' '+route.request().headers()['x-workspace-key']);return route.fulfill({json:url.pathname.endsWith('/finances')?{revision:0,weddings:[],expenses:[],movements:[],goals:{},history:[]}:[]})}
  const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(!['index.html','finance.js','finance-math.js','finance.css','business.js','business-math.js','business.css','reminders.js','reminders-math.js','vendors.js','send.js','payslip.js','receipt.js','debts.js','debts-math.js','logo-th-photography.jpeg'].includes(file))return route.abort();
  await route.fulfill({path:path.resolve(__dirname,'..',file)});
 });
 const mainKey='11111111-2222-4333-8444-555555555555';
 await page.goto(origin);await page.evaluate(k=>localStorage.setItem('thWeddingProgramKey',k),mainKey);
 await page.goto(preview);await page.waitForURL(preview+'/');
 await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
 expect(await page.evaluate(()=>localStorage.getItem('thWeddingProgramKey'))).toBe(mainKey);
 expect(page.url()).toBe(preview+'/');
 await page.reload();await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
 expect(page.url()).toBe(preview+'/');
});
test('Le site principal ne transmet le code qu’aux adresses de ce site',async({page})=>{
 await serve(page);
 await page.goto(origin);await page.evaluate(()=>localStorage.setItem('thWeddingProgramKey','11111111-2222-4333-8444-555555555555'));
 await page.goto(origin+'/?th-workspace-for='+encodeURIComponent('https://evil--example.netlify.app/'));
 await expect(page.locator('#syncBanner')).toContainText('Données synchronisées');
 expect(new URL(page.url()).host).toBe('gestioncompletedelentreprise.netlify.app');
});

const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const script=Array.from(fs.readFileSync('index.html','utf8').matchAll(/<script>([\s\S]*?)<\/script>/g),match=>match[1]).join('\n');
function context(overrides={}){
 const elements={};const el=id=>elements[id]||=( {value:'',innerHTML:'',textContent:'',style:{setProperty(){}},dataset:{},addEventListener(){},reset(){},remove(){},focus(){},classList:{toggle(){}}} );
 const context=vm.createContext({console,Intl,Date,Math,Number,JSON,String,Array,Object,Set,Promise,crypto:require('node:crypto').webcrypto,localStorage:{getItem(){return null},setItem(){}},document:{getElementById:el,querySelectorAll(){return []},addEventListener(){},activeElement:null,createElement(){return {remove(){}}},body:{append(){}}},window:{scrollTo(){},addEventListener(){}},setTimeout(){},setInterval(){},fetch:async()=>({ok:true,json:async()=>[]}),...overrides});
 vm.runInContext(script,context);return context;
}
test('Les journées restent triées même avec plusieurs cérémonies le même jour',()=>{
 const c=context();const result=vm.runInContext(`(()=>{const w=blankWedding('Couple','2027-06-12',350000);programs[w.id]=[{id:'a',title:'Coutume',date:'2027-06-10',venue:'Douala'},{id:'b',title:'Mairie',date:'2027-06-12',venue:'Centre'}];return {dates:daysFor(w).map(d=>d.date),count:daysFor(w).length,price:w.price,remaining:remainingClient({...w,deposit:100000})}})()`,c);
 assert.deepEqual(Array.from(result.dates),['2027-06-10','2027-06-12','2027-06-12']);assert.equal(result.count,3);assert.equal(result.price,350000);assert.equal(result.remaining,250000);
});
test('Les dossiers existants gardent leur date et leur lieu',()=>{
 const c=context();assert.equal(vm.runInContext(`daysFor({id:'old',date:'2027-01-05',venue:'Mairie'})[0].venue`,c),'Mairie');assert.equal(vm.runInContext(`dateSummary({id:'old',date:'2027-01-05'})`,c),'05/01/2027');
});
test('Le tableau de bord retrouve les lieux des journées supplémentaires',()=>{
 const c=context();vm.runInContext(`const w=blankWedding('Couple','2027-06-12',350000);db.weddings=[w];programs[w.id]=[{id:'a',title:'Coutume',date:'2027-06-10',venue:'Bonapriso'}];$('search').value='bonapriso';renderDashboard()`,c);
 assert.match(vm.runInContext(`$('weddingGrid').innerHTML`,c),/Coutume/);assert.equal(vm.runInContext(`$('statRevenue').textContent`,c),'350 000 FCFA');
});
test('Les mariages sont affichés par première date avec les dossiers sans date en dernier',()=>{
 const c=context();
 vm.runInContext(`
 const late=blankWedding('Tardif','2027-09-10');
 const undated=blankWedding('Sans date','');
 const multiple=blankWedding('Plusieurs jours','2027-12-10');
 const early=blankWedding('Proche','2027-02-10');
 const same=blankWedding('Même date','2027-02-10');
 db.weddings=[late,undated,multiple,early,same];
 programs[multiple.id]=[{id:'ceremony',title:'Coutume',date:'2027-01-10',venue:''}];
 renderDashboard();
 `,c);
 const names=Array.from(vm.runInContext(`$('weddingGrid').innerHTML`,c).matchAll(/<h3>(.*?)<\/h3>/g),m=>m[1]);
 assert.deepEqual(names,['Plusieurs jours','Proche','Même date','Tardif','Sans date']);
 assert.deepEqual(Array.from(vm.runInContext('db.weddings.map(w=>w.client)',c)),['Tardif','Sans date','Plusieurs jours','Proche','Même date']);
 vm.runInContext(`$('search').value='tardif';renderDashboard()`,c);
 assert.equal(Array.from(vm.runInContext(`$('weddingGrid').innerHTML`,c).matchAll(/<h3>(.*?)<\/h3>/g),m=>m[1]).join(), 'Tardif');
});

test('Les affectations internes ne réduisent pas le résultat et ne changent pas le solde client',()=>{
 const c=context();
 const result=vm.runInContext(`(()=>{const w=blankWedding('Couple','2027-06-12',350000);w.deposit=100000;w.vendors=[{price:50000}];w.expenses=[{actual:12000}];return [companyShare(w),profit(w),remainingClient(w),totalExpenses(w)]})()`,c);
 assert.deepEqual(Array.from(result),[35000,288000,250000,62000]);
 vm.runInContext(`db.weddings=[blankWedding('A','',350000),blankWedding('B','',125000)];companyReady=true;companyExpenses=[{id:'x',date:'2026-11-03',category:'Loyer',detail:'Bureau',amount:20000}];renderCompany()`,c);
 assert.equal(vm.runInContext(`$('companyAllocation').textContent`,c),'47 500 FCFA');
 assert.equal(vm.runInContext(`$('companyBalance').textContent`,c),'27 500 FCFA');
});
test('Les étapes des tâches font avancer et reculer le statut',()=>{
 const c=context();
 const statuses=vm.runInContext(`(()=>{const w=blankWedding();const states=[effectiveStatus(w)];w.tasks[0].done=true;states.push(effectiveStatus(w));w.tasks.filter(t=>['Préparation','Équipe','Matériel'].includes(t.group)).forEach(t=>t.done=true);states.push(effectiveStatus(w));w.tasks.find(t=>t.group==='Jour J').done=true;states.push(effectiveStatus(w));w.tasks.filter(t=>t.group==='Postproduction').forEach(t=>t.done=true);states.push(effectiveStatus(w));w.tasks.forEach(t=>t.done=true);states.push(effectiveStatus(w));w.tasks.forEach(t=>t.done=false);states.push(effectiveStatus(w));w.deliveryStatus='Livré au client';states.push(effectiveStatus(w));return states})()`,c);
 assert.deepEqual(Array.from(statuses),['À préparer','En préparation','Jour J','En postproduction','Prêt à livrer','Livré','À préparer','Livré']);
});
test('Le programme fonctionne sans crypto.randomUUID',async()=>{
 const webcrypto=require('node:crypto').webcrypto;
 const c=context({crypto:{getRandomValues:array=>webcrypto.getRandomValues(array)},Uint8Array});
 assert.match(vm.runInContext('uuid()',c),/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
 await vm.runInContext('loadPrograms()',c);
});
test('Une journée enregistrée peut être rechargée depuis le serveur',async()=>{
 let stored=[];
 const c=context({fetch:async(url,options)=>({ok:true,json:async()=>{if(url.endsWith('company-expenses'))return [];if(options.method==='PUT'){const body=JSON.parse(options.body);stored=[{weddingId:body.weddingId,days:body.days}];return {ok:true}}return stored}})});
 await vm.runInContext('loadPrograms()',c);
 vm.runInContext(`db.weddings=[blankWedding('Couple')];currentId=db.weddings[0].id`,c);
 await vm.runInContext(`saveProgram(current(),[{id:'civil',title:'Mairie',date:'2027-06-10',venue:'Douala'}])`,c);
 vm.runInContext('programs={}',c);
 await vm.runInContext('loadPrograms()',c);
 assert.equal(vm.runInContext(`programs[currentId][0].title`,c),'Mairie');
 assert.equal(vm.runInContext(`$('saveDay').disabled`,c),false);
});
test('Un échec de sauvegarde conserve le programme et la saisie',async()=>{
 let fail=false;
 const c=context({fetch:async()=>({ok:!fail,json:async()=>[]})});
 await vm.runInContext('loadPrograms()',c);
 vm.runInContext(`db.weddings=[blankWedding('Couple')];currentId=db.weddings[0].id;$('dayTitle').value='Coutume'`,c);fail=true;
 await vm.runInContext(`saveProgram(current(),[{id:'c',title:'Coutume',date:'2027-06-10',venue:''}])`,c);
 assert.equal(vm.runInContext(`$('dayTitle').value`,c),'Coutume');
 assert.equal(vm.runInContext(`(programs[currentId]||[]).length`,c),0);
 assert.match(vm.runInContext(`$('programStatus').textContent`,c),/Enregistrement impossible/);
 assert.equal(vm.runInContext(`$('saveDay').disabled`,c),false);
});
test('Les dépenses générales se modifient et se suppriment sans doublon',async()=>{
 const c=context();await vm.runInContext('loadCompany()',c);
 await vm.runInContext(`mutateCompany('PUT',{id:'expense',date:'2026-11-03',category:'Loyer',detail:'Bureau',amount:15000})`,c);
 await vm.runInContext(`mutateCompany('PUT',{id:'expense',date:'2026-11-03',category:'Loyer',detail:'Bureau',amount:20000})`,c);
 assert.equal(vm.runInContext('companyExpenses.length',c),1);
 assert.equal(vm.runInContext('companyExpenses[0].amount',c),20000);
 await vm.runInContext(`mutateCompany('DELETE',{id:'expense'})`,c);
 assert.equal(vm.runInContext('companyExpenses.length',c),0);
});
test('Les mariages livrés quittent la liste principale et apparaissent dans Événements livrés',()=>{
 const c=context();const names=()=>Array.from(vm.runInContext(`$('weddingGrid').innerHTML`,c).matchAll(/<h3>(.*?)<\/h3>/g),m=>m[1]).join();
 vm.runInContext(`(()=>{const a=blankWedding('EnCours','2027-06-12',100000);const b=blankWedding('Termine','2026-01-10',200000);b.deliveryStatus='Livré au client';db.weddings=[a,b];renderDashboard()})()`,c);
 assert.equal(names(),'EnCours');
 vm.runInContext(`weddingListMode='delivered';renderDashboard()`,c);
 assert.equal(names(),'Termine');
 assert.equal(vm.runInContext(`$('statCount').textContent`,c),2);
});

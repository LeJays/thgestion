const {test}=require('node:test');
const assert=require('node:assert/strict');
const D=require('../debts-math.js');
const R=require('../reminders-math.js');

test('Le reste dû et le statut suivent les remboursements',()=>{
 const d={direction:'lent',person:'Paul',amount:50000,date:'2026-11-01',dueDate:'2026-11-20',payments:[{id:'p1',date:'2026-11-10',amount:20000}]};
 assert.equal(D.paid(d),20000);assert.equal(D.remaining(d),30000);
 assert.equal(D.status(d,'2026-11-15'),'Partiellement récupéré');
 assert.equal(D.status(d,'2026-11-24'),'En retard');
 assert.equal(D.status({...d,payments:[{amount:50000}]},'2026-11-24'),'Récupéré');
 assert.equal(D.status({direction:'owed',amount:1000,payments:[{amount:1000}]},'2026-11-24'),'Remboursée');
});

test('Les totaux incluent les soldes clients et prestataires des prestations',()=>{
 const weddings=[{price:300000,deposit:100000,vendors:[{price:50000,paid:20000,status:'Confirmé'},{price:40000,paid:0,status:'Annulé'}]},{price:100000,deposit:100000,vendors:[]}];
 const debts=[{direction:'owed',amount:80000,dueDate:'2026-11-01',payments:[]},{direction:'lent',amount:25000,payments:[{amount:5000}]}];
 const t=D.totals({debts,weddings,today:'2026-11-24'});
 assert.equal(t.clients,200000);assert.equal(t.vendors,30000);
 assert.equal(t.owed,80000);assert.equal(t.lent,20000);
 assert.equal(t.totalOwed,110000);assert.equal(t.totalOut,220000);assert.equal(t.net,110000);
 assert.equal(t.owedLate,80000);assert.equal(t.lentLate,0);
});

test('La relance indique le reste à rembourser',()=>{
 const m=D.reminderMessage({debt:{person:'Paul Mbarga',reason:'Avance sur salaire',amount:50000,dueDate:'2026-11-20',payments:[{amount:20000}]},today:'2026-11-24'});
 assert.match(m,/^Bonjour Paul 🙂/);assert.match(m,/il reste 30.000 FCFA à rembourser sur 50.000 FCFA/);assert.match(m,/L’échéance était prévue le 20\/11\/2026/);
});

test('Le remerciement client est proposé après la dernière journée de la prestation',()=>{
 const w={id:'w1',type:'mariage',client:'Mireille & David',phone:'656270894',date:'2026-11-20',vendors:[]};
 const thanks=day=>R.due({weddings:[w],today:day}).filter(r=>r.type==='client');
 assert.equal(thanks('2026-11-20').length,0);
 const list=thanks('2026-11-21');
 assert.equal(list.length,1);assert.equal(list[0].id,'merci:w1');
 assert.match(list[0].message,/^Bonjour Mireille & David 💍💐\n\nJe tenais à vous remercier sincèrement de m’avoir choisi pour immortaliser votre union\./);
 assert.match(list[0].message,/vos recommandations sont le moteur de mon activité/);
 assert.ok(list[0].links.whatsapp.startsWith('https://wa.me/237656270894?text='));
 assert.equal(thanks('2026-12-20').length,1);assert.equal(thanks('2026-12-21').length,0);
 assert.match(R.clientThanksMessage({wedding:{type:'shooting',client:'Laura'}}),/réaliser votre séance photo/);
 assert.match(R.clientThanksMessage({wedding:{client:'X'},contact:'Tél. : 656'}),/TH PHOTOGRAPHY\nTél\. : 656$/);
});

const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../reminders-math.js');

test('Les numéros sont convertis au format international (Cameroun par défaut)',()=>{
 assert.equal(R.normalizePhone('656 27 08 94'),'237656270894');
 assert.equal(R.normalizePhone('+237 656-270-894'),'237656270894');
 assert.equal(R.normalizePhone('00237656270894'),'237656270894');
 assert.equal(R.normalizePhone('12'),'');
 assert.equal(R.links('',"x"),null);
 const l=R.links('656270894','Bonjour à tous');
 assert.equal(l.whatsapp,'https://wa.me/237656270894?text=Bonjour%20%C3%A0%20tous');
 assert.equal(l.sms,'sms:+237656270894?body=Bonjour%20%C3%A0%20tous');
});

test('Le rappel de salaire du mois écoulé apparaît le 5 de chaque mois',()=>{
 const employees=[{id:'e1',name:'Paul Mbarga',salary:80000,phone:'690000000',active:true,startDate:'2026-01-01'},{id:'e2',name:'Ancien',salary:1,active:false,startDate:'2026-01-01'},{id:'e3',name:'Futur',salary:1,active:true,startDate:'2026-12-01'}];
 assert.equal(R.due({employees,today:'2026-11-30'}).length,0);
 assert.equal(R.due({employees,today:'2026-12-04'}).length,0);
 const list=R.due({employees,today:'2026-12-05'});
 assert.equal(list.length,1);assert.equal(list[0].id,'sal:e1:2026-11');
 assert.match(list[0].message,/^Bonjour Paul ✨\n\nC’est le jour de paie ! Votre salaire de novembre 2026 \(80 000 FCFA\) vous est versé aujourd’hui, le 05\/12\/2026\./);
 assert.match(list[0].message,/Merci du fond du cœur/);assert.match(list[0].message,/TH PHOTOGRAPHY$/);
 assert.equal(R.payDayFor('2026-12'),'2027-01-05');
 assert.match(R.salaryMessage({employee:employees[0],period:'2026-12',today:'2026-12-20'}),/vous sera versé le 05\/01\/2027/);
 const paid=R.due({employees,expenses:[{payKind:'salary',employeeId:'e1',payPeriod:'2026-11',date:'2026-12-03'}],today:'2026-12-05'});
 assert.match(paid[0].message,/a été versé le 03\/12\/2026/);
});

test('Un message de confirmation est proposé une fois le salaire payé',()=>{
 const employees=[{id:'e1',name:'Paul Mbarga',salary:80000,phone:'690000000',active:true,startDate:'2026-01-01'}];
 const expenses=[{id:'pay_1',payKind:'salary',employeeId:'e1',payPeriod:'2026-11',date:'2026-12-02',amount:80000,paymentMethod:'Mobile Money'},{id:'pay_2',payKind:'bonus',employeeId:'e1',payPeriod:'2026-11',date:'2026-12-02',amount:15000}];
 const list=R.due({employees,expenses,today:'2026-12-02'});
 assert.equal(list.length,1);assert.equal(list[0].id,'salpaid:pay_1');
 assert.match(list[0].message,/^Bonjour Paul ✨\n\nBonne nouvelle : votre salaire de novembre 2026 \(80 000 FCFA\) vous a été versé le 02\/12\/2026 par Mobile Money\./);
 assert.match(list[0].message,/une prime de 15 000 FCFA/);assert.match(list[0].message,/confirmer la bonne réception/);
 assert.equal(R.due({employees,expenses,today:'2026-12-04'}).length,1);
 assert.equal(R.due({employees,expenses,today:'2026-12-05'})[0].id,'salpaid:pay_1');
 assert.equal(R.due({employees,expenses,today:'2026-12-06'}).length,0);
 assert.doesNotMatch(R.salaryPaidMessage({employee:employees[0],period:'2026-11',payment:{date:'2026-12-02',amount:80000,paymentMethod:'Non précisé'}}),/prime| par /);

});

test('Les prestataires sont rappelés jusqu’à 2 jours avant chaque journée de l’événement',()=>{
 const w={id:'w1',client:'Mariage Ruth & Eric',date:'2026-11-28',venue:'Yaoundé',vendors:[{id:'v1',role:'Vidéaste',name:'Alain K',phone:'677000000',status:'Confirmé'},{id:'v2',role:'Drone',name:'Annulé',phone:'677000001',status:'Annulé'}]};
 const daysOf=x=>[{id:'primary',date:x.date,venue:x.venue},{id:'d2',title:'Dot',date:'2026-12-05',venue:'Douala'}];
 assert.equal(R.due({weddings:[w],daysOf,today:'2026-11-25'}).length,0);
 const list=R.due({weddings:[w],daysOf,today:'2026-11-26'});
 assert.equal(list.length,1);
 assert.match(list[0].message,/^Bonjour Alain 🌟\n\nPlus que 2 jours avant le grand jour ! Nous avons hâte de vivre « Mariage Ruth & Eric » avec vous le samedi 28 novembre 2026, à Yaoundé\./);assert.match(list[0].message,/Votre rôle : vidéaste 🎥/);
 const dot=R.due({weddings:[w],daysOf,today:'2026-12-03'});
 assert.match(dot[0].message,/« Dot · Mariage Ruth & Eric » .*à Douala/);
 assert.equal(R.due({weddings:[w],daysOf,today:'2026-11-29'}).length,0);
});

test('Le remerciement client est différent pour un mariage, un événement et un shooting',()=>{
 const m=R.clientThanksMessage({wedding:{type:'mariage',client:'A'}}),e=R.clientThanksMessage({wedding:{type:'evenement',client:'A'}}),s=R.clientThanksMessage({wedding:{type:'shooting',client:'A'}});
 assert.notEqual(m,e);assert.notEqual(e,s);assert.notEqual(m,s);
 assert.match(m,/votre union/);assert.match(e,/votre événement/);assert.match(s,/séance photo/);
 assert.doesNotMatch(e,/mariage|couple/i);assert.doesNotMatch(s,/mariage|événement/i);
});

test('Chaque employé reçoit un rappel de ses tâches à livrer',()=>{
 const employees=[{id:'e1',name:'Paul Mbarga',phone:'690000000',active:true},{id:'e2',name:'Lise',phone:'',active:true}];
 const weddings=[
  {id:'w1',client:'Awa',type:'shooting',deliveryDate:'2026-12-10',tasks:[{id:'t1',name:'Retouche',assignee:'e1',dueDate:'2026-11-27'},{id:'t2',name:'Tri',assignee:'e1',dueDate:'2026-11-20'},{id:'t3',name:'Fait',assignee:'e1',done:true,dueDate:'2026-11-26'},{id:'t4',name:'Montage',assignee:'e2'}]},
  {id:'w2',client:'Livré',deliveryStatus:'Livré',tasks:[{id:'t5',name:'X',assignee:'e1',dueDate:'2026-11-26'}]}];
 const list=R.due({employees,weddings,today:'2026-11-26'}).filter(r=>r.type==='task');
 assert.equal(list.length,1);
 assert.equal(list[0].name,'Paul Mbarga');
 assert.match(list[0].message,/Tri[\s\S]*en retard de 6 jours[\s\S]*Retouche[\s\S]*à livrer demain/);
 assert.doesNotMatch(list[0].message,/Fait|Montage/);
 assert.ok(list[0].links.whatsapp.startsWith('https://wa.me/237690000000'));
 // Sans date propre, la tâche prend la date de livraison de la prestation.
 assert.equal(R.employeeTasks({employee:employees[1],weddings,today:'2026-11-26'})[0].dueDate,'2026-12-10');
 assert.equal(R.due({employees,weddings,today:'2026-12-08'}).filter(r=>r.type==='task').length,2);
});

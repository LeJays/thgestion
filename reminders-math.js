// Rappels WhatsApp / SMS : salaire du mois écoulé (versé le 5 du mois suivant) et prestataires (2 jours avant l'événement).
// Aucun envoi automatique : l'application prépare le message, l'utilisateur l'envoie depuis son téléphone.
(function(root){
  const DEFAULT_COUNTRY='237'; // Cameroun
  const VENDOR_DAYS_BEFORE=2;
  const PAY_DAY=5; // le salaire du mois écoulé est versé le 5
  const daysBetween=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/864e5);
  const lastDayOfMonth=period=>{const [y,m]=period.split('-').map(Number);return period+'-'+String(new Date(Date.UTC(y,m,0)).getUTCDate()).padStart(2,'0')};
  const isLastDayOfMonth=date=>lastDayOfMonth(String(date).slice(0,7))===date;
  const nextMonth=period=>{const [y,m]=period.split('-').map(Number);return m===12?(y+1)+'-01':y+'-'+String(m+1).padStart(2,'0')};
  const prevMonth=period=>{const [y,m]=period.split('-').map(Number);return m===1?(y-1)+'-12':y+'-'+String(m-1).padStart(2,'0')};
  // Jour de paie du salaire d'un mois travaillé : le 5 du mois suivant.
  const payDayFor=period=>nextMonth(period)+'-'+String(PAY_DAY).padStart(2,'0');
  const roleEmoji=role=>({photographe:'📸',vidéaste:'🎥','créateur de contenu':'📱',assistant:'🤝',retoucheur:'🎨',drone:'🚁'})[String(role||'').toLowerCase()]||'✨';
  const money=n=>new Intl.NumberFormat('fr-FR').format(Math.round(Number(n)||0)).replace(/ | /g,' ')+' FCFA';
  const longDate=d=>new Date(d+'T00:00:00Z').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
  const shortDate=d=>d.split('-').reverse().join('/');
  const monthLabel=period=>new Date(period+'-01T00:00:00Z').toLocaleDateString('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'});
  const firstName=name=>String(name||'').trim().split(/\s+/)[0]||'';

  // Numéro au format international sans « + » (ex. 237656270894). Les numéros à 9 chiffres sont camerounais.
  function normalizePhone(phone,country=DEFAULT_COUNTRY){
    let s=String(phone||'').trim().replace(/[^\d+]/g,'');
    if(s.startsWith('+'))s=s.slice(1);else if(s.startsWith('00'))s=s.slice(2);else if(s.length===9)s=country+s;else if(s.length===10&&s.startsWith('0'))s=country+s.slice(1);
    s=s.replace(/\D/g,'');
    return s.length>=8&&s.length<=15?s:'';
  }
  function links(phone,message){
    const n=normalizePhone(phone),text=encodeURIComponent(message);
    return n?{whatsapp:'https://wa.me/'+n+'?text='+text,sms:'sms:+'+n+'?body='+text}:null;
  }

  function salaryMessage({employee,period,paidOn,today,company='TH PHOTOGRAPHY'}){
    const name=firstName(employee.name);
    const payDay=payDayFor(period),what='votre salaire de '+monthLabel(period)+' ('+money(employee.salary)+')';
    const when=paidOn?'Bonne nouvelle : '+what+' a été versé le '+shortDate(paidOn)+'.'
      :payDay===today?'C’est le jour de paie ! '+what.charAt(0).toUpperCase()+what.slice(1)+' vous est versé aujourd’hui, le '+shortDate(payDay)+'.'
      :payDay<today?what.charAt(0).toUpperCase()+what.slice(1)+' est en cours de paiement.'
      :'Petit rappel : '+what+' vous sera versé le '+shortDate(payDay)+'.';
    return 'Bonjour'+(name?' '+name:'')+' ✨\n\n'+when+'\n\n'+
      'Merci du fond du cœur pour votre énergie, votre sérieux et votre talent tout au long de '+monthLabel(period)+'. Chaque belle image et chaque client comblé, c’est aussi grâce à vous. 🙏\n\n'+
      'Continuons à créer ensemble des souvenirs inoubliables. Le meilleur reste à venir ! 💪📸\n\n'+
      'Avec toute notre reconnaissance,\n'+company;
  }
  // Message envoyé une fois le salaire payé : confirmation chaleureuse du versement.
  function salaryPaidMessage({employee,period,payment,bonuses=[],company='TH PHOTOGRAPHY'}){
    const name=firstName(employee.name),amount=payment&&payment.amount!=null?payment.amount:employee.salary;
    const method=payment&&payment.paymentMethod&&payment.paymentMethod!=='Non précisé'?' par '+payment.paymentMethod:'';
    const bonus=bonuses.reduce((s,b)=>s+(Number(b.amount)||0),0);
    return 'Bonjour'+(name?' '+name:'')+' ✨\n\n'+
      'Bonne nouvelle : votre salaire de '+monthLabel(period)+' ('+money(amount)+') vous a été versé le '+shortDate(payment.date)+method+'. 💰'+
      (bonus?'\n\nEt ce n’est pas tout : une prime de '+money(bonus)+' vous a aussi été versée ce mois-ci pour saluer votre excellent travail. 🎁':'')+'\n\n'+
      'Merci pour votre engagement, votre bonne humeur et votre talent tout au long de '+monthLabel(period)+'. Votre travail compte énormément pour nous et pour chacun de nos clients. 🙏\n\n'+
      'Profitez-en bien et continuons à créer ensemble de magnifiques souvenirs ! 📸\n\n'+
      'Merci de nous confirmer la bonne réception en répondant à ce message.\n\n'+
      'Avec toute notre reconnaissance,\n'+company;
  }
  // Confirmation de paiement d'un salaire déjà versé (paiement = dépense « salary »).
  function salaryPaidReminder({employee,payment,expenses=[],company}){
    const bonuses=expenses.filter(x=>x.payKind==='bonus'&&x.employeeId===employee.id&&x.payPeriod===payment.payPeriod);
    const message=salaryPaidMessage({employee,period:payment.payPeriod,payment,bonuses,company});
    return {id:'salpaid:'+payment.id,type:'salary',name:employee.name,detail:'Salaire de '+monthLabel(payment.payPeriod)+' payé le '+shortDate(payment.date)+' · '+money(payment.amount),phone:employee.phone,message,links:links(employee.phone,message)};
  }
  const PAID_NOTICE_DAYS=3; // la confirmation reste proposée sur le tableau de bord 3 jours après le paiement
  function vendorMessage({vendor,wedding,day,today,company='TH PHOTOGRAPHY'}){
    const n=daysBetween(today,day.date),name=firstName(vendor.name);
    const opening=n===2?'Plus que 2 jours avant le grand jour !':n===1?'C’est demain, le grand jour !':n===0?'C’est aujourd’hui, le grand jour !':n>2?'Le grand jour approche : plus que '+n+' jours !':'Merci encore pour votre participation.';
    const event=(day.title&&day.id!=='primary'?day.title+' · ':'')+(wedding.client||'notre événement');
    const place=day.venue||wedding.venue;
    return 'Bonjour'+(name?' '+name:'')+' 🌟\n\n'+opening+' Nous avons hâte de vivre « '+event+' » avec vous le '+longDate(day.date)+(place?', à '+place:'')+'.\n\n'+
      (vendor.role?'Votre rôle : '+vendor.role.toLowerCase()+' '+roleEmoji(vendor.role)+'. ':'')+'Votre talent et votre professionnalisme feront toute la différence pour offrir à nos clients des souvenirs magnifiques. ✨\n\n'+
      'Merci de confirmer votre présence en répondant à ce message. Belle préparation et à très vite !\n\n'+
      'Chaleureusement,\n'+company;
  }

  // Remerciement envoyé au client après chaque prestation (proposé pendant THANKS_DAYS jours après la dernière journée).
  const THANKS_DAYS=30;
  function clientThanksMessage({wedding,company='TH PHOTOGRAPHY',contact=''}){
    const type=wedding.type==='evenement'||wedding.type==='shooting'?wedding.type:'mariage';
    const name=String(wedding.client||'').trim(),hi='Bonjour'+(name?' '+name:'');
    const sign='\n'+company+(contact?'\n'+contact:'');
    if(type==='shooting')return hi+' 📸\n\n'+
      'Merci de m’avoir fait confiance pour réaliser votre séance photo ! J’ai pris beaucoup de plaisir à travailler avec vous : votre naturel devant l’objectif a rendu chaque prise simple et agréable.\n\n'+
      'Vos photos sont en cours de sélection et de retouche. Je soigne chaque image pour qu’elle vous ressemble vraiment, et je vous préviens dès qu’elles sont prêtes. ✨\n\n'+
      'Portrait, couple, famille, mode ou produit : je serai ravi de vous retrouver pour une prochaine séance. Et si vous aimez le résultat, une story ou un partage avec mon contact m’aide énormément 🙏\n\n'+
      'À très bientôt devant l’objectif !'+sign;
    if(type==='evenement')return hi+' 🎉\n\n'+
      'Un grand merci de nous avoir confié la couverture de votre événement. L’organisation, l’ambiance et l’accueil de vos invités étaient remarquables, et notre équipe a été heureuse d’en garder la mémoire.\n\n'+
      'Les photos et vidéos sont en cours de traitement. Vous recevrez des images prêtes à être partagées avec vos invités, vos partenaires et sur vos réseaux. 📲\n\n'+
      'Anniversaire, conférence, lancement, baptême ou soirée d’entreprise : nous serons heureux de couvrir vos prochains rendez-vous. Vos recommandations auprès de votre entourage et de vos partenaires sont notre meilleure publicité.\n\n'+
      'Merci encore pour votre confiance,'+sign;
    return hi+' 💍💐\n\n'+
      'Je tenais à vous remercier sincèrement de m’avoir choisi pour immortaliser votre union. Ce fut un honneur de capturer chaque émotion de cette journée mémorable : les regards, les larmes de joie, les rires de vos proches. 😭🙏\n\n'+
      'L’atmosphère qui régnait lors de votre mariage était tout simplement magnifique. Votre complicité et votre bienveillance ont rendu mon travail très fluide. Beau couple 👌 !\n\n'+
      'Je vous souhaite une vie commune riche en amour, en bonheur et en complicité. Vos souvenirs sont entre de bonnes mains : je vous préviens dès que votre album est prêt.\n\n'+
      'Si vous êtes satisfaits de ma prestation, sachez que vos recommandations sont le moteur de mon activité. Partager mes coordonnées avec les futurs mariés de votre entourage est le plus beau soutien que vous puissiez m’apporter.\n\n'+
      'Avec toute ma gratitude et tous mes vœux de bonheur,'+sign;
  }
  function clientThanksReminder({wedding,company,contact}){
    const message=clientThanksMessage({wedding,company,contact});
    return {id:'merci:'+wedding.id,type:'client',name:wedding.client||'Client',weddingId:wedding.id,phone:wedding.phone,message,links:links(wedding.phone,message)};
  }

  // Tâches assignées aux employés : rappel à partir de TASK_DAYS_BEFORE jours avant la date à livrer, et tant que la tâche est en retard.
  const TASK_DAYS_BEFORE=2;
  const kindName=w=>w.type==='evenement'?'Événement':w.type==='shooting'?'Shooting':'Mariage';
  // Tâches non terminées assignées à un employé : [{task,wedding,dueDate,days}]
  function employeeTasks({employee,weddings=[],today}){
    const list=[];
    for(const w of weddings){if(w.deliveryStatus==='Livré')continue;
      for(const t of w.tasks||[]){if(t.done||t.assignee!==employee.id)continue;
        const dueDate=t.dueDate||w.deliveryDate||'';list.push({task:t,wedding:w,dueDate,days:dueDate&&today?daysBetween(today,dueDate):null})}}
    return list.sort((a,b)=>(a.dueDate||'9999').localeCompare(b.dueDate||'9999'));
  }
  const whenLabel=n=>n==null?'date à préciser':n<0?'en retard de '+(-n)+' jour'+(n<-1?'s':''):n===0?'à livrer aujourd’hui':n===1?'à livrer demain':'à livrer dans '+n+' jours';
  function taskMessage({employee,items,company='TH PHOTOGRAPHY'}){
    const name=firstName(employee.name),late=items.some(i=>i.days!=null&&i.days<0);
    return 'Bonjour'+(name?' '+name:'')+' 👋\n\n'+
      (items.length>1?'Voici vos '+items.length+' tâches à livrer :':'Petit rappel pour votre tâche à livrer :')+'\n\n'+
      items.map(i=>'• '+i.task.name+' — '+kindName(i.wedding)+' '+(i.wedding.client||'')+'\n   📅 '+(i.dueDate?shortDate(i.dueDate)+' ('+whenLabel(i.days)+')':'date à préciser')).join('\n')+'\n\n'+
      (late?'Certaines tâches sont en retard : merci de les terminer en priorité et de nous tenir informés. 🙏':'Merci de bien respecter ces délais pour que nos clients soient livrés à temps. 🙏')+'\n\n'+
      'Répondez à ce message quand c’est fait ou si vous avez besoin d’aide.\n\n'+
      'Merci et bon courage,\n'+company;
  }
  function taskReminder({employee,items,today,company}){
    const message=taskMessage({employee,items,company});
    const late=items.filter(i=>i.days!=null&&i.days<0).length;
    return {id:'taches:'+employee.id+':'+today+':'+items.map(i=>i.task.id).join('.'),type:'task',name:employee.name,
      detail:items.length+' tâche'+(items.length>1?'s':'')+' à livrer'+(late?' · '+late+' en retard':'')+' · '+items.map(i=>i.task.name).slice(0,3).join(', ')+(items.length>3?'…':''),
      phone:employee.phone,message,links:links(employee.phone,message)};
  }
  // Rappels à envoyer aujourd'hui.
  function due({weddings=[],employees=[],expenses=[],daysOf,today,company,contact=''}){
    const list=[];
    if(Number(today.slice(8,10))===PAY_DAY){
      const period=prevMonth(today.slice(0,7));
      for(const e of employees){
        if(!e.active||String(e.startDate).slice(0,7)>period)continue;
        const paid=expenses.find(x=>x.payKind==='salary'&&x.employeeId===e.id&&x.payPeriod===period);
        if(paid){list.push(salaryPaidReminder({employee:e,payment:paid,expenses,company}));continue}
        const message=salaryMessage({employee:e,period,paidOn:paid&&paid.date,today,company});
        list.push({id:'sal:'+e.id+':'+period,type:'salary',name:e.name,detail:'Salaire de '+monthLabel(period)+' · '+money(e.salary),phone:e.phone,message,links:links(e.phone,message)});
      }
    }
    // Salaires payés ces derniers jours : message de confirmation du paiement.
    for(const p of expenses){
      if(p.payKind!=='salary'||!p.date)continue;
      const n=daysBetween(p.date,today);if(n<0||n>=PAID_NOTICE_DAYS)continue;
      const e=employees.find(x=>x.id===p.employeeId);
      if(e&&!list.some(r=>r.id==='salpaid:'+p.id))list.push(salaryPaidReminder({employee:e,payment:p,expenses,company}));
    }
    for(const w of weddings){
      for(const day of (daysOf?daysOf(w):[{id:'primary',date:w.date,venue:w.venue}])){
        if(!day.date)continue;
        const n=daysBetween(today,day.date);
        if(n<0||n>VENDOR_DAYS_BEFORE)continue;
        for(const v of w.vendors||[]){
          if(v.status==='Annulé'||!(v.name||v.phone))continue;
          const message=vendorMessage({vendor:v,wedding:w,day,today,company});
          list.push({id:'ven:'+w.id+':'+v.id+':'+day.date,type:'vendor',name:v.name||v.role,weddingId:w.id,days:n,
            detail:(v.role?v.role+' · ':'')+(w.client||'Prestation')+' · '+(n===0?'aujourd’hui':n===1?'demain':'dans '+n+' jours'),phone:v.phone,message,links:links(v.phone,message)});
        }
      }
    }
    // Remerciement client : à partir du lendemain de la dernière journée de la prestation.
    for(const w of weddings){
      const dates=(daysOf?daysOf(w):[{date:w.date}]).map(d=>d.date).filter(Boolean).sort();
      const last=dates[dates.length-1];if(!last||!(w.client||w.phone))continue;
      const n=daysBetween(last,today);if(n<1||n>THANKS_DAYS)continue;
      list.push({...clientThanksReminder({wedding:w,company,contact}),detail:'Remerciement après la prestation du '+shortDate(last)});
    }
    // Tâches des employés : échéance dans TASK_DAYS_BEFORE jours ou dépassée.
    for(const e of employees){
      if(!e.active)continue;
      const items=employeeTasks({employee:e,weddings,today}).filter(i=>i.days!=null&&i.days<=TASK_DAYS_BEFORE);
      if(items.length)list.push(taskReminder({employee:e,items,today,company}));
    }
    return list;
  }
  const api={TASK_DAYS_BEFORE,employeeTasks,taskMessage,taskReminder,clientThanksMessage,clientThanksReminder,THANKS_DAYS,normalizePhone,links,salaryMessage,salaryPaidMessage,salaryPaidReminder,PAID_NOTICE_DAYS,vendorMessage,due,isLastDayOfMonth,lastDayOfMonth,payDayFor,PAY_DAY,VENDOR_DAYS_BEFORE};
  if(typeof module!=='undefined')module.exports=api;else root.ReminderMath=api;
})(typeof globalThis!=='undefined'?globalThis:this);

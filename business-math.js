// Calculs partagés navigateur / serveur : factures, alertes automatiques et indicateurs clés.
(function(root){
  const amount=n=>Math.max(0,Math.round(Number(n)||0));
  const sum=(rows,fn)=>(rows||[]).reduce((s,r)=>s+fn(r),0);
  const invoiceKinds={facture:'Facture',proforma:'Proforma'};
  const invoiceStatuses={
    facture:['Brouillon','Émise','Payée','Annulée'],
    proforma:['Brouillon','Envoyée','Acceptée','Refusée','Convertie']
  };
  const defaultBilling={
    companyName:'TH PHOTOGRAPHY',address:'Cameroun – Yaoundé',phone:'+237 656-270-894',email:'yarrothierry23@gmail.com',
    registration:'100285168',niu:'P052218558709B',website:'https://mr-th.mypixieset.com',dueDays:15,
    conditions:'Acompte de 40 % à la réservation pour bloquer la date.\n40 % le jour de l’événement.\n20 % à la livraison.',
    footer:'Merci pour votre confiance.'
  };
  const lineTotal=l=>Math.round(amount(l.qty)*amount(l.unitPrice));
  const invoiceSubtotal=inv=>sum(inv.items,lineTotal);
  const invoiceTotal=inv=>Math.max(0,invoiceSubtotal(inv)-amount(inv.discount));
  const invoiceBalance=inv=>Math.max(0,amount(inv.total??invoiceTotal(inv))-amount(inv.paid));
  const addDays=(date,days)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)};
  const daysBetween=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/864e5);
  function invoiceOverdue(inv,today){
    return inv.kind==='facture'&&!['Brouillon','Payée','Annulée'].includes(inv.status)&&!!inv.dueDate&&inv.dueDate<today&&invoiceBalance(inv)>0;
  }
  // Numéro suivant : TH-FAC-2026-001, TH-PRO-2026-001…
  function nextNumber(invoices,kind,date){
    const prefix='TH-'+(kind==='proforma'?'PRO':'FAC')+'-'+String(date).slice(0,4)+'-';
    const max=(invoices||[]).reduce((m,i)=>{const n=String(i.number||'').startsWith(prefix)?Number(String(i.number).slice(prefix.length)):0;return Number.isSafeInteger(n)&&n>m?n:m},0);
    return prefix+String(max+1).padStart(3,'0');
  }
  const prevMonth=today=>{const y=Number(today.slice(0,4)),m=Number(today.slice(5,7));return m===1?(y-1)+'-12':y+'-'+String(m-1).padStart(2,'0')};
  const weddingCost=w=>sum(w.vendors,v=>amount(v.price))+sum(w.expenses,e=>amount(e.actual))+Object.values(w.specificCosts||{}).reduce((s,n)=>s+amount(n),0);

  // Alertes automatiques : factures échues, soldes clients, prestataires, salaires et trésorerie.
  function alerts({weddings=[],invoices=[],employees=[],expenses=[],cash=0,today}){
    const list=[],byId=new Map(weddings.map(w=>[w.id,w])),overdueWeddings=new Set();
    for(const inv of invoices){
      if(!invoiceOverdue(inv,today))continue;
      overdueWeddings.add(inv.weddingId);
      const late=daysBetween(inv.dueDate,today);
      list.push({level:late>30?'danger':'warning',type:'invoice',title:'Facture '+inv.number+' en retard',detail:(inv.client||'Client')+' · échue depuis '+late+' jour'+(late>1?'s':''),amount:invoiceBalance(inv),invoiceId:inv.id,weddingId:inv.weddingId,days:late});
    }
    for(const w of weddings){
      const rest=Math.max(0,amount(w.price)-amount(w.deposit));
      if(rest>0&&w.date&&w.date<today&&!overdueWeddings.has(w.id)){
        const late=daysBetween(w.date,today);
        list.push({level:late>30?'danger':'warning',type:'client',title:'Paiement client en retard',detail:(w.client||'Client')+' · prestation passée depuis '+late+' jour'+(late>1?'s':''),amount:rest,weddingId:w.id,days:late});
      }
      const due=sum(w.vendors,v=>Math.max(0,amount(v.price)-amount(v.paid)));
      if(due>0&&w.date&&w.date<today)list.push({level:'warning',type:'vendor',title:'Prestataires à payer',detail:(w.client||'Prestation')+' · '+(w.vendors||[]).filter(v=>amount(v.price)>amount(v.paid)).map(v=>v.name||v.role).join(', '),amount:due,weddingId:w.id,days:daysBetween(w.date,today)});
    }
    const period=prevMonth(today);
    const unpaid=employees.filter(e=>e.active&&String(e.startDate).slice(0,7)<=period&&!expenses.some(x=>x.payKind==='salary'&&x.employeeId===e.id&&x.payPeriod===period));
    // La paie du mois écoulé est versée le 5 : l'alerte apparaît à partir du 6.
    if(unpaid.length&&Number(today.slice(8,10))>5)list.push({level:'warning',type:'salary',title:'Salaires du mois dernier non payés',detail:'Paie prévue le 5 · '+unpaid.map(e=>e.name).join(', '),amount:sum(unpaid,e=>amount(e.salary)),go:'payroll',days:0});
    if(cash<0)list.push({level:'danger',type:'cash',title:'Trésorerie négative',detail:'Vos dépenses dépassent l’argent disponible.',amount:-cash,go:'balance',days:0});
    const rank={danger:0,warning:1};
    return list.sort((a,b)=>rank[a.level]-rank[b.level]||b.days-a.days||b.amount-a.amount);
  }

  // Indicateurs clés pour une année : CA par date de prestation, marge, dépenses, matériel.
  function kpis({weddings=[],expenses=[],history=[],equipment=[],totals={},year,today}){
    const months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
    const revenueFor=y=>months.map(m=>sum(weddings.filter(w=>String(w.date||'').startsWith(y+'-'+m)),w=>amount(w.price)));
    const revenueByMonth=revenueFor(year),prevRevenueByMonth=revenueFor(String(Number(year)-1));
    const companyFor=prefix=>sum(expenses.filter(e=>!String(e.id||'').startsWith('reserve_')&&String(e.date).startsWith(prefix)),e=>amount(e.amount));
    const eventFor=prefix=>history.reduce((s,h)=>s+(String((h.data&&h.data.date)||h.date||'').startsWith(prefix)?(Number(h.data&&h.data.costDelta)||0):0),0);
    const expensesByMonth=months.map(m=>companyFor(year+'-'+m)+eventFor(year+'-'+m));
    const revenue=revenueByMonth.reduce((s,n)=>s+n,0);
    const costs=sum(weddings.filter(w=>String(w.date||'').startsWith(year+'-')),weddingCost)+companyFor(year+'-');
    const profit=revenue-costs;
    // Comparaison à période égale : jusqu'au mois courant si l'année est en cours.
    const upTo=String(today).slice(0,4)===String(year)?Number(String(today).slice(5,7)):12;
    const ytd=revenueByMonth.slice(0,upTo).reduce((s,n)=>s+n,0),prevYtd=prevRevenueByMonth.slice(0,upTo).reduce((s,n)=>s+n,0);
    const active=equipment.filter(e=>e.status!=='Vendu'&&e.status!=='Perdu / volé');
    const thisMonth=String(today).slice(0,7);
    return {revenue,costs,profit,marginPct:revenue?Math.round(profit/revenue*1000)/10:null,
      revenueByMonth,prevRevenueByMonth,expensesByMonth,growthPct:prevYtd?Math.round((ytd-prevYtd)/prevYtd*1000)/10:null,ytd,prevYtd,
      monthExpenses:companyFor(thisMonth)+eventFor(thisMonth),cash:totals.cash||0,
      equipmentValue:sum(active,e=>amount(e.currentValue)),equipmentPurchase:sum(active,e=>amount(e.purchasePrice)),equipmentCount:active.length,
      supplierDebt:totals.vendorsDue||0};
  }

  // Montant en toutes lettres (français), ex. 130000 -> « cent trente mille ».
  function numberToWords(n){
    n=Math.round(Math.abs(Number(n)||0));if(!n)return 'zéro';
    const u=['','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix','onze','douze','treize','quatorze','quinze','seize','dix-sept','dix-huit','dix-neuf'];
    const t=['','','vingt','trente','quarante','cinquante','soixante','soixante','quatre-vingt','quatre-vingt'];
    const below100=x=>{if(x<20)return u[x];const d=Math.floor(x/10),r=x%10;
      if(d===7||d===9){const rest=10+r;return t[d]+(d===7&&r===1?'-et-':'-')+u[rest]}
      if(d===8)return r?t[d]+'-'+u[r]:'quatre-vingts';
      return t[d]+(r===1?'-et-un':r?'-'+u[r]:'')};
    const below1000=(x,end)=>{const h=Math.floor(x/100),r=x%100;let s='';
      if(h)s=(h>1?u[h]+'-':'')+'cent'+(h>1&&!r&&end?'s':'');
      if(r){const w=below100(r);s=s?s+'-'+w:w}
      if(!end&&s.endsWith('quatre-vingts'))s=s.slice(0,-1);
      return s};
    const parts=[];const scales=[[1e9,'milliard'],[1e6,'million'],[1e3,'mille']];
    for(const [v,name] of scales){const q=Math.floor(n/v);if(!q)continue;n%=v;
      if(name==='mille')parts.push(q===1?'mille':below1000(q,false)+'-mille');
      else parts.push(below1000(q,true)+'-'+name+(q>1?'s':''))}
    if(n)parts.push(below1000(n,true));
    return parts.join('-').replace(/cents-(million|milliard)/g,'cent-$1').replace(/vingts-(million|milliard)/g,'vingt-$1').replace(/^-|-$/g,'');
  }
  const amountInWords=n=>{const w=numberToWords(n);return w.charAt(0).toUpperCase()+w.slice(1)+' francs CFA'};
  // Échéancier tiré des modalités : chaque ligne contenant « NN % » donne une échéance.
  function paymentSchedule(conditions,total){
    const lines=String(conditions||'').split('\n').map(l=>l.replace(/^[-•*·\s]+/,'').trim()).filter(Boolean);
    const out=[];for(const l of lines){const m=l.match(/(?:\b(?:de|soit)\s+)?(\d{1,3}(?:[.,]\d+)?)\s*%/i);if(!m)continue;const pct=Number(m[1].replace(',','.'));if(!(pct>0&&pct<=100))continue;
      const label=l.replace(m[0],' ').replace(/\s{2,}/g,' ').replace(/^[\s:–-]+/,'').replace(/[\s.:–-]+$/,'').trim();
      out.push({pct,label:label?label.charAt(0).toUpperCase()+label.slice(1):'Échéance',amount:Math.round(amount(total)*pct/100)})}
    const totalPct=out.reduce((s,x)=>s+x.pct,0);
    if(out.length&&Math.abs(totalPct-100)<0.01){const diff=Math.round(amount(total))-out.reduce((s,x)=>s+x.amount,0);out[out.length-1].amount+=diff}
    return out;
  }
  const api={numberToWords,amountInWords,paymentSchedule,invoiceKinds,invoiceStatuses,defaultBilling,lineTotal,invoiceSubtotal,invoiceTotal,invoiceBalance,invoiceOverdue,nextNumber,addDays,daysBetween,alerts,kpis};
  if(typeof module!=='undefined')module.exports=api;else root.BusinessMath=api;
})(typeof globalThis!=='undefined'?globalThis:this);

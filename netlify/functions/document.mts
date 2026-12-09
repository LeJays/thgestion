import {getStore} from '@netlify/blobs';
// Page publique d'un document envoyé (lien reçu par WhatsApp, SMS ou e-mail).
// Aucun script n'est autorisé sur cette page (CSP « sandbox ») : le contenu ne peut rien exécuter.
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);
const page=(origin:string,title:string,body:string)=>`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=840"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><base href="${origin}/"><link rel="stylesheet" href="${origin}/finance.css"><link rel="stylesheet" href="${origin}/business.css"><style>
*{box-sizing:border-box}html,body{margin:0;background:#eef0f4}body{font-family:'DM Sans',Arial,sans-serif;color:#1f2430}
.shared-bar{max-width:210mm;margin:0 auto;padding:18px 0 12px;display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:13px;color:#4a5164}
.shared-bar strong{font:800 15px Manrope,Arial,sans-serif;color:#141a2e}.shared-wrap{display:flex;flex-direction:column;align-items:center;gap:20px;padding:0 0 40px}
.shared-wrap .inv-doc{box-shadow:0 10px 40px #1a224026}.shared-empty{max-width:520px;margin:80px auto;background:#fff;padding:32px;border-radius:12px;text-align:center}
@media print{@page{size:A4;margin:0}html,body{background:#fff}.shared-bar{display:none}.shared-wrap{padding:0;gap:0}.shared-wrap .inv-doc{box-shadow:none;height:296.5mm;break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact}.shared-wrap .inv-doc:last-child{break-after:auto}}
</style></head><body>${body}</body></html>`;
export default async(req:Request,context:any)=>{
 const origin=new URL(req.url).origin;
 const csp=`sandbox allow-modals allow-downloads; default-src 'none'; style-src ${origin} 'unsafe-inline'; img-src ${origin} data:; font-src ${origin}; base-uri ${origin}; form-action 'none'; frame-ancestors 'none'`;
 const headers={'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','Cache-Control':'private, no-store'};
 const token=context.params?.token||'',valid=/^[A-Za-z0-9_-]{20,40}$/.test(token);
 // Les liens « /d/… » envoyés avant la version actuelle restent consultables.
 const legacy=new URL(req.url).pathname.startsWith('/d/');
 const doc:any=!valid?null:legacy
  ?await getStore({name:'shared-documents',consistency:'strong'}).get('doc/'+token,{type:'json'}).catch(()=>null)
  :await getStore({name:'shared-docs',consistency:'strong'}).get(token,{type:'json'}).catch(()=>null);
 if(!doc)return new Response(page(origin,'Document introuvable','<div class="shared-empty"><h1>Document introuvable</h1><p>Ce lien n’est plus valable. Demandez un nouvel envoi à l’expéditeur.</p></div>'),{status:404,headers});
 return new Response(page(origin,doc.title,`<div class="shared-bar"><strong>${esc(doc.title)}</strong><span>Pour l’enregistrer en PDF : menu du navigateur › Imprimer / Partager</span></div><div class="shared-wrap">${doc.html}</div>`),{headers});
};
export const config={path:['/document/:token','/d/:token'],method:'GET'};

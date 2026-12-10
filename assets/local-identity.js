/* Client d’authentification local utilisé par l’application en développement. */
(()=>{
 let resetToken='';
 const request=async(path,body)=>{
  const response=await fetch(path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},...(body?{body:JSON.stringify(body)}:{})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error(data.error||'Authentification indisponible.');error.status=response.status;throw error}
  return data;
 };
 window.LocalIdentity={
  async login(email,password){return (await request('/api/auth/login',{email,password})).user},
  async logout(){return request('/api/auth/logout',{})},
  async getUser(){return (await request('/api/auth/me')).user},
  async requestPasswordRecovery(email){return request('/api/auth/recovery',{email})},
  async updateUser(data){if(data?.password)return request('/api/auth/password',{password:data.password,...(resetToken?{resetToken}:{})});throw new Error('Modification de compte non disponible en mode local.')},
  async handleAuthCallback(){const token=new URLSearchParams(location.search).get('reset');if(!token)return null;resetToken=token;return {type:'recovery'}},
  async acceptInvite(){throw new Error('Les invitations par lien ne sont pas utilisées en mode local. Le gérant vous communique votre mot de passe provisoire.')},
  AuthError:class AuthError extends Error{},
  MissingIdentityError:class MissingIdentityError extends Error{},
 };
})();

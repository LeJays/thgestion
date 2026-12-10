import { defineConfig, loadEnv } from 'vite';
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const root=process.cwd();
const legacyAssets=[
  'auth.js','auth.css','finance.js','finance.css','finance-math.js',
  'business.js','business.css','business-math.js','payslip.js','receipt.js',
  'reminders.js','reminders-math.js','debts.js','debts-math.js','vendors.js','send.js',
  'logo-th-photography.jpeg','assets/local-identity.js','assets/cachet-th-photography.png',
  'assets/vendor/html2canvas.min.js','assets/vendor/jspdf.umd.min.js',
  'assets/fonts/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAopxhTg.ttf',
  'assets/fonts/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAkJxhTg.ttf',
  'assets/fonts/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAfJthTg.ttf',
  'assets/fonts/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwARZthTg.ttf',
  'assets/fonts/xn7_YHE41ni1AdIRqAuZuw1Bx9mbZk79FO_F.ttf',
  'assets/fonts/xn7_YHE41ni1AdIRqAuZuw1Bx9mbZk7PFO_F.ttf',
  'assets/fonts/xn7_YHE41ni1AdIRqAuZuw1Bx9mbZk4jE-_F.ttf',
  'assets/fonts/xn7_YHE41ni1AdIRqAuZuw1Bx9mbZk4aE-_F.ttf',
  'assets/fonts/xn7_YHE41ni1AdIRqAuZuw1Bx9mbZk59E-_F.ttf'
];

function copyLegacyAssets(){
  return {name:'copy-legacy-app-assets',apply:'build',async closeBundle(){
    for(const asset of legacyAssets){const destination=resolve(root,'dist',asset);await mkdir(dirname(destination),{recursive:true});await copyFile(resolve(root,asset),destination)}
  }};
}

export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'');
  const apiPort=Number(env.PORT)||8889;
  return {
    appType:'mpa',
    plugins:[copyLegacyAssets(),{
      name:'open-project-directly',
      configureServer(server){
        server.middlewares.use((req,_res,next)=>{
          if(req.url==='/')req.url='/legacy.html';
          next();
        });
      }
    }],
    build:{rollupOptions:{input:{main:resolve(root,'index.html'),legacy:resolve(root,'legacy.html')}}},
    server:{host:'127.0.0.1',port:5173,strictPort:true,proxy:{'/api':{target:`http://127.0.0.1:${apiPort}`,changeOrigin:false}}}
  };
});

import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'');
  const apiPort=Number(env.PORT)||8889;
  return {
    appType:'mpa',
    plugins:[{
      name:'open-project-directly',
      configureServer(server){
        server.middlewares.use((req,_res,next)=>{
          if(req.url==='/')req.url='/legacy.html';
          next();
        });
      }
    }],
    server:{host:'127.0.0.1',port:5173,strictPort:true,proxy:{'/api':{target:`http://127.0.0.1:${apiPort}`,changeOrigin:false}}}
  };
});

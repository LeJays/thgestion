import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root=dirname(fileURLToPath(import.meta.url));
const children=[];
function start(name,command,args){const child=spawn(command,args,{cwd:root,stdio:'inherit',env:process.env});children.push({name,child});child.on('exit',code=>{if(name==='web')stop(code||0);else if(code&&code!==0)console.error(`Le serveur API s’est arrêté (code ${code}). Vite reste actif pour afficher l’erreur.`)});return child}
function stop(code=0){for(const {child} of children)if(!child.killed)child.kill('SIGTERM');setTimeout(()=>process.exit(code),250).unref()}
process.on('SIGINT',()=>stop(0));process.on('SIGTERM',()=>stop(0));
start('api',process.execPath,[resolve(root,'server.mjs')]);
start('web',resolve(root,'node_modules','vite','bin','vite.js'),['--host','127.0.0.1']);
console.log('Application : http://localhost:5173');

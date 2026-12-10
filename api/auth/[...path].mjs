import { handleRequest } from '../../server.mjs';

export default function api(request,response){
  return handleRequest(request,response,{serverless:true});
}

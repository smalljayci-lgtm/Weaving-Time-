/* Run with Node.js: node rack-bridge.cjs. Local HTTP -> OSC UDP. */
const http=require('node:http'),dgram=require('node:dgram');
const {execFile}=require('node:child_process');
const udp=dgram.createSocket('udp4'),port=Number(process.env.RACK_OSC_PORT||7000);
const padded=s=>{const b=Buffer.from(s+'\0');return Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)]);};
const osc=(address,value)=>{const f=Buffer.alloc(4);f.writeFloatBE(value);return Buffer.concat([padded(address),padded(',f'),f]);};
const routes={pluck:['/silk/pitch','/silk/velocity','/silk/position'],weave:['/silk/weave'],tear:['/silk/tear'],wind:['/silk/wind']};
let events=0,rackLastSeen=0,rackPeak=0,rackListening=null;
function checkReceiver(){execFile('netstat.exe',['-ano','-p','udp'],{windowsHide:true,timeout:2000},(error,output)=>{rackListening=error?null:output.split(/\r?\n/).some(line=>new RegExp('\\s(?:127\\.0\\.0\\.1|0\\.0\\.0\\.0|\\[::\\]):'+port+'\\s').test(line));});}
checkReceiver();setInterval(checkReceiver,2500).unref();
const feedback=dgram.createSocket('udp4');
function readFeedback(b){if(b.subarray(0,7).toString()==='#bundle'){for(let i=16;i+4<=b.length;){const n=b.readUInt32BE(i);i+=4;if(!n||i+n>b.length)break;readFeedback(b.subarray(i,i+n));i+=n;}return;}if(b.length>=8&&b.subarray(0,12).toString().startsWith('/silk/output')){rackLastSeen=Date.now();const value=b.readFloatBE(b.length-4);if(Number.isFinite(value))rackPeak=Math.max(rackPeak,Math.abs(value));}}
feedback.on('message',readFeedback);
feedback.on('error',e=>console.error('Rack feedback:',e.message));feedback.bind(7002,'127.0.0.1');
const resets=new Map();
function emit(type,values,timbre=0){const addresses=routes[type].slice();if(type==='pluck'&&timbre>0)addresses[1]='/silk/voice'+timbre;addresses.forEach((a,i)=>udp.send(osc(a,values[i]),port,'127.0.0.1'));const gate=type==='pluck'?addresses[1]:addresses[0];clearTimeout(resets.get(gate));resets.set(gate,setTimeout(()=>{udp.send(osc(gate,0),port,'127.0.0.1');resets.delete(gate);},60));}
const server=http.createServer((req,res)=>{
 const origin=req.headers.origin||'';
 if(origin&&!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)&&origin!=='https://weaving-time.pages.dev'){res.writeHead(403).end();return;}
 res.setHeader('Access-Control-Allow-Origin',origin||'*');res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Access-Control-Allow-Private-Network','true');
 if(req.method==='OPTIONS'){res.writeHead(204).end();return;}
 if(req.method==='GET'&&req.url==='/health'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({bridge:true,oscPort:port,events,rackListening,rackConfirmed:rackListening!==false&&rackLastSeen>0,rackLastSeen,rackPeak}));return;}
 if(req.method!=='POST'||req.url!=='/event'){res.writeHead(404).end();return;}
 let body='';req.on('data',b=>{body+=b;if(body.length>2048)req.destroy();});req.on('end',()=>{try{const {type,values,timbre=0}=JSON.parse(body),addresses=routes[type];if(!addresses||!Array.isArray(values)||values.length!==addresses.length||values.some(v=>!Number.isFinite(v)||Math.abs(v)>200)||!Number.isInteger(timbre)||timbre<0||timbre>3)throw Error('Invalid event');emit(type,values,timbre);events++;res.writeHead(204).end();}catch{res.writeHead(400).end();}});
});
udp.on('error',e=>console.error('OSC:',e.message));server.on('error',e=>console.error('Bridge:',e.message));
server.listen(8787,'127.0.0.1',()=>console.log(`Silk bridge: http://127.0.0.1:8787 -> OSC 127.0.0.1:${port}. Receiving OSC does not confirm a Rack patch is sounding.`));
process.on('SIGINT',()=>{server.close();udp.close();feedback.close();});
module.exports={osc};

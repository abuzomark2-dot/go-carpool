// Node >=20. Read workload ONLY against a disposable local Supabase clone.
// GO_TEST_ISOLATED=yes GO_TEST_KEY=... GO_TEST_FIXTURES=/outside/repo/fixtures.json node tests/load-local.cjs 25
// No production keys, real users, tunnels or proxying to production.
'use strict';
const ORIGIN='http://127.0.0.1:54321';
function validateOrigin(raw){if(raw!==ORIGIN)throw Error('Only disposable local Supabase is allowed');return ORIGIN}
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
function workload(f){
 if(!uuid(f.userId)||typeof f.token!=='string'||!f.token||!['driver','passenger','tracking'].includes(f.mode))throw Error('Invalid synthetic fixture');
 const get=path=>({path,method:'GET'});
 const rpc=(name,body)=>({path:'/rest/v1/rpc/'+name,method:'POST',body});
 const groups=[{interval:3000,requests:[get('/rest/v1/go_notifications?select=id,kind,created_at&user_id=eq.'+f.userId+'&read_at=is.null&limit=100')]}];
 if(f.mode==='driver'){
  if(!uuid(f.tripId)||!uuid(f.bookingId))throw Error('Driver needs synthetic tripId and bookingId');
  groups.push({interval:4000,requests:[rpc('go_request_feed',{p_mode:'driver'}),get('/rest/v1/go_trips?select=id,status&id=eq.'+f.tripId),get('/rest/v1/go_bookings?select=id,status&trip_id=eq.'+f.tripId),get('/rest/v1/go_payment_records?select=booking_id,status&booking_id=eq.'+f.bookingId)]});
 }else if(f.mode==='passenger'){
  groups.push({interval:12000,requests:[rpc('go_request_feed',{p_mode:'passenger'})]});
 }else{
  if(!uuid(f.bookingId))throw Error('Tracking needs synthetic participant bookingId');
  groups.push({interval:4000,requests:[rpc('go_chat_snapshot',{p_booking:f.bookingId}),get('/rest/v1/go_bookings?select=*&id=eq.'+f.bookingId),rpc('go_booking_trip',{p_booking:f.bookingId}),get('/rest/v1/go_payment_records?select=*&booking_id=eq.'+f.bookingId)]});
  groups.push({interval:8000,requests:[rpc('go_location_view',{p_booking:f.bookingId})]});
 }
 return groups;
}
async function run(){
 const fs=require('node:fs'),{performance}=require('node:perf_hooks');
 const users=Number(process.argv[2]||25),duration=60000;
 if(![25,50,100,200].includes(users))throw Error('Allowed stages: 25, 50, 100, 200');
 if(process.env.GO_TEST_ISOLATED!=='yes')throw Error('Verify disposable local clone and set GO_TEST_ISOLATED=yes');
 const origin=validateOrigin(process.env.GO_TEST_ORIGIN||ORIGIN);
 const key=process.env.GO_TEST_KEY,file=process.env.GO_TEST_FIXTURES;
 if(!key||!file)throw Error('Local test key and external fixture file required');
 const fixtures=JSON.parse(fs.readFileSync(file,'utf8'));
 if(!Array.isArray(fixtures)||fixtures.length<users)throw Error('Insufficient synthetic accounts');
 const chosen=fixtures.slice(0,users);
 if(new Set(chosen.map(f=>f.userId)).size!==users||new Set(chosen.map(f=>f.token)).size!==users)throw Error('Distinct test sessions required');
 const jobs=chosen.map(workload),sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const times=[],statuses={};let errors=0,successes=0;
 const start=performance.now(),end=start+duration;
 async function request(f,r){
  const t=performance.now();
  try{
   const res=await fetch(origin+r.path,{method:r.method,redirect:'error',headers:{apikey:key,Authorization:'Bearer '+f.token,'Content-Type':'application/json'},body:r.body?JSON.stringify(r.body):undefined,signal:AbortSignal.timeout(5000)});
   statuses[res.status]=(statuses[res.status]||0)+1;
   const body=await res.json();
   if(!res.ok||body===null||r.method==='GET'&&(!Array.isArray(body)||!r.path.includes('go_notifications?')&&body.length===0))errors++;else successes++;
  }catch{errors++}finally{times.push(performance.now()-t)}
 }
 await Promise.all(chosen.map((f,i)=>Promise.all(jobs[i].map(async(g,j)=>{
  await sleep((i*137+j*257)%g.interval);
  while(performance.now()<end&&errors<25){
   const t=performance.now();
   await Promise.all(g.requests.map(r=>request(f,r)));
   if(errors>=25)break;
   await sleep(Math.max(0,g.interval-(performance.now()-t)));
  }
 }))));
 times.sort((a,b)=>a-b);
 const n=times.length,p=x=>n?Math.round(times[Math.min(n-1,Math.ceil(n*x)-1)]):null;
 const result={users,durationMs:Math.round(performance.now()-start),requests:n,successes,errors,errorRate:n?errors/n:1,p50Ms:p(.5),p95Ms:p(.95),p99Ms:p(.99),statuses};
 console.log(JSON.stringify(result,null,2));
 if(n===0||result.errorRate>.01||result.p95Ms>1000||errors>=25)process.exitCode=1;
}
module.exports={validateOrigin,workload};
if(require.main===module)run().catch(e=>{console.error(e.message);process.exitCode=1});

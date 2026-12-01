// GO Carpool PH: offline polling workload model. No network or credentials.
'use strict';
function model(html){
  const lines=html.split('\n');
  const names=['commPollDelay','inboxPollDelay','requestPollInterval'];
  const declarations=names.map(n=>{
    const line=lines.find(x=>x.startsWith('function '+n+'('));
    if(!line)throw Error('Missing polling function: '+n);
    return line;
  });
  const f=new Function(declarations.join('\n')+'\nreturn {'+names.join(',')+'}')();
  const effective=(minimum,tick)=>Math.ceil(minimum/tick)*tick;
  const schedules={
    notifications:3000,
    chat:effective(f.commPollDelay('chat','active',false),4000),
    driverInbox:effective(f.inboxPollDelay('driverinbox','current',false),4000),
    driverFeed:effective(f.requestPollInterval('driver','driverrequests','current'),2000),
    passengerFeed:effective(f.requestPollInterval('passenger','home','current'),2000),
    gpsWrite:12000,
    gpsRead:8000
  };
  const required=['setInterval(pollComms,4000)','setInterval(pollDriverInbox,4000)','setInterval(()=>void pollOfferAlerts(),3000)','setInterval(()=>void refreshRequests(),2000)','setInterval(()=>sampleLive(s),12000)','setInterval(()=>{if(!busy)void refreshLive()},8000)'];
  for(const marker of required)if(!html.includes(marker))throw Error('Scheduler changed: re-audit '+marker);
  // Illustrative mix: 40% driver inbox, 30% passenger browse, 30% live chat.
  // Each driver inbox cycle assumes one trip, one booking, one payment query.
  // Active chat polls four requests; GPS refresh after write is counted separately.
  // This is a partial request budget, not a benchmark or guaranteed upper bound.
  const rows=[25,50,100,200].map(users=>{
    const drivers=Math.round(users*.4),tracking=Math.round(users*.3),passengers=users-drivers-tracking;
    const rates={
      notifications:users*1000/schedules.notifications,
      driverInbox:drivers*3*1000/schedules.driverInbox,
      driverFeed:drivers*1000/schedules.driverFeed,
      passengerFeed:passengers*1000/schedules.passengerFeed,
      chat:tracking*4*1000/schedules.chat,
      gpsReads:tracking*(1000/schedules.gpsRead+1000/schedules.gpsWrite),
      gpsWrites:tracking*1000/schedules.gpsWrite
    };
    const total=Object.values(rates).reduce((a,b)=>a+b,0);
    return {users,drivers,passengers,tracking,modeledRequestsPerSecond:Number(total.toFixed(1)),modeledRequestsPerMinute:Math.round(total*60)};
  });
  return {schedules,rows,limitations:'No network, no measured latency, no CPU or quota measurement. Excludes startup, navigation, booking mutations, extra pagination, map routing, reconnect bursts and other timers; assumes every tracking user shares GPS.'};
}
if(typeof module!=='undefined')module.exports={model};
if(typeof require!=='undefined'&&require.main===module){
  const fs=require('node:fs'),path=require('node:path');
  console.log(JSON.stringify(model(fs.readFileSync(path.join(__dirname,'..','beta.html'),'utf8')),null,2));
}

// GOph offline regression checks. No network, accounts, database writes or charges.
// Run from repository root: node tests/booking-smoke.cjs
function runSmoke(html) {
 const script=html.match(/<script>([\s\S]*)<\/script>/)?.[1];
 if(!script)throw Error('Application script not found');
 new Function(script);
 const names=['driverHomePrimary','smartDriverAction','smartDriverSteps','trackingStage','tripIsDone','driverBucket','pendingExpired','passengerTripGroup','passengerReadyTrip','driverOngoing','driverReadyTrip','driverScheduleOverlap','bookingTotal','serviceFee','remitAmounts','paymentGroup','journalState','resumePageValid','homeInboxEligible','canAcceptClientOffer','normalizePHPhone','passengerContactRequired','driverPendingConfirmationCount','driverQuickConfirmEligible','noticeSyncPlan','driverHomeStatsValues','ownerBookingBucket','ownerBookingRows','commPollDelay','inboxPollDelay','pollDue','reputationSummary','criticalWritePath'];
 const lines=names.map(n=>{const line=script.split('\n').find(s=>s.startsWith('function '+n+'('));if(!line)throw Error('Missing '+n);return line});
 const constants=['const rideStages=','const criticalWrites='].map(n=>{const line=script.split('\n').find(s=>s.startsWith(n));if(!line)throw Error('Missing '+n);return line});
 const f=new Function(constants.concat(lines).join('\n')+'\nreturn {'+names.join(',')+'}')();
 const now=Date.UTC(2026,10,29,12),at=h=>new Date(now+h*3600000).toISOString();
 const trip={id:'a',status:'open',departure_at:at(1)}, active={status:'confirmed',ride_stage:'in_transit',trip},done={...active,ride_stage:'completed'},waiting={status:'pending',confirmation_deadline:at(1),trip},expired={...waiting,confirmation_deadline:at(-1)},request={status:'matched',booking_id:'b',departure_at:at(1)};
 const pay={fee_mode:'postpaid',status:'simulated_paid'},record={at:now,token:'test',state:'pending'};
 const cases=[
 ['ongoing ride stays first',f.driverHomePrimary(active,done,[waiting],[],[done])===active],
 ['ready ride precedes waiting',f.driverHomePrimary(null,active,[waiting],[],[done])===active],
 ['waiting ride before future rides',f.driverHomePrimary(null,null,[waiting],[],[done])===waiting],
 ['counter offer precedes future ride',f.driverHomePrimary(null,null,[],[{}],[done])===null],
 ['future ride remains accessible',f.driverHomePrimary(null,null,[],[],[done])===done],
 ['empty home has no selected ride',f.driverHomePrimary(null,null,[],[],[])===null],
 ['start and navigate is one action',f.smartDriverAction(0).target==='startnav'],
 ['board directly from en route',f.smartDriverAction(1).target==='boardnav'],
 ['board after arrival',f.smartDriverAction(2).target==='boardnav'],
 ['finish keeps payment flow',f.smartDriverAction(3).target==='completed'],
 ['completed has no progress action',f.smartDriverAction(4)===null],
 ['start records on the way',String(f.smartDriverSteps('confirmed','startnav'))==='on_the_way'],
 ['boarding records arrival then boarding',String(f.smartDriverSteps('on_the_way','boardnav'))==='arrived,in_transit'],
 ['boarding after arrival records only boarding',String(f.smartDriverSteps('arrived','boardnav'))==='in_transit'],
 ['waiting arrival stays optional',String(f.smartDriverSteps('on_the_way','arrived'))==='arrived'],
 ['cannot board before pickup begins',f.smartDriverSteps('confirmed','boardnav').length===0],
 ['cannot board completed ride',f.smartDriverSteps('completed','boardnav').length===0],
 ['cannot restart ride in transit',f.smartDriverSteps('in_transit','startnav').length===0],
 ['cannot repeat arrival',f.smartDriverSteps('arrived','arrived').length===0],
 ['fare: 2 seats plus fee',f.bookingTotal(2,1500,f.serviceFee(2,1500))===3300],
 ['fee: decimal rounding',f.serviceFee(3,123.45)===37.04],
 ['pending cannot track',f.trackingStage(waiting,trip)===-1],
 ['confirmed stage',f.trackingStage({...active,ride_stage:'confirmed'},trip)===0],
 ['on the way',f.trackingStage({...active,ride_stage:'on_the_way'},trip)===1],
 ['arrived',f.trackingStage({...active,ride_stage:'arrived'},trip)===2],
 ['in transit',f.trackingStage(active,trip)===3],
 ['completed',f.tripIsDone(done,trip)],
 ['cancelled cannot track',f.trackingStage({...active,status:'cancelled'},trip)===-1],
 ['expired confirmation',f.pendingExpired(expired,now)],
 ['valid confirmation',!f.pendingExpired(waiting,now)],
 ['driver completed grouping',f.driverBucket(done)==='completed'],
 ['passenger ready grouping',f.passengerTripGroup(request,now)==='ready'],
 ['future ride grouping',f.passengerTripGroup({...request,departure_at:at(4)},now)==='scheduled'],
 ['waiting grouping',f.passengerTripGroup({status:'awaiting_driver'},now)==='waiting'],
 ['history grouping',f.passengerTripGroup({status:'cancelled'},now)==='history'],
 ['single ride resume',f.passengerReadyTrip([request],now)===request],
 ['multiple rides do not auto-select',f.passengerReadyTrip([request,{status:'open'}],now)===null],
 ['driver ongoing priority',f.driverReadyTrip([active,{...waiting}],now)===active],
 ['schedule conflict',f.driverScheduleOverlap([active],{trip:{id:'b',departure_at:at(4)}},now)===active],
 ['completed does not block schedule',f.driverScheduleOverlap([done],{trip:{id:'b',departure_at:at(4)}},now)===null],
 ['same trip not conflicting',f.driverScheduleOverlap([active],{trip},now)===null],
 ['available offer accepted',f.canAcceptClientOffer({status:'open',departure_at:at(1)},{status:'pending',available:true,fare_per_seat:500},now)],
 ['new passenger setup required',f.passengerContactRequired('passenger','home',null)],
 ['existing contact opens home',!f.passengerContactRequired('passenger','home','+639123456789')],
 ['booking quote requires contact',f.passengerContactRequired('passenger','quote',null)],
 ['existing trips stay accessible',!f.passengerContactRequired('passenger','bookings',null)&&!f.passengerContactRequired('passenger','chat',null)],
 ['driver and admin not gated',!f.passengerContactRequired('driver','home',null)&&!f.passengerContactRequired('admin','home',null)],
 ['invalid contact requires setup',f.passengerContactRequired('passenger','home','123')],
 ['expired offer blocked',!f.canAcceptClientOffer({status:'open',departure_at:at(-1)},{status:'pending',available:true,fare_per_seat:500},now)],
 ['missing departure blocked',!f.canAcceptClientOffer({status:'open'},{status:'pending',available:true,fare_per_seat:500},now)],
 ['negative fare blocked',!f.canAcceptClientOffer({status:'open',departure_at:at(1)},{status:'pending',available:true,fare_per_seat:-1},now)],
 ['ready driver quick confirmation',f.driverQuickConfirmEligible({...waiting,payment:{fare_total:500,platform_fee:50,status:'pending'}},true,now)],
 ['unverified driver no quick confirmation',!f.driverQuickConfirmEligible({...waiting,payment:{fare_total:500,platform_fee:50}},false,now)],
 ['expired booking no quick confirmation',!f.driverQuickConfirmEligible({...expired,payment:{fare_total:500,platform_fee:50}},true,now)],
 ['already agreed no quick confirmation',!f.driverQuickConfirmEligible({...waiting,driver_agreed_at:at(0),payment:{fare_total:500,platform_fee:50}},true,now)],
 ['missing fare no quick confirmation',!f.driverQuickConfirmEligible(waiting,true,now)],
 ['booking event refreshes rides and inbox',f.noticeSyncPlan([{kind:'booking',booking_id:'b'}]).rides&&f.noticeSyncPlan([{kind:'booking',booking_id:'b'}]).bookings],
 ['chat event refreshes messages not ride feed',f.noticeSyncPlan([{kind:'chat',booking_id:'b'}]).chat&&!f.noticeSyncPlan([{kind:'chat',booking_id:'b'}]).rides&&!f.noticeSyncPlan([{kind:'chat',booking_id:'b'}]).bookings],
 ['read alert does not trigger sync',!f.noticeSyncPlan([{kind:'booking',read_at:at(0)}]).bookings],
 ['direct pending booking counted',f.driverPendingConfirmationCount([],[{...waiting,id:'b'}],now)===1],
 ['same booking counted once',f.driverPendingConfirmationCount([{status:'awaiting_driver',booking_id:'b',departure_at:at(1)}],[{...waiting,id:'b'}],now)===1],
 ['agreed booking not counted',f.driverPendingConfirmationCount([{status:'awaiting_driver',booking_id:'b',departure_at:at(1)}],[{...waiting,id:'b',driver_agreed_at:at(0)}],now)===0],
 ['expired booking not counted',f.driverPendingConfirmationCount([],[{...expired,id:'b'}],now)===0],
 ['feed fallback pending counted',f.driverPendingConfirmationCount([{status:'awaiting_driver',booking_id:'b',departure_at:at(1)}],[],now)===1],
 ['feed expired not counted',f.driverPendingConfirmationCount([{status:'awaiting_driver',booking_id:'b',departure_at:at(1),confirmation_deadline:at(-1)}],[],now)===0],
 ['finance outage preserves bookings',f.driverHomeStatsValues([active],null).bookings.length===1&&f.driverHomeStatsValues([active],null).earned===null],
 ['booking outage preserves finance',f.driverHomeStatsValues(null,{today_driver_fares:900,today_paid_trips:2,postpaid_due:500,postpaid_submitted:100}).earned===900&&f.driverHomeStatsValues(null,{today_driver_fares:900}).bookings===null],
 ['unavailable offer blocked',!f.canAcceptClientOffer({status:'open',departure_at:at(1)},{status:'pending',available:false,fare_per_seat:500},now)],
 ['closed request offer blocked',!f.canAcceptClientOffer({status:'matched',departure_at:at(1)},{status:'pending',available:true,fare_per_seat:500},now)],
 ['payment due',f.paymentGroup(pay)==='due'],
 ['payment submitted',f.paymentGroup({...pay,remitted_at:at(0)})==='submitted'],
 ['payment verified',f.paymentGroup({...pay,remittance_verified_at:at(0)})==='settled'],
 ['void payment',f.paymentGroup({...pay,status:'void'})==='closed'],
 ['submitted amount excluded from due',f.remitAmounts({postpaid_due:800,postpaid_submitted:300,postpaid_committed:900}).due===500],
 ['fee limit remaining',f.remitAmounts({postpaid_committed:900}).remaining===100],
 ['blocked flag retained',f.remitAmounts({postpaid_blocked:true}).blocked],
 ['recovery pending',f.journalState(record,now)==='pending'],
 ['interrupted write becomes uncertain',f.journalState(record,now+36000)==='uncertain'],
 ['invalid journal rejected',f.journalState({at:now},now)==='none'],
 ['saved screen accepted',f.resumePageValid({role:'driver',savedAt:now},now)],
 ['stale screen rejected',!f.resumePageValid({role:'driver',savedAt:now-8*86400000},now)],
 ['invalid role rejected',!f.resumePageValid({role:'unknown',savedAt:now},now)],
 ['home includes active',f.homeInboxEligible(active,now)],
 ['home excludes completed',!f.homeInboxEligible(done,now)],
 ['home excludes expired',!f.homeInboxEligible(expired,now)],
 ['owner active filter',f.ownerBookingRows([active,done,waiting],'active',now).length===1],
 ['owner expired filter',f.ownerBookingBucket(expired,now)==='closed'],
 ['active chat poll minimum interval',f.commPollDelay('chat','active',false)===3000],
 ['active chat scheduler',script.includes('setInterval(pollComms,4000)')],
 ['chat failure backs off',f.commPollDelay('chat','active',true)===12000],
 ['history poll interval',f.inboxPollDelay('driverinbox','history',false)===24000],
 ['reconnect forced poll',f.pollDue('a',now,'a',8000,now,true)],
 ['ratings invalid rejected',f.reputationSummary({count:1,average:9}).rating===null],
 ['ratings valid formatted',f.reputationSummary({count:2,average:4.5}).rating==='4.5'],
 ['critical booking write guarded',f.criticalWritePath('/rest/v1/rpc/go_post_request_v17','POST',{})],
 ['payment status read not guarded',!f.criticalWritePath('/functions/v1/go-remit-checkout','POST',{action:'status'})]
 ];
 return cases.map(([name,passed])=>({name,passed:!!passed}));
}
async function runReadSmoke(html){
 const script=html.match(/<script>([\s\S]*)<\/script>/)?.[1];
 const names=['mapRideReads','readBrowseRide'];
 const funcs=names.map(n=>script.split('\n').find(s=>s.startsWith('async function '+n+'(')));
 const f=new Function(funcs.join('\n')+'\nreturn {'+names.join(',')+'}')();
 const cases=[];let active=0,peak=0;
 const ordered=await f.mapRideReads([1,2,3,4,5,6],3,async n=>{active++;peak=Math.max(peak,active);await Promise.resolve();active--;return n*2});
 cases.push(['parallel browse reads preserve order',String(ordered)==='2,4,6,8,10,12'],['browse concurrency bounded',peak===3]);
 let current=true,calls=0;
 const cancelled=await f.mapRideReads([1,2,3],1,async n=>{calls++;current=false;return n},()=>current);
 cases.push(['superseded browse stops scheduling reads',cancelled===null&&calls===1]);
 let failed=false;try{await f.mapRideReads([1,2],2,async()=>{throw Error('offline')})}catch{failed=true}
 cases.push(['failed browse read does not invent results',failed]);
 const readFor=(left,restricted=false,profiles=[{display_name:'Test'}])=>{const seen=[];return {seen,read:async name=>{seen.push(name);return name==='go_available_seats'?left:name==='go_trip_driver_info'?profiles:name==='go_trip_extra'?{restricted}:{count:1,average:5}}}};
 const ok=readFor(3),r=await f.readBrowseRide({id:'t'},2,ok.read,()=>true);cases.push(['eligible ride keeps actual seats and driver data',r?.left===3&&r.info.display_name==='Test'&&ok.seen.length===4]);
 const full=readFor(0);cases.push(['full ride skips remaining calls',await f.readBrowseRide({id:'t'},2,full.read,()=>true)===null&&full.seen.length===1]);
 const missing=readFor(null);cases.push(['missing seat data excluded',await f.readBrowseRide({id:'t'},2,missing.read,()=>true)===null]);
 const restricted=readFor(3,true);cases.push(['restricted driver excluded',await f.readBrowseRide({id:'t'},2,restricted.read,()=>true)===null&&!restricted.seen.includes('go_driver_rating')]);
 const noProfile=readFor(3,false,[]);cases.push(['missing driver profile excluded',await f.readBrowseRide({id:'t'},2,noProfile.read,()=>true)===null]);
 return cases.map(([name,passed])=>({name,passed:!!passed}));
}
const fs=require('node:fs');
(async()=>{const html=fs.readFileSync(require('node:path').join(__dirname,'..','beta.html'),'utf8');const results=runSmoke(html).concat(await runReadSmoke(html));for(const r of results)console.log((r.passed?'PASS ':'FAIL ')+r.name);console.log(results.filter(r=>r.passed).length+'/'+results.length+' passed');if(results.some(r=>!r.passed))process.exitCode=1})().catch(e=>{console.error(e);process.exitCode=1});

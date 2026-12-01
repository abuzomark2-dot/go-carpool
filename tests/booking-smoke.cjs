// GOph offline regression checks. No network, accounts, database writes or charges.
// Run from repository root: node tests/booking-smoke.cjs
function runSmoke(html) {
 const script=html.match(/<script>([\s\S]*)<\/script>/)?.[1];
 if(!script)throw Error('Application script not found');
 new Function(script);
 const names=['tripLocationPrefKey','autoTripLocationAllowed','passengerEtaTarget','passengerEtaFresh','passengerEtaHeadline','liveFixFresh','driverShareConsentValid','driverShareAllowed','smartDriverAction','smartDriverSteps','driverLockDecision','homeFeeState','tripSearchTime','rideModeCopy','rideModeHTML','trackingStage','tripIsDone','driverBucket','pendingExpired','passengerTripGroup','passengerReadyTrip','driverOngoing','driverReadyTrip','driverScheduleOverlap','bookingTotal','serviceFee','remitAmounts','paymentGroup','journalState','resumePageValid','homeInboxEligible','canAcceptClientOffer','normalizePHPhone','passengerContactRequired','driverPendingConfirmationCount','driverQuickConfirmEligible','noticeSyncPlan','driverHomeStatsValues','ownerBookingBucket','ownerBookingRows','commPollDelay','inboxPollDelay','pollDue','reputationSummary','criticalWritePath'];
 const lines=names.map(n=>{const line=script.split('\n').find(s=>s.startsWith('function '+n+'('));if(!line)throw Error('Missing '+n);return line});
 const constants=['const rideStages=','const criticalWrites='].map(n=>{const line=script.split('\n').find(s=>s.startsWith(n));if(!line)throw Error('Missing '+n);return line});
 const f=new Function(constants.concat(lines).join('\n')+'\nreturn {'+names.join(',')+'}')();
 const now=Date.UTC(2026,10,29,12),at=h=>new Date(now+h*3600000).toISOString();
 const trip={id:'a',status:'open',departure_at:at(1)}, active={status:'confirmed',ride_stage:'in_transit',trip},done={...active,ride_stage:'completed'},waiting={status:'pending',confirmation_deadline:at(1),trip},expired={...waiting,confirmation_deadline:at(-1)},request={status:'matched',booking_id:'b',departure_at:at(1)};
 const pay={fee_mode:'postpaid',status:'simulated_paid'},record={at:now,token:'test',state:'pending'};
 const mockSchedule={hidden:false},mockTitle={},mockHint={},mockButton={dataset:{},setAttribute(k,v){this[k]=v}},mockSubmit={},mockMode={value:'now'},mockDay={value:'2026-12-02'},mockTime={value:'12:00'};
 const mock={id:'postrequest',elements:{namedItem:k=>({ride_mode:mockMode,day:mockDay,time:mockTime})[k]},querySelector:k=>({'.schedule-fields':mockSchedule,'[data-ride-timing-title]':mockTitle,'[data-ride-timing-hint]':mockHint,'.ride-timing-switch':mockButton,'button[type="submit"]':mockSubmit})[k]};
 const syncLine=script.split('\n').find(s=>s.startsWith('function syncRideMode('));
 const sync=new Function('rideModeCopy','tripDate','syncBookingDate',syncLine+';return syncRideMode')(f.rideModeCopy,()=> '2026-12-02',()=>{});
 sync(mock);const nowState=mockSchedule.hidden&&mockDay.disabled&&mockTime.disabled&&!mockDay.required&&!mockTime.required&&mockButton.dataset.id==='later'&&mockSubmit.textContent==='Find drivers now';
 mockMode.value='later';sync(mock);const laterState=!mockSchedule.hidden&&!mockDay.disabled&&!mockTime.disabled&&mockDay.required&&mockTime.required&&mockButton.dataset.id==='now'&&mockSubmit.textContent==='Find drivers for later';
 mockMode.value='now';sync(mock);const backState=mockSchedule.hidden&&mockDay.disabled&&mockDay.value==='2026-12-02'&&mockTime.value==='12:00';
 mock.id='editrequestform';mockSubmit.textContent='Save changes';sync(mock);
 const searchLine=script.split('\n').find(s=>s.startsWith('function passengerSearchingCard('));
 const renderSearch=new Function('tripSearchTime','esc','passengerTripMenu','bookingListRoute','bookingListMeta','btn','clientOfferCard',searchLine+';return passengerSearchingCard')(f.tripSearchTime,String,()=>'<details>Trip details</details>',()=>'<div>Route</div>',()=>'<div>Ride now</div>',(l,a,id)=>'<button data-a="'+a+'" data-id="'+id+'">'+l+'</button>',()=>'<div>Past offer</div>');
 const sampleSearch=renderSearch({id:'request-1',ride_now:true,departure_at:new Date(Date.now()+600000).toISOString()},[]);
 const lockLine=script.split('\n').find(s=>s.startsWith('function driverLockHTML('));
 const lockHTML=new Function('homeFeeState','money','btn',lockLine+';return driverLockHTML')(f.homeFeeState,n=>'PHP '+Number(n).toFixed(2),(l,a,id)=>'<button data-a="'+a+'" data-id="'+id+'">'+l+'</button>');
 const lockBase={feeKnown:true,feeBlocked:true,due:1000,submitted:0,uncollected:0};
 const eta={target:'pickup',seconds:300,km:2,at:now-1000,gpsAt:at(0)};
 const cases=[
 ['location preferences isolated per account role and purpose',new Set([f.tripLocationPrefKey('u','driver','sharing'),f.tripLocationPrefKey('u','passenger','sharing'),f.tripLocationPrefKey('v','driver','sharing'),f.tripLocationPrefKey('u','passenger','eta')]).size===4],
 ['both confirmed roles can auto-share', ['driver','passenger'].every(role=>f.autoTripLocationAllowed(role,1,true,true,'granted',true))],
 ['no sharing without setup and granted permission',!f.autoTripLocationAllowed('passenger',1,true,true,'granted',false)&&!f.autoTripLocationAllowed('driver',1,true,true,'prompt',true)],
 ['no sharing outside active visible eligible trip',!f.autoTripLocationAllowed('passenger',4,true,true,'granted',true)&&!f.autoTripLocationAllowed('driver',1,false,true,'granted',true)&&!f.autoTripLocationAllowed('driver',1,true,false,'granted',true)],
 ['admin cannot auto-share',!f.autoTripLocationAllowed('admin',1,true,true,'granted',true)],
 ['pickup ETA before boarding',f.passengerEtaTarget(0)==='pickup'&&f.passengerEtaTarget(1)==='pickup'],
 ['destination ETA after boarding',f.passengerEtaTarget(3)==='dropoff'],
 ['no ETA at pickup or completion',f.passengerEtaTarget(2)===null&&f.passengerEtaTarget(4)===null],
 ['road ETA is fresh and stage-specific',f.passengerEtaFresh(eta,'pickup',now)&&!f.passengerEtaFresh(eta,'dropoff',now)],
 ['stale GPS and expired ETA rejected',!f.passengerEtaFresh({...eta,gpsAt:new Date(now-91000).toISOString()},'pickup',now)&&!f.passengerEtaFresh({...eta,at:now-91000},'pickup',now)],
 ['no fabricated or invalid road estimate',!f.passengerEtaFresh({...eta,seconds:NaN},'pickup',now)&&!f.passengerEtaFresh(null,'pickup',now)],
 ['arrived headline is explicit',f.passengerEtaHeadline(2)==='Driver has arrived'],
 ['fresh upload eligible for sharing status',f.liveFixFresh(now-15000,now)],
 ['stale or absent upload cannot be called live',!f.liveFixFresh(now-31000,now)&&!f.liveFixFresh(undefined,now)&&!f.liveFixFresh(now+1,now)],
 ['driver auto resume requires explicit consent',!f.driverShareAllowed('driver',1,true,true,'granted',false)],
 ['driver auto resume only with granted permission',!f.driverShareAllowed('driver',1,true,true,'prompt',true)&&!f.driverShareAllowed('driver',1,true,true,'denied',true)],
 ['driver auto resume only in visible trip',!f.driverShareAllowed('driver',1,true,false,'granted',true)],
 ['driver auto resume requires server eligibility',!f.driverShareAllowed('driver',1,false,true,'granted',true)],
 ['driver auto resume stops on completed trip',!f.driverShareAllowed('driver',4,true,true,'granted',true)],
 ['passenger never automatically starts by driver preference',!f.driverShareAllowed('passenger',1,true,true,'granted',true)],
 ['authorized visible active trip can resume',f.driverShareAllowed('driver',1,true,true,'granted',true)&&f.driverShareAllowed('driver',3,true,true,'granted',true)],
 ['consent expiry and future dates rejected',!f.driverShareConsentValid(now-86400000,now)&&!f.driverShareConsentValid(now+1,now)],
 ['recent consent accepted',f.driverShareConsentValid(now-1000,now)],
 ['invalid consent rejected',!f.driverShareConsentValid(null,now)&&!f.driverShareConsentValid('yes',now)],
 ['confirmed has one start navigation action',f.smartDriverAction(0).target==='startnav'],
 ['en route has boarding action',f.smartDriverAction(1).target==='boardnav'],
 ['waiting passenger has same boarding action',f.smartDriverAction(2).target==='boardnav'],
 ['on trip keeps verified completion',f.smartDriverAction(3).target==='completed'],
 ['completed has no next action',f.smartDriverAction(4)===null],
 ['start uses existing backend stage',String(f.smartDriverSteps('confirmed','startnav'))==='on_the_way'],
 ['boarding combines arrival and boarding sequentially',String(f.smartDriverSteps('on_the_way','boardnav'))==='arrived,in_transit'],
 ['boarding after waiting does not repeat arrival',String(f.smartDriverSteps('arrived','boardnav'))==='in_transit'],
 ['optional waiting step valid',String(f.smartDriverSteps('on_the_way','arrived'))==='arrived'],
 ['no boarding before starting pickup',f.smartDriverSteps('confirmed','boardnav').length===0],
 ['no restarting a trip',f.smartDriverSteps('in_transit','startnav').length===0],
 ['no repeating boarding after partial or full completion',f.smartDriverSteps('in_transit','boardnav').length===0&&f.smartDriverSteps('completed','boardnav').length===0],
 ['arrival cannot regress a trip',f.smartDriverSteps('in_transit','arrived').length===0],
 ['confirmed blocked balance locks home',f.driverLockDecision(lockBase,'unknown')==='locked'],
 ['verified settlement unlocks home',f.driverLockDecision({feeKnown:true,feeBlocked:false},'locked')==='clear'],
 ['failed read cannot unlock prior lock',f.driverLockDecision(null,'locked')==='locked'],
 ['unknown new account not falsely locked',f.driverLockDecision(null,'unknown')==='unknown'],
 ['lock shows server amount and provider cents',lockHTML({...lockBase,gateway:{configured:true}}).includes('PHP 1000.00')&&lockHTML({...lockBase,gateway:{configured:true}}).includes('pay|100000')],
 ['pending verification no new pay action',!lockHTML({...lockBase,due:0,submitted:1000,gateway:{configured:true}}).includes('data-a="homefeepay"')],
 ['open checkout resumes rather than creating',lockHTML({...lockBase,gateway:{state:'open',configured:true,checkout_url:'https://checkout.paymongo.com/test'}}).includes('data-id="resume"')&&!lockHTML({...lockBase,gateway:{state:'open',configured:true,checkout_url:'https://checkout.paymongo.com/test'}}).includes('pay|')],
 ['unknown gateway does not offer simulation',!lockHTML({...lockBase,gateway:null,pilot:true}).includes('data-a="homefeepay"')],
 ['pilot clearly labeled and scoped',lockHTML({...lockBase,gateway:{configured:false},pilot:true}).includes('pilot|100000')&&lockHTML({...lockBase,gateway:{configured:false},pilot:true}).includes('No real money moves')],
 ['existing rides support and account remain available', ['driverinbox','support','profile'].every(k=>lockHTML(lockBase).includes('data-id="'+k+'"'))],
 ['unknown balance no pay action',!lockHTML({...lockBase,feeKnown:false,gateway:{configured:true}}).includes('data-a="homefeepay"')],
 ['credit summary missing not verified',!f.driverHomeStatsValues([],null).feeKnown],
 ['search countdown uses actual departure',f.tripSearchTime(at(1),now)==='Search ends in 60 min'],
 ['countdown rounds remaining minutes up',f.tripSearchTime(new Date(now+1000).toISOString(),now)==='Search ends in 1 min'],
 ['elapsed deadline does not claim server cancellation',f.tripSearchTime(at(-1),now)==='Checking request status'],
 ['invalid deadline omitted',f.tripSearchTime('invalid',now)===''],
 ['single searching status and progress',sampleSearch.split('Finding drivers').length===2&&sampleSearch.includes('go-search-line')],
 ['search keeps edit and cancel actions',sampleSearch.includes('data-a="editrequest"')&&sampleSearch.includes('data-a="cancelrequest"')],
 ['search keeps trip details and real deadline',sampleSearch.includes('Trip details')&&sampleSearch.includes('data-search-end')],
 ['scheduled search has no ASAP deadline',!renderSearch({id:'r',ride_now:false,departure_at:at(1)},[]).includes('data-search-end')],
 ['past offers retained',renderSearch({id:'r',ride_now:false},[{}]).includes('Past offers (1)')],
 ['ride now default',f.rideModeCopy(undefined).mode==='now'&&f.rideModeCopy(undefined).target==='later'],
 ['schedule toggle returns to now',f.rideModeCopy('later').target==='now'],
 ['one departure toggle',f.rideModeHTML('now').split('data-a="ridemode"').length===2],
 ['now has explicit action',f.rideModeHTML('now').includes('Schedule later')&&f.rideModeHTML('now').includes('Ride now')],
 ['schedule is accessible',f.rideModeHTML('later').includes('aria-expanded="true"')],
 ['now disables date validation',nowState],
 ['schedule requires date and time',laterState],
 ['switch back preserves date and time',backState],
 ['edit submit stays save changes',mockSubmit.textContent==='Save changes'],
 ['beta fare: two seats, no fee',f.bookingTotal(2,1500,f.serviceFee(2,1500))===3000],
 ['beta fee: zero',f.serviceFee(3,123.45)===0],
 ['future 10% fee: decimal rounding',f.serviceFee(3,123.45,0.10)===37.04],
 ['zero-fee completed payment needs no remittance',f.paymentGroup({status:'simulated_paid',fee_mode:'postpaid',platform_fee:0})==='no_fee'],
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
const fs=require('node:fs');
const results=runSmoke(fs.readFileSync(require('node:path').join(__dirname,'..','beta.html'),'utf8'));
for(const r of results)console.log((r.passed?'PASS ':'FAIL ')+r.name);
console.log(results.filter(r=>r.passed).length+'/'+results.length+' passed');
if(results.some(r=>!r.passed))process.exitCode=1;

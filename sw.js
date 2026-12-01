self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));self.addEventListener('fetch',event=>{if(event.request.mode==='navigate'&&new URL(event.request.url).origin===self.location.origin)event.respondWith(fetch(event.request,{cache:'no-store'}).catch(()=>new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><h1>GO is offline</h1><p>Reconnect to the internet, then reopen GO.</p>',{headers:{'Content-Type':'text/html;charset=utf-8'},status:503})));});

/* Home-screen unread badge: device-local, no credentials or message bodies. */
const goBadgeCache='go-home-badge-v1',goBadgeKey=new URL('/__go_internal_badge_state__',self.location.origin).href;
const goNoticeId=x=>typeof x==='string'&&/^[0-9a-f-]{36}$/i.test(x);
function goBadgeReduce(prev,msg,now=Date.now()){
  if(msg.type==='clear'){if(prev?.owner&&msg.owner&&prev.owner!==msg.owner)return prev;return {owner:null,at:now,ids:[],seen:[],recent:[]}}
  if(msg.type==='sync'){
    if(!goNoticeId(msg.owner)||!Number.isFinite(msg.at)||!Array.isArray(msg.ids))return prev;
    if(prev?.at>msg.at)return prev;
    const same=prev?.owner===msg.owner,ids=[...new Set(msg.ids.filter(goNoticeId))].slice(0,100);
    const recent=same?(prev.recent||[]).filter(x=>x.at>=msg.at&&!ids.includes(x.id)):[];
    const next=[...new Set([...ids,...recent.map(x=>x.id)])].slice(0,100);
    const seen=[...new Set([...(same?prev.seen||[]:[]),...(same?prev.ids||[]:[]),...next])].slice(-500);
    return {owner:msg.owner,at:msg.at,ids:next,seen,recent};
  }
  if(!prev?.owner)return prev;
  if(msg.type==='read'&&prev.owner===msg.owner&&Array.isArray(msg.ids)){
    const read=new Set(msg.ids.filter(goNoticeId));
    return {...prev,at:Math.max(prev.at,Number(msg.at)||0),ids:prev.ids.filter(x=>!read.has(x)),seen:[...new Set([...prev.seen,...read])].slice(-500),recent:prev.recent.filter(x=>!read.has(x.id))};
  }
  if(msg.type==='push'&&goNoticeId(msg.id)&&!prev.seen.includes(msg.id)&&!prev.ids.includes(msg.id)){
    return {...prev,ids:[...prev.ids,msg.id].slice(-100),seen:[...prev.seen,msg.id].slice(-500),recent:[...prev.recent,{id:msg.id,at:now}].slice(-100)};
  }
  return prev;
}
let goBadgeQueue=Promise.resolve();
function goBadgeUpdate(msg){
  const work=goBadgeQueue.catch(()=>{}).then(async()=>{
    const cache=await caches.open(goBadgeCache),stored=await cache.match(goBadgeKey);
    let before=null;try{before=stored?await stored.json():null}catch{}
    const state=goBadgeReduce(before,msg);if(!state)return;
    if(state!==before)await cache.put(goBadgeKey,new Response(JSON.stringify(state),{headers:{'Content-Type':'application/json'}}));
    const count=state.ids.length;
    try{if(count&&typeof self.navigator.setAppBadge==='function')await self.navigator.setAppBadge(count);else if(!count&&typeof self.navigator.clearAppBadge==='function')await self.navigator.clearAppBadge()}catch{}
    if((msg.type==='clear'&&state!==before)||(msg.type==='read'&&state!==before)||(msg.type==='sync'&&state!==before&&msg.ids.length<100)){
      try{const active=new Set(state.ids),read=new Set(msg.type==='read'?msg.ids:[]);for(const n of await self.registration.getNotifications()){const id=n.data?.notice;if(msg.type==='clear'||(goNoticeId(id)&&(msg.type==='read'?read.has(id):!active.has(id)&&n.timestamp<msg.at)))n.close()}}catch{}
    }
  });goBadgeQueue=work.catch(()=>{});return goBadgeQueue;
}
self.addEventListener('message',event=>{
  const m=event.data,source=event.source;
  if(!m||m.channel!=='go-home-badge'||!source?.url)return;
  const u=new URL(source.url);if(u.origin!==self.location.origin||!['/beta.html','/go','/go/'].includes(u.pathname))return;
  if(!['sync','read','clear'].includes(m.type))return;
  event.waitUntil(goBadgeUpdate(m));
});

self.addEventListener('push',event=>{let data={};try{data=event.data?.json()||{}}catch{}const notice=typeof data.notice==='string'&&/^[0-9a-f-]{36}$/i.test(data.notice)?data.notice:'';event.waitUntil(Promise.all([self.registration.showNotification(String(data.title||'GO Carpool').slice(0,80),{body:'Open GO to view your update.',icon:'/go-icon.svg',badge:'/go-icon.svg',tag:notice?'go-'+notice:'go-alert',data:{notice},vibrate:[200,100,200]}),goBadgeUpdate({type:'push',id:notice})]))});
self.addEventListener('notificationclick',event=>{event.notification.close();const notice=event.notification.data?.notice||'',url=new URL('/beta.html',self.location.origin);if(/^[0-9a-f-]{36}$/i.test(notice))url.searchParams.set('notice',notice);event.waitUntil((async()=>{const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of list){if(new URL(client.url).origin===self.location.origin&&new URL(client.url).pathname==='/beta.html'){await client.navigate(url.href);return client.focus()}}return self.clients.openWindow(url.href)})())});
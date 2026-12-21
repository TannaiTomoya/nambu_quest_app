// Only opt-in push. Do not cache pages, intercept fetch or persist room identifiers.
self.addEventListener('push',event=>{
  let data;
  try { data=event.data.json(); } catch { return; }
  if(data?.kind!=='hirono-reunion' || ![24,2].includes(data.hours)) return;
  event.waitUntil(self.registration.showNotification('南部もぐり　再会のお知らせ',{
    body:'再会の約束が近づきました。「合宿のあと」で日時を確認しよう。',
    lang:'ja',icon:'/assets/icon-192.png'
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const url=new URL('/#aftercamp',self.location.origin).href;
    const pages=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const open=pages.find(page=>page.url===url);
    if(open) return open.focus();
    return self.clients.openWindow(url);
  })());
});

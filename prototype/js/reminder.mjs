const hour=3600000;
const stamp=new Intl.DateTimeFormat('ja-JP',{
  timeZone:'Asia/Tokyo',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'
});
const fallback='「通知付き予定」をカレンダーに取り込む方法もあります。';

export function reminderStatus(start,now,setting,key,device=globalThis){
  const remaining=start-now;
  const supported=device.isSecureContext && device.navigator?.serviceWorker && device.PushManager && device.Notification;
  const denied=supported && device.Notification.permission==='denied';
  if(setting){
    const warning=!supported || denied?'端末の通知設定が無効です。':'';
    return {mode:'stop',title:'今回の通知を停止',note:warning+'通知を登録済み。次回は'+stamp.format(setting.nextAt)+'（日本時間）です。'};
  }
  if(remaining<=2*hour) return {note:remaining<=0?'再会の時間です。':'開始まであと2時間以内です。今からの通知予約はありません。'};
  if(!supported) return {note:'このブラウザでは通知を使えません。iPhoneは参加前にホーム画面に追加し、そこから開いてください。'+fallback};
  if(denied) return {note:'端末の設定でこのサイトの通知を許可してください。'+fallback};
  if(!key) return {note:'現在プッシュ通知を登録できません。'+fallback};
  const when=remaining>24*hour?'開始24時間前と2時間前':'開始2時間前';
  return {mode:'enable',title:'この端末で通知を受け取る',note:when+'に今回の予定をお知らせします。通知先は今回限りで、ほかの人には見えません。'};
}

export async function subscribeDevice(key,device=globalThis){
  // Request permission directly from the user's click, before any registration or network wait.
  if(await device.Notification.requestPermission()!=='granted') return null;
  const sw=device.navigator.serviceWorker;
  await sw.register('/reunion-sw.js',{scope:'/'});
  const {pushManager}=await sw.ready;
  const applicationServerKey=Uint8Array.from(atob(key.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  // The browser's push channel can serve multiple independent rounds. Stopping
  // a reminder removes only that round's registration from the private room.
  const channel=await pushManager.getSubscription() ||
    await pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
  const {endpoint,keys:{auth,p256dh}}=channel.toJSON();
  return {endpoint,keys:{auth,p256dh}};
}

import { measure, maxAccuracy } from './geo.mjs';

// A fix exists in memory only while the view is visible. Never infer arrival from a saved stamp.
export function classifyFix(position, now=Date.now()){
  if(!position?.coords || !Number.isFinite(position.timestamp) || now-position.timestamp>30000 || position.timestamp>now+5000) return null;
  const reading=measure(position.coords);
  if(!reading) return null;
  const {latitude,longitude,accuracy}=position.coords;
  return {...reading, accuracy, point:accuracy<=maxAccuracy?[latitude,longitude]:null};
}

export function arrivalTrigger(){
  let here=-1;
  return fix=>{
    if(!fix?.point) return -1;
    if(here>=0 && fix.distances[here]-fix.accuracy>150) here=-1;
    if(!fix.arrived || fix.closest===here) return -1;
    here=fix.closest;
    return here;
  };
}

// One-shot APIs cannot be cancelled, so invalidate callbacks on stop or navigation.
export function locationSession({geo, onReading, onEnd, onFailure, onPause, onStart, visible}){
  let watch, generation=0;
  function stop(){
    generation++;
    if(watch!==undefined) geo.clearWatch(watch);
    watch=undefined;
    onEnd();
  }
  function start(continuous){
    stop();
    const request=generation;
    const active=()=>request===generation && visible();
    function fail(error){
      if(!active()) return;
      // MOVING: a temporary POSITION_UNAVAILABLE does not revoke the ongoing watch.
      if(continuous && error?.code===2){onPause?.();return;}
      stop();
      onFailure(error?.code);
    }
    function accept(position){
      if(!active()) return;
      const fix=classifyFix(position);
      if(!fix) return fail({code:2});
      if(!continuous) stop();
      onReading(fix);
    }
    const options={maximumAge:0, enableHighAccuracy:true, timeout:16000};
    try{
      if(!visible()) return;
      onStart?.(continuous);
      if(continuous){
        const id=geo.watchPosition(accept,fail,options);
        if(request===generation) watch=id;
        else geo.clearWatch(id);
      }
      else geo.getCurrentPosition(accept,fail,options);
    }catch{ fail(); }
  }
  return {start,stop};
}

import type {Surface} from './types.js';
interface OrientationSource {
  DeviceOrientationEvent?: {requestPermission?:()=>Promise<string>};
  addEventListener(event:'deviceorientation',fn:(e:DeviceOrientationEvent)=>void):void;
  removeEventListener(event:'deviceorientation',fn:(e:DeviceOrientationEvent)=>void):void;
}
// Device axes rotate with the phone. The normal of the display projected
// onto gravity distinguishes looking down from aiming at an upright wall.
export function surfaceMode(beta:number,gamma:number,previous:Surface=null):Surface{
  if(!Number.isFinite(beta)||!Number.isFinite(gamma))return previous;
  const rad=Math.PI/180;
  const upright=Math.abs(Math.cos(beta*rad)*Math.cos(gamma*rad));
  return upright<.56?'sky':upright>.78?'ball':previous;
}
export function tiltFilter(){
  let last:Surface=null,candidate:Surface=null,since=0;
  return (beta:number,gamma:number,now:number)=>{
    const value=surfaceMode(beta,gamma,last);
    if(value!==candidate){candidate=value;since=now}
    if(value&&(!last||now-since>=260))last=value;
    return last;
  };
}

export function tiltSensor(env:OrientationSource){
  let enabled=false,reading:[number,number]|null=null,filter=tiltFilter(),requested=false,denied=false;
  const needsPermission=typeof env.DeviceOrientationEvent?.requestPermission==='function';
  function onTilt(e:DeviceOrientationEvent){
    if(e.beta===null||e.gamma===null||!Number.isFinite(e.beta)||!Number.isFinite(e.gamma))return;
    reading=[e.beta,e.gamma];
    filter(...reading,performance.now());
  }
  function listen(){
    if(enabled)return;
    enabled=true;filter=tiltFilter();reading=null;
    env.addEventListener('deviceorientation',onTilt);
  }
  return {
    start(){if(!needsPermission||requested)listen()},
    async allow(){
      if(needsPermission&&!requested){
        try{
          requested=await env.DeviceOrientationEvent?.requestPermission?.()==='granted';
        }catch{requested=false}
        denied=!requested;
        if(denied)return false;
      }
      return true;
    },
    stop(){env.removeEventListener('deviceorientation',onTilt);enabled=false;reading=null},
    get value(){return reading?filter(...reading,performance.now()):null},
    get denied(){return denied},
    get needsTap(){return needsPermission&&!requested}
  };
}

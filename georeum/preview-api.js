"use strict";
// GitHub Pages experience only. No network calls or real accounts.
const PreviewAPI = (() => {
 const KEY = "georeum.preview.v1.db";
 const now = () => new Date().toISOString();
 const stamp = n => new Date(Date.now()-n*86400000).toISOString();
 const kinds = ["cheer","been_there","learned"];
 function init(){
  return {next:100, users:[
   {id:1,username:"forest_walk",created_at:stamp(7)},
   {id:2,username:"daily_writer",created_at:stamp(7)}
  ],journeys:[
   {id:11,owner_id:1,title:"매일 조금씩 걷기",description:"결과보다 오늘의 작은 발걸음을 기록합니다.",visibility:"public",created_at:stamp(7),updated_at:stamp(1)},
   {id:12,owner_id:2,title:"첫 소설을 완성하기까지",description:"글을 쓰며 실패하고 배우는 과정을 기록합니다.",visibility:"public",created_at:stamp(5),updated_at:stamp(0)}
  ],entries:[
   {id:21,journey_id:11,body:"첫날. 가까운 산책길을 천천히 걸었다. 생각보다 공기가 좋았다.",created_at:stamp(5)},
   {id:22,journey_id:11,body:"오늘은 귀찮았지만 10분만 걸었다. 그것으로 충분하다.",created_at:stamp(1)},
   {id:23,journey_id:12,body:"첫 문장을 세 번 지웠다. 오늘은 한 문단만 남겼다.",created_at:stamp(.06)}
  ],companions:[],reactions:[],sessions:{}};
 }
 function load(){let raw=localStorage.getItem(KEY);const d=raw?JSON.parse(raw):init();
  if(!d.social){
   d.social=true;
   d.users.push({id:-1,username:"slow_chords",created_at:stamp(12)},{id:-2,username:"paper.palette",created_at:stamp(9)});
   for(const [id,title,description] of [[-1,"기타로 첫 곡 연주하기","하루 15분씩, 손에 익을 때까지."],[-2,"물감으로 계절 담기","일요일마다 한 가지 색을 관찰해요."]]){
    d.journeys.push({id,owner_id:id,title,description,visibility:"public",created_at:stamp(8),updated_at:stamp(id===-1?.15:.35)})
   }
   for(const [id,journey_id,days,body,next] of [
    [-1,-1,6,"코드를 바꿀 때마다 오른손까지 멈춘다. 오늘은 줄을 누르지 않고 리듬만 쳐봤다.","두 코드만 번갈아 잡기"],
    [-2,-2,4,"숲을 그리려고 초록 하나만 챙겼는데, 막상 가보니 온통 다른 색이었다.","노랑과 파랑으로 직접 섞어 보기"],
    [-3,-2,.35,"이번엔 초록 물감을 빼고 시작했다. 노란색을 한 방울 더 넣으니 드디어 햇빛이 든 잎처럼 보인다.","그늘진 곳의 색도 찾아보기"],
    [-4,-1,.15,"박자를 절반으로 낮추니 처음으로 두 마디를 끊지 않고 쳤다. 아직 손끝이 얼얼하다.","같은 속도로 네 마디 이어 보기"]
   ])d.entries.push({id,journey_id,body,next,created_at:stamp(days)});
   for(const e of d.entries){
    if(e.id===21)e.next="바쁜 날에도 10분만 나가 보기";
    if(e.id===22)e.next="조금 더 일찍 나가서 숲길 걷기";
    if(e.id===23)e.next="첫 문장은 그대로 두고 두 번째 문단 쓰기";
   }
   if(d.journeys.some(j=>j.id===11))d.entries.push({id:-5,journey_id:11,body:"알람을 딱 한 번만 미루고 나왔다. 어제는 발만 보며 걸었는데 오늘은 빛이 나뭇잎 사이로 들어오는 걸 한참 봤다.",next:"이어폰 없이 같은 길 걸어 보기",created_at:stamp(.01)});
   save(d)
  }
  if(!d.chapters){
   d.chapters=true;
   const first=d.entries.find(e=>e.id===23);
   if(first){
    const date=n=>new Date(Date.parse(first.created_at)-n*86400000).toISOString();
    d.entries.splice(d.entries.indexOf(first),0,
     {id:-6,journey_id:12,created_at:date(4),body:"한 사람과 절교한 날, 이상하게 날씨가 좋았던 기억으로 소설을 시작해 보려고 한다.",next:"카페에서 헤어지는 장면 쓰기"},
     {id:-7,journey_id:12,created_at:date(2),body:"두 사람이 왜 싸웠는지 설명하다 보니 한 페이지가 다 찼다. 인물은 아직 카페 의자에서 일어나지도 못했다.",next:"이유를 빼고 마지막 대사부터 시작하기"});
   }
   const stages={21:"시작",22:"막힘",23:"다시 시도","-1":"막힘","-2":"시작","-3":"발견","-4":"다시 시도","-5":"발견","-6":"시작","-7":"막힘"};
   for(const e of d.entries)if(stages[e.id])e.stage=stages[e.id];
   save(d)
  }
  return d}
 function save(d){localStorage.setItem(KEY,JSON.stringify(d))}
 function fail(status,code){throw new ApiError(status,code,ERROR_TEXT[code]||"요청을 처리할 수 없어요.")}
 const cleanUser=u=>({id:u.id,username:u.username,created_at:u.created_at});
 async function derive(pass,salt){
   const enc=new TextEncoder(), k=await crypto.subtle.importKey("raw",enc.encode(pass),"PBKDF2",false,["deriveBits"]);
   const b=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:enc.encode(salt),iterations:100000},k,256);
   return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
 }
 async function request(method,path,body,token){
  let d=load(), u=d.users.find(x=>x.id===d.sessions[token]), uid=u?.id;
  const url=new URL(path,"https://preview.invalid"), p=url.pathname, q=url.searchParams, b=body||{};
  const requireUser=()=>{if(!u)fail(401,"unauthorized")};
  const visible=j=>j.visibility==="public"||j.owner_id===uid;
  const owner=j=>{requireUser();if(j.owner_id!==uid)fail(403,"forbidden")};
  const accompanies=j=>d.companions.some(c=>c.journey_id===j.id&&c.user_id===uid);
  const journey=j=>({...j,owner:cleanUser(d.users.find(x=>x.id===j.owner_id)),entry_count:d.entries.filter(e=>e.journey_id===j.id).length,companion_count:d.companions.filter(c=>c.journey_id===j.id).length,is_owner:j.owner_id===uid,is_accompanying:accompanies(j)});
  const entry=e=>{
   const j=d.journeys.find(x=>x.id===e.journey_id);
   const out={...e,saved:(e.saves||[]).includes(uid),my_reaction:d.reactions.find(r=>r.entry_id===e.id&&r.user_id===uid)?.kind||null};
   delete out.saves; if(j.owner_id===uid)out.reaction_counts=Object.fromEntries(kinds.map(k=>[k,d.reactions.filter(r=>r.entry_id===e.id&&r.kind===k).length]));
   return out;
  };
  const page=a=>a.slice(Math.max(0,Number(q.get("offset"))||0),Math.max(0,Number(q.get("offset"))||0)+Math.min(100,Number(q.get("limit"))||50));
  const changed=x=>{save(d);return x};
  const check=(value,max,required=true)=>{if(typeof value!=="string"||value.trim().length>max||(required&&!value.trim()))fail(400,"invalid_field");return value.trim()};
  if(p==="/api/auth/guest"&&method==="POST"){
    let guest=d.users.find(x=>x.guest);
    if(!guest){guest={id:d.next++,username:"guest_"+d.next,created_at:now(),guest:true};d.users.push(guest)}
    const t=crypto.randomUUID();d.sessions[t]=guest.id;return changed({token:t,user:cleanUser(guest)});
  }
  if(p==="/api/auth/signup"&&method==="POST"){
    const name=b.username||"",pass=b.password||"";
    if(!/^[a-zA-Z0-9_]{3,32}$/.test(name))fail(400,"invalid_username");
    if(typeof pass!=="string"||pass.length<8||pass.length>128)fail(400,"invalid_password");
    if(d.users.some(x=>x.username.toLowerCase()===name.toLowerCase()))fail(409,"username_taken");
    const salt=crypto.randomUUID(),hash=await derive(pass,salt);
    const created={id:d.next++,username:name,created_at:now(),salt,hash};d.users.push(created);
    return changed({user:cleanUser(created)});
  }
  if(p==="/api/auth/login"&&method==="POST"){
    const match=d.users.find(x=>x.username.toLowerCase()===(b.username||"").toLowerCase()&&x.hash);
    if(!match||await derive(b.password||"",match.salt)!==match.hash)fail(401,"invalid_credentials");
    const t=crypto.randomUUID();d.sessions[t]=match.id;return changed({token:t,user:cleanUser(match)});
  }
  if(p==="/api/auth/logout"&&method==="POST"){delete d.sessions[token];return changed({ok:true})}
  if(p==="/api/me"){requireUser();return {user:cleanUser(u)}}
  if(p==="/api/journeys"&&method==="GET"){
    const scope=q.get("scope")||"visible";
    const rows=d.journeys.filter(j=>visible(j)&&({mine:j.owner_id===uid,public:j.visibility==="public",accompanying:accompanies(j),visible:true}[scope]));
    return {journeys:page(rows.sort((a,b)=>b.updated_at.localeCompare(a.updated_at)).map(journey)),scope};
  }
  if(p==="/api/journeys"&&method==="POST"){
    requireUser();const j={id:d.next++,owner_id:uid,title:check(b.title,100),description:check(b.description||"",2000,false),visibility:b.visibility==="public"?"public":"private",created_at:now(),updated_at:now()};d.journeys.push(j);return changed({journey:journey(j)});
  }
  if(p==="/api/stream"&&method==="GET"){
    requireUser();
    return {journeys:d.journeys.filter(visible).map(journey),entries:d.entries.filter(e=>d.journeys.some(j=>j.id===e.journey_id&&visible(j))).map(entry)}
  }
  if(p==="/api/feed"&&method==="GET"){
    requireUser();const items=d.entries.filter(e=>{const j=d.journeys.find(x=>x.id===e.journey_id);return j&&visible(j)&&accompanies(j)&&j.owner_id!==uid}).sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id-a.id).map(e=>({entry:entry(e),journey:journey(d.journeys.find(j=>j.id===e.journey_id))}));return {items:page(items)};
  }
  let m=p.match(/^\/api\/journeys\/(-?\d+)(?:\/(entries|companions))?$/);
  if(m){
    const id=Number(m[1]),j=d.journeys.find(x=>x.id===id),sub=m[2];
    if(sub==="companions"&&method==="DELETE"){requireUser();d.companions=d.companions.filter(c=>!(c.journey_id===id&&c.user_id===uid));return changed({journey_id:id,is_accompanying:false})}
    if(!j||!visible(j))fail(404,"journey_not_found");
    if(!sub&&method==="GET")return {journey:journey(j)};
    if(!sub&&method==="PATCH"){owner(j);if("title"in b)j.title=check(b.title,100);if("description"in b)j.description=check(b.description,2000,false);if("visibility"in b)j.visibility=b.visibility==="public"?"public":"private";j.updated_at=now();return changed({journey:journey(j)})}
    if(!sub&&method==="DELETE"){owner(j);const ids=d.entries.filter(e=>e.journey_id===id).map(e=>e.id);d.journeys=d.journeys.filter(x=>x.id!==id);d.entries=d.entries.filter(e=>e.journey_id!==id);d.companions=d.companions.filter(c=>c.journey_id!==id);d.reactions=d.reactions.filter(r=>!ids.includes(r.entry_id));return changed({ok:true,deleted_id:id})}
    if(sub==="entries"&&method==="GET")return {journey_id:id,entries:d.entries.filter(e=>e.journey_id===id).map(entry)};
    if(sub==="entries"&&method==="POST"){owner(j);const e={id:d.next++,journey_id:id,stage:check(b.stage||"",20,false),photos:Array.isArray(b.photos)?b.photos.slice(0,5).map(v=>check(v,50)):[],next:check(b.next||"",200,false),body:check(b.body||"",5000,!b.photos?.length),created_at:now()};d.entries.push(e);j.updated_at=now();return changed({entry:entry(e)})}
    if(sub==="companions"&&method==="POST"){requireUser();if(j.owner_id===uid)fail(400,"cannot_accompany_own");if(!accompanies(j))d.companions.push({journey_id:id,user_id:uid});return changed({journey:journey(j)})}
  }
  m=p.match(/^\/api\/entries\/(-?\d+)\/(comments|save)$/);
  if(m){
    requireUser();
    const e=d.entries.find(x=>x.id===Number(m[1]));
    if(!e||!d.journeys.some(j=>j.id===e.journey_id&&visible(j)))fail(404,"entry_not_found");
    if(m[2]==="comments"&&method==="POST"){
      (e.comments??=[]).push({author:u.username,text:check(b.text,500),created_at:now()});
    }else if(m[2]==="save"){
      e.saves=(e.saves||[]).filter(x=>x!==uid);
      if(method==="PUT")e.saves.push(uid);
    }else fail(400,"invalid_field");
    return changed({entry:entry(e)})
  }
  m=p.match(/^\/api\/entries\/(-?\d+)\/reaction$/);
  if(m){requireUser();const id=Number(m[1]),e=d.entries.find(x=>x.id===id),j=e&&d.journeys.find(x=>x.id===e.journey_id);if(!j||!visible(j))fail(404,"entry_not_found");if(j.owner_id===uid)fail(400,"cannot_react_own");d.reactions=d.reactions.filter(r=>!(r.entry_id===id&&r.user_id===uid));if(method==="PUT"){if(!kinds.includes(b.kind))fail(400,"invalid_field");d.reactions.push({entry_id:id,user_id:uid,kind:b.kind})}return changed({entry_id:id,my_reaction:method==="PUT"?b.kind:null})}
  fail(404,"not_found");
 }
 return {request};
})();

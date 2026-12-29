"use strict";
const link=(href,label,cls="")=>h("a",{href,class:cls},label);
const div=(cls,...nodes)=>h("div",{class:cls},...nodes);
const button=(label,onclick,cls="plain")=>h("button",{class:cls,type:"button",onclick},label);
const icons={
 home:"M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
 explore:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16 8l-3 5-5 3 3-5Z",
 add:"M5 12h14M12 5v14",
 saved:"M6 3h12v18l-6-4-6 4Z",
 mine:"M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0",
 comment:"M21 11a9 8 0 0 1-12 7.5L3 21l1.5-5.5A9 8 0 1 1 21 11Z",
 photo:"M3 4h18v16H3ZM3 17l5-5 4 4 4-5 5 6M10 9a1 1 0 1 1-2 0 1 1 0 1 1 2 0"
};
function icon(key){
 const el=h("span",{class:"ico","aria-hidden":true});
 el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[key]+'"/></svg>';
 return el
}
function navigation(path,on){
 const dock=document.getElementById("dock");
 dock.hidden=!on;
 document.querySelector(".preview-notice").hidden=on;
 if(!on)return;
 dock.replaceChildren(...[["/","home","홈"],["/explore","explore","탐색"],["/write","add","기록"],["/saved","saved","저장"],["/mine","mine","내 여정"]].map(([url,key,name])=>link("#"+url,[icon(key),name],key+(path===url?" active":""))));
 document.getElementById("me-name").textContent="체험판 · 이 브라우저에만 저장";
}
const samples={
 "-6":"1497366754035-f200968a6e72",
 "-5":"1441974231531-c6227db76b6e",21:"1470770841072-f978cf4d019e",22:"1473448912268-2022ce9509d8",
 23:"1455390582262-044cdead277a","-4":"1511379938547-c1f69419868d","-1":"1493225457124-a3eb161ffa5f",
 "-3":"1513364776144-60967b0f800f","-2":"1466692476868-aef1dfb1e735"
};
const stock=id=>"https://images.unsplash.com/photo-"+id+"?w=900&q=80";
function photoStore(mode,fn){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open("georeum.photos",1);
  req.onupgradeneeded=()=>req.result.createObjectStore("photos");
  req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result, tx=db.transaction("photos",mode);
   const result=fn(tx.objectStore("photos"));
   tx.oncomplete=()=>resolve(result?.result);
   tx.onabort=()=>reject(tx.error);
   db.close()
  }
 })
}
const removePhotos=keys=>photoStore("readwrite",s=>keys.forEach(k=>s.delete(k)));
const urls=new Map();
window.addEventListener("hashchange",()=>{urls.forEach(v=>URL.revokeObjectURL(v));urls.clear()});
function picture(e,alt,i=0){
 const img=h("img",{loading:"lazy",alt,referrerpolicy:"no-referrer"});
 const key=e.photos?.[i];
 if(key){
  photoStore("readonly",s=>s.get(key)).then(blob=>{
   if(!blob||!img.isConnected)return;
   if(!urls.has(key))urls.set(key,URL.createObjectURL(blob));
   img.src=urls.get(key)
  }).catch(()=>img.alt="사진을 불러올 수 없어요")
 }else if(samples[e.id]){
  img.src=stock(samples[e.id]);
  img.onerror=()=>{img.onerror=()=>img.remove();img.src="https://images.unsplash.com/photo-"+samples[e.id]+"?auto=format&fit=crop&w=1000&q=82"}
 }else return null;
 return img
}
function gallery(e,j){
 const first=picture(e,j.title);
 if(!first)return null;
 const count=e.photos?.length||1;
 const rail=div("rail",first);
 const box=div("gallery",rail);
 if(count>1){
  for(let i=1;i<count;i++)rail.append(picture(e,j.title+" "+(i+1),i));
  const num=div("num","1 / "+count);
  rail.onscroll=()=>num.textContent=(Math.round(rail.scrollLeft/rail.clientWidth)+1)+" / "+count;
  for(const n of [-1,1])box.append(button(n<0?"‹":"›",()=>rail.scrollBy({left:n*rail.clientWidth,behavior:"smooth"}),n<0?"prev":"next"));
  box.append(num)
 }
 return box
}
function follow(j){
 const b=button("",()=>withBusy(b,async()=>{
  try{
   await api(j.is_accompanying?"DELETE":"POST","/api/journeys/"+j.id+"/companions");
   j.is_accompanying=!j.is_accompanying;
   document.querySelectorAll('[data-follow="'+j.id+'"]').forEach(render);
   if(parseHash().path==="/feed"&&!j.is_accompanying)await stream("/feed")
  }catch(e){toast(e.message)}
 }),"follow");
 function render(el){el.textContent=j.is_accompanying?"동행 중":"＋ 동행";el.setAttribute("aria-pressed",String(j.is_accompanying))}
 b.dataset.follow=j.id;render(b);return b
}
function post(j,e,list,i){
 const path="#/j/"+j.id, user=j.owner.username;
 const saved=button([],()=>withBusy(saved,async()=>{
  try{e.saved=(await api(e.saved?"DELETE":"PUT","/api/entries/"+e.id+"/save")).entry.saved;
   drawSave();if(!e.saved&&parseHash().path==="/saved")await stream("/saved")
  }catch(err){toast(err.message)}
 }),"plain row");
 function drawSave(){saved.replaceChildren(icon("saved"),e.saved?"저장됨":"저장");saved.setAttribute("aria-pressed",String(e.saved))}
 drawSave();
 const comments=div("comments"),input=h("input",{type:"text",placeholder:"이 걸음에 댓글 남기기",required:true,maxlength:500});
 const submit=h("button",{class:"btn"},"게시");
 const form=h("form",{class:"row",onsubmit:event=>{
  event.preventDefault();
  withBusy(submit,async()=>{
   try{e.comments=(await api("POST","/api/entries/"+e.id+"/comments",{text:input.value})).entry.comments;input.value="";drawComments()}
   catch(err){toast(err.message)}
  })
 }},input,submit);
 const toggle=button([],()=>{comments.hidden=!comments.hidden;if(!comments.hidden)input.focus()},"plain row");
 function drawComments(){
  toggle.replaceChildren(icon("comment"),"댓글 "+(e.comments?.length||""));
  comments.replaceChildren(...(e.comments||[]).map(c=>h("p",{},h("b",{},c.author+" "),c.text)),form)
 }
 comments.hidden=true;drawComments();
 const prev=list[i-1],after=list[i+1];
 return h("article",{class:"post",id:"entry"+e.id},
  div("row author",div("avatar tone"+Math.abs(j.id%4),user[0].toUpperCase()),
   div("grow",h("b",{},user),div("small",relTime(e.created_at)," · ",j.is_owner?(j.visibility==="public"?"공개":"비공개"):(j.id<100?"예시 여정":"공개"))),
   j.is_owner?link("#/write?id="+j.id,"＋ 이어 쓰기","follow"):follow(j)),
  div("media",gallery(e,j),e.stage?div("stage",e.stage):null),
  list.length>1?button([div("row",h("b",{},"▷  과정 몰아보기"),h("span",{},list.length+"걸음  ›")),div("track",list.map((x,n)=>div(n<=i?"past":"")))],()=>openReader([{j,list}]),"play"):null,
  div("inside",div("row",link(path,j.title,"grow title"),h("strong",{class:"step"},(i+1)+"번째 걸음")),
   prev?.next?div("prior","지난 계획 · "+prev.next):null,
   e.body?h("p",{class:"body"},e.body):null,
   e.next?div("plan",h("b",{},"다음엔 "),e.next):null,
   div("row history",prev?link(path+"?entry="+prev.id,"‹ 이전 걸음"):null,link(path,"전체 과정 "+list.length),after?link(path+"?entry="+after.id,"다음 걸음 ›"):null),
   reactionBar(e),div("row tools",toggle,saved),comments))
}
async function stream(path){
 const {journeys,entries}=await api("GET","/api/stream");
 const byId=new Map(journeys.map(j=>[j.id,j]));
 const groups=new Map(journeys.map(j=>[j.id,entries.filter(e=>e.journey_id===j.id)]));
 entries.sort((a,b)=>b.created_at.localeCompare(a.created_at));
 const out=div("posts");
 const show=rows=>{
  out.replaceChildren();
  let index=0;
  function more(){
   for(const e of rows.slice(index,index+10)){
    const list=groups.get(e.journey_id);
    out.append(post(byId.get(e.journey_id),e,list,list.indexOf(e)))
   }
   index+=10;
   if(index<rows.length)out.append(button("더 보기",ev=>{ev.currentTarget.remove();more()},"btn secondary block"))
  }
  more();
  if(!rows.length)out.append(div("empty",path==="/feed"?"동행한 여정의 새 기록이 여기에 모여요.":path==="/saved"?"다시 보고 싶은 걸음을 저장해 보세요.":"아직 기록이 없어요.",h("br"),link("#/explore","여정 둘러보기")))
 };
 function tile(j){
  const e=groups.get(j.id).at(-1);
  return link("#/j/"+j.id,[e&&picture(e,j.title)||div("cover",j.title[0]),div("tiletext",h("b",{},j.title),div("small",j.entry_count+"걸음 · "+(j.is_owner?(j.visibility==="private"?"비공개":"공개"):j.owner.username)))],"tile")
 }
 if(path==="/mine"||path==="/explore"){
  const mine=path==="/mine";
  const search=h("input",{type:"text",placeholder:"여정 이름, 작성자, 기록 검색"});
  function filter(){
   const q=search.value.trim().toLowerCase();
   const rows=journeys.filter(j=>(mine?j.is_owner:j.visibility==="public")&&[j.title,j.owner.username,j.description,...groups.get(j.id).flatMap(e=>[e.body,e.stage,e.next])].join(" ").toLowerCase().includes(q));
   out.replaceChildren(div("grid",rows.map(tile)));
   if(!rows.length)out.append(div("empty",mine&&!q?"첫 여정을 시작해 보세요.":"일치하는 여정이 없어요."))
  }
  search.oninput=filter;filter();
  mount(h("h1",{class:"section-title"},mine?"@"+state.user.username:"탐색"),mine?link("#/new","＋ 새 여정","btn block"):null,search,out);return
 }
 const saved=path==="/saved",following=path==="/feed";
 if(saved){show(entries.filter(e=>e.saved));mount(h("h1",{class:"section-title"},"저장한 걸음"),out);return}
 const rows=entries.filter(e=>!following||byId.get(e.journey_id).is_accompanying);
 const latest=rows.filter(e=>groups.get(e.journey_id).at(-1)===e);
 const series=latest.map(e=>({j:byId.get(e.journey_id),list:groups.get(e.journey_id)})).filter(x=>x.list.length>1);
 const filters=chapterChoices(["최신","모든 기록",...stages.filter(stage=>rows.some(e=>e.stage===stage))],name=>{
  show(name==="최신"?latest:name==="모든 기록"?rows:rows.filter(e=>e.stage===name))
 });
 show(latest);
 mount(div("row tabs2",link("#/","전체",following?"":"current"),link("#/feed","동행 중",following?"current":""),link("#/write",[icon("photo"),"기록하기"],"row quick")),
  series.length?storyShelf(series):null,rows.length?filters:null,out)
}
async function compress(file){
 const bitmap=await createImageBitmap(file);
 try{
  const ratio=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(),"image/jpeg",.86))
 }finally{bitmap.close()}
}
async function writeScreen(id){
 const {journeys,entries}=await api("GET","/api/stream");
 const mine=journeys.filter(j=>j.is_owner);
 const select=h("select",{},mine.map(j=>h("option",{value:j.id,selected:String(j.id)===id},j.title+" · "+(j.visibility==="private"?"비공개":"공개"))),h("option",{value:""},"＋ 새 여정 시작"));
 const title=h("input",{type:"text",maxlength:100,placeholder:"예) 첫 소설 쓰기"});
 const privacy=h("select",{},h("option",{value:"private"},"비공개 · 나만 보기"),h("option",{value:"public"},"공개 · 이 브라우저의 다른 계정에도 표시"));
 const fields=div("fields",title,privacy);
 const last=div("plan");
 select.onchange=()=>{
  fields.hidden=!!select.value;
  const prev=entries.filter(e=>e.journey_id===Number(select.value)).at(-1);
  last.hidden=!prev;last.textContent=prev?"지난 걸음 · "+(prev.next||prev.body.slice(0,100)||"사진을 남겼어요"):""
 };
 select.onchange();
 const body=h("textarea",{maxlength:5000,placeholder:"오늘 무엇을 해봤나요? 막혔던 순간도 좋아요."});
 let stage="";
 const choices=chapterChoices(["자유 기록",...stages],name=>{
  stage=name==="자유 기록"?"":name;
  body.placeholder=({"막힘":"어디에서 막혔나요? 시도해 본 방법도 남겨 보세요.","다시 시도":"지난번과 다르게 해 본 건 무엇인가요?","발견":"해보기 전에는 몰랐던 것이 있나요?","시작":"무엇을 시작하나요? 첫 시도를 남겨 보세요.","마무리":"처음과 비교해 무엇이 달라졌나요?"})[stage]||"오늘 어떤 시도를 했나요?"
 });
 const next=h("input",{type:"text",maxlength:200,placeholder:"다음에 해볼 일 (선택)"});
 const picker=h("input",{type:"file",accept:"image/*",multiple:true,hidden:true});
 const add=button([icon("photo"),"사진 추가"],()=>picker.click(),"btn secondary row");
 const previews=div("thumbs"),photos=[],err=div("form-error");
 const send=h("button",{class:"btn"},"피드에 기록하기");
 function redraw(){
  previews.replaceChildren(...photos.map(p=>button([h("img",{src:urls.get(p.key),alt:"사진 삭제"}),"×"],()=>{
   URL.revokeObjectURL(urls.get(p.key));urls.delete(p.key);photos.splice(photos.indexOf(p),1);redraw()
  },"thumb")));
  add.disabled=photos.length>=5
 }
 picker.onchange=async()=>{
  send.disabled=add.disabled=true;err.textContent="";
  try{
   for(const file of Array.from(picker.files)){
    if(photos.length===5){err.textContent="사진은 최대 5장까지 올릴 수 있어요.";break}
    const blob=await compress(file),key=crypto.randomUUID();
    photos.push({blob,key});urls.set(key,URL.createObjectURL(blob))
   }
  }catch{err.textContent="사진을 읽지 못했어요. JPG 또는 PNG로 다시 시도해 주세요."}
  finally{picker.value="";send.disabled=false;redraw()}
 };
 const form=h("form",{onsubmit:ev=>{
  ev.preventDefault();
  if(!select.value&&!title.value.trim()){err.textContent="여정 이름을 적어 주세요.";return}
  if(!body.value.trim()&&!photos.length){err.textContent="사진이나 글을 남겨 주세요.";return}
  withBusy(send,async()=>{
   const keys=photos.map(p=>p.key);
   const data={stage,body:body.value,next:next.value,photos:keys};
   let target=select.value,created=false;
   const controls=[...form.querySelectorAll("input,textarea,button,select")];controls.forEach(c=>c.disabled=true);
   try{
    if(keys.length)await photoStore("readwrite",s=>photos.forEach(p=>s.put(p.blob,p.key)));
    if(!target){
     target=(await api("POST","/api/journeys",{title:title.value,visibility:privacy.value})).journey.id;created=true
    }
    await api("POST","/api/journeys/"+target+"/entries",data);
    location.hash="#/";toast("새 걸음을 기록했어요.")
   }catch(e){
    if(created)await api("DELETE","/api/journeys/"+target).catch(()=>{});
    if(keys.length)await removePhotos(keys).catch(()=>{});
    err.textContent=e instanceof ApiError?e.message:"기기 저장 공간과 브라우저 설정을 확인해 주세요.";
    controls.forEach(c=>c.disabled=false);redraw()
   }
  })
 }},h("label",{},"여정",select),fields,last,choices,body,picker,previews,div("row",add,div("small","최대 5장 · 첫 사진이 표지예요")),next,err,send,div("small","체험판에서는 사진과 글이 현재 브라우저에만 저장됩니다."));
 mount(link("#/","← 홈","back"),h("h1",{class:"section-title"},"오늘의 걸음"),form)
}

const stages=["시작","연습","막힘","다시 시도","발견","마무리"];
const readKey=j=>"georeum.seen."+state.user.id+"."+j.id;
function seen(j,list){
 const id=localStorage.getItem(readKey(j));
 return id===null?-1:list.findIndex(e=>String(e.id)===id)
}
function remember(j,list,i){
 if(i>=0&&i>seen(j,list))localStorage.setItem(readKey(j),String(list[i].id))
}
function chapterChoices(labels,change){
 const bar=div("choices");
 for(const name of labels){
  const b=button(name,()=>{
   for(const item of bar.children)item.setAttribute("aria-pressed",String(item===b));
   change(name)
  },"chip");
  b.setAttribute("aria-pressed",String(name===labels[0]));bar.append(b)
 }
 return bar
}
function openReader(series,start=0,at=0){
 const dialog=h("dialog",{class:"reader","aria-label":"과정 몰아보기"});
 document.body.append(dialog);
 let pos=start,i=at,origin;
 const close=button("×",()=>dialog.close(),"exit");
 close.setAttribute("aria-label","닫기");
 function move(delta){
  const {list}=series[pos];
  if(i+delta>=0&&i+delta<list.length)i+=delta;
  else if(series[pos+delta]){pos+=delta;i=delta>0?0:series[pos].list.length-1}
  else if(delta>0){dialog.close();return}
  else return;
  render()
 }
 function render(){
  const {j,list}=series[pos],e=list[i];
  remember(j,list,i);
  const bars=div("segments",list.map((item,n)=>{
   const b=button("",()=>{i=n;render()},n<=i?"filled":"");
   b.setAttribute("aria-label",(n+1)+"번째 걸음");return b
  }));
  const progress=div("row readerHead",div("grow",h("b",{},j.title),div("sub","@"+j.owner.username+" · "+(i+1)+" / "+list.length)),close);
  const art=picture(e,j.title);
  const back=button("‹ 이전",()=>move(-1),"readerBtn");
  back.disabled=!pos&&!i;
  const forward=button(i<list.length-1?"다음 걸음 ›":pos<series.length-1?"다른 여정 ›":"다 봤어요 ✓",()=>move(1),"readerBtn advance");
  const last=list[i-1];
  const copy=div("storyCopy",div("sub",fmtDate(e.created_at),"  ·  ",e.stage||"기록"),
   last?.next?div("lastPlan","지난 계획  ·  "+last.next):null,
   e.body?h("p",{},e.body):null,e.next?div("future","다음엔  "+e.next):null);
  dialog.replaceChildren(bars,progress,div("storyContent",art,copy),
   div("readerActions",back,j.is_owner?link("#/write?id="+j.id,"이어 쓰기","follow"):follow(j),forward));
  bars.children[i].scrollIntoView({block:"nearest",inline:"nearest"});
  if(dialog.open)forward.focus({preventScroll:true})
 }
 dialog.addEventListener("close",()=>{dialog.remove();if(typeof refreshStories==="function")refreshStories()});
 dialog.onkeydown=ev=>{
  if(ev.key==="ArrowRight"||ev.key==="ArrowLeft"){ev.preventDefault();move(ev.key==="ArrowRight"?1:-1)}
 };
 dialog.ontouchstart=ev=>{origin=ev.touches[0]};
 dialog.ontouchend=ev=>{
  if(!origin)return;
  const dx=ev.changedTouches[0].clientX-origin.clientX,dy=ev.changedTouches[0].clientY-origin.clientY;
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.6)move(dx<0?1:-1);
  origin=null
 };
 render();dialog.showModal()
}
let refreshStories=null;
function storyShelf(series){
 const shelf=div("shelf");
 refreshStories=()=>{
  if(!state.user)return;
  shelf.replaceChildren(...series.map(({j,list},index)=>{
   const n=seen(j,list),fresh=n<list.length-1;
   const label=n<0?list.length+"걸음":fresh?"이어 보기":"다시 보기";
   return button([picture(list.at(-1),j.title),div("shade"),div("storyTag",label),div("storyTitle",j.title)],()=>openReader(series,index,fresh?n+1:0),"storyCard tone"+Math.abs(j.id%4))
  }))
 };
 refreshStories();
 return div("series",div("row",h("b",{class:"grow"},"과정 몰아보기"),button("처음부터 보기 ›",()=>openReader(series),"plain")),shelf)
}


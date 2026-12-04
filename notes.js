(() => {
  const host = document.body.appendChild(document.createElement("aside"));
  host.style.cssText = "position:fixed;right:12px;bottom:clamp(88px,14vh,140px);z-index:10001";
  const root = host.attachShadow({mode:"open"});
  root.innerHTML = `<style>
  *{box-sizing:border-box}button,textarea,select{font:inherit}button{cursor:pointer;color:inherit}
  :host{font:14px/1.4 system-ui;color:#342f22}
  .paper{background:radial-gradient(ellipse at 90% 100%,#e7c97655,transparent 45%),repeating-linear-gradient(112deg,#ffffff09 0 1px,transparent 1px 3px),linear-gradient(114deg,#fff4bc,#ffec9d 75%,#fff6c4);border:1px solid #b6a06573;box-shadow:1px 3px 4px #36290038,3px 9px 16px -8px #34281080;border-radius:2px 3px 10px 2px}
  .tab{position:relative;padding:8px 15px;transform:rotate(-3deg);font:bold 14px Georgia}
  .tab:before,section:before{content:"";position:absolute;left:29%;top:-7px;width:42%;height:13px;transform:rotate(-7deg);background:repeating-linear-gradient(90deg,#b2a78422 0 1px,transparent 1px 3px),linear-gradient(#e4ddc5bc,#d9d1b5aa);box-shadow:0 1px 1px #64583c44;clip-path:polygon(1% 0,99% 2%,97% 24%,100% 48%,98% 70%,100% 97%,0 100%,2% 72%,0 44%,2% 24%)}
  section{position:absolute;right:0;bottom:49px;width:min(340px,calc(100vw - 24px));padding:18px}h2{font:700 22px Georgia;margin:0}header{display:flex;align-items:center;justify-content:space-between}header button{background:none;border:0;font-size:22px}small{color:#645e47}form{margin:12px 0;display:grid;gap:8px}select,textarea{width:100%;min-width:0;background:#fff9dc;border:1px solid #ac9e69;padding:7px;border-radius:4px}textarea{resize:vertical;min-height:65px}form button,li button{border:1px solid #b4a779;border-radius:4px;background:#fffae3;padding:4px 9px}ul{list-style:none;padding:0;margin:0;max-height:24dvh;overflow:auto}li{border-top:1px solid #bbae7980;padding:8px 0}li p{white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0}li button{margin-right:6px}.inside{max-height:64dvh;overflow:auto}
  </style><button class="tab paper" aria-expanded="false">Notes</button><section class="paper" hidden><div class="inside"><header><h2>Notes</h2><button aria-label="Close notes">×</button></header><small></small><form><select aria-label="Attach note to"></select><textarea required maxlength="8000" aria-label="Note" placeholder="Write a private note…"></textarea><button>Save note</button></form><ul></ul></div></section>`;
  const $ = s => root.querySelector(s);
  const owner = () => JSON.parse(localStorage.getItem("cu-auth-user") || "null")?.sub;
  let account, data, edit, recent=[];
  const targets = el => {
    if(el.matches("article[data-post-id]")) return ["Plaza #"+el.dataset.postId+" · "+(el.querySelector("h2,h3")?.textContent || "Thread")];
    const code=el.dataset.code, section=el.dataset.section;
    return ["Course · "+code,...(section?["Section · "+code+" · "+section+" · "+(el.querySelector(".cc-term")?.textContent || (typeof state!=="undefined"?state.term:"") || "")]:[])];
  };
  document.addEventListener("pointerdown",e=>{const el=e.target.closest?.(".course-card[data-code],article[data-post-id]");if(el)recent=targets(el)},true);
  function persist(){if(account && account===owner())localStorage.setItem("private-notes:"+account,JSON.stringify(data))}
  function options(){const values=new Set(["Personal",data.target,...recent]);document.querySelectorAll(".course-card[data-code],article[data-post-id]").forEach(el=>{if(el.getClientRects().length)targets(el).forEach(v=>values.add(v))});$("select").replaceChildren(...Array.from(values).filter(Boolean).map(v=>new Option(v,v)));$("select").value=data.target||"Personal"}
  host.id="private-paper-board";
  host.style.cssText="";
  const placement=document.head.appendChild(document.createElement("style"));
  placement.textContent=`
    #private-paper-board{display:none;position:fixed;z-index:10001;left:max(3px,env(safe-area-inset-left));top:clamp(60px,9vh,92px);width:min(45vw,620px)}
    body:has(#av-ai-panel:not([hidden]):not(.is-hover-only):not(.is-settings-only)) #private-paper-board{display:block}
    @media(max-width:760px){#private-paper-board{top:56px;width:min(60vw,360px)}}
  `;
  const skin=root.appendChild(document.createElement("style"));
  skin.textContent=`
    .tab{display:none}.board{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}
    .sheet{position:relative;min-width:0;aspect-ratio:1.38;padding:clamp(8px,1.3vw,20px);display:flex;flex-direction:column;align-items:stretch;text-align:left;border:0;border-radius:5px 7px 18px 5px;color:#302d25;background:radial-gradient(ellipse at 15% 0%,#ffffff50,transparent 72%),linear-gradient(135deg,var(--paper),var(--paper) 82%,#ffffff99 95%,var(--paper));background-color:var(--paper);box-shadow:0 2px 2px #3d301832,1px 9px 13px -5px #37290c61;font:clamp(12px,1.05vw,16px)/1.5 "Segoe Print","Bradley Hand",cursive}
    .sheet strong{border-bottom:1px solid #55462720;padding-bottom:5px;margin-bottom:5px}.sheet span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sheet i{margin-top:auto;align-self:flex-end;font-style:normal;opacity:.65}
    .sheet:before{content:"";position:absolute;top:-9px;left:31%;width:32%;height:19px;background:repeating-linear-gradient(102deg,#a79b7c15 0 1px,transparent 1px 3px),linear-gradient(#ded9c8bd,#e9e3cfcd);box-shadow:0 1px 2px #564e333b;transform:rotate(-7deg)}

    section.paper{inset:0 auto auto 0;width:min(100%,330px);padding:13px;z-index:1;background-color:#fff0af}.board:has(+section:not([hidden])){visibility:hidden}
    @media(max-width:480px){.board{gap:7px}.sheet{aspect-ratio:1.15}}
  `;
  const board=document.createElement("div");
  board.className="board";
  $("section").before(board);
  skin.textContent += `
    .board{padding:12px 9px 18px;max-height:65dvh;overflow:auto;align-items:start;gap:22px 12px}
    .board>.add{grid-column:1/-1;justify-self:start;border:1px solid #aca58d;border-radius:18px;background:#fffaf0;padding:7px 16px}
    .sheet{min-height:160px;font-size:clamp(15px,1.28vw,19px);overflow-wrap:anywhere}.sheet span{white-space:pre-wrap;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical}
    section.paper{background:linear-gradient(120deg,#ffffff45,transparent 80%),var(--paper,#ffefb1)}
    @media(max-width:940px){.board{grid-template-columns:1fr}}
    section.paper form{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:8px 0 0}section.paper form>:is(select,textarea,label){grid-column:1/-1}section.paper textarea{min-height:54px}section.paper h2{font-size:19px}section.paper form button:has(+button[hidden]){grid-column:1/-1}
    label{display:flex;align-items:center;gap:8px}
  `;
  // Keep interactions inside the notebook from dismissing its parent AI session.
  for (const type of ["click", "keydown"]) {
    root.addEventListener(type, event => event.stopPropagation());
  }
  skin.textContent += `
    .sheet::before, section.paper::before {
      content:""; position:absolute; pointer-events:none;
      width:clamp(78px,34%,136px); height:23px; top:-12px; left:50%;
      transform:translateX(-50%) rotate(-4deg);
      background:
        linear-gradient(108deg,transparent 29%,#fff8 30%,transparent 32%),
        repeating-linear-gradient(8deg,#99856318 0 .7px,transparent .9px 3px),
        linear-gradient(177deg,#f1e8cebf,#d7c8a48a 64%,#eee1bece);
      box-shadow:inset 0 1px #fff9,inset 0 -1px #897a544a;
      clip-path:polygon(1% 1%,99% 0,98% 17%,100% 32%,98% 50%,100% 68%,98% 83%,99% 100%,0 98%,2% 78%,0 62%,2% 46%,0 29%,2% 14%);
    }
    .sheet:nth-of-type(odd)::before{transform:translateX(-50%) rotate(3deg)}
  `;
  const form=$("form");
  const label=document.createElement("label");
  label.textContent="Paper color";
  const color=label.appendChild(document.createElement("input"));
  color.type="color";
  const remove=document.createElement("button");
  remove.type="button";remove.textContent="Delete note";
  form.lastElementChild.before(label);
  form.append(remove);
  color.oninput=()=>{data.color=color.value;paint();persist()};
  function paint(){color.value=data.color||"#ffefb1";$("section").style.setProperty("--paper",color.value);remove.hidden=!data.edit}
  function openNote(note){
    if(owner()!==account)return sync();
    data.edit=note?.id||null;data.draft=note?.text||"";data.color=note?.color||"#ffefb1";
    data.target=note?.target||recent.at(-1)||"Personal";
    options();$("textarea").value=data.draft;paint();show(true);$("textarea").focus();
  }
  remove.onclick=()=>{if(owner()!==account)return sync();data.notes=data.notes.filter(n=>n.id!==data.edit);data.edit=null;data.draft="";show(false);render()};
  skin.textContent += `
    .board>.add{position:relative;width:36px;height:31px;padding:0;border:0;border-radius:1px 2px 6px 1px;background:linear-gradient(120deg,#fff7ce,#fae8a2);box-shadow:1px 3px 4px #57431340;font:21px/1 Georgia}
    .board>.add::before{content:"";position:absolute;top:-4px;left:9px;width:18px;height:8px;background:#ddd4b9ba;transform:rotate(-6deg)}
    .sheet{touch-action:none;user-select:none;cursor:grab}.sheet:active{cursor:grabbing}
    .sheet.placed{position:fixed;width:min(275px,44vw);max-height:92dvh;left:calc(var(--nx) * (50vw - min(275px,44vw)));top:clamp(12px,calc(var(--ny) * 100dvh - var(--ny) * var(--height)),calc(100dvh - var(--height)));z-index:1}
    .board>.add{z-index:2}
  `;
  function enableDragging(sheet,note){
    let start=null, moved=false;
    function place(x,y){
      sheet.classList.add("placed");
      sheet.style.setProperty("--nx",x);
      sheet.style.setProperty("--ny",y);
      sheet.style.setProperty("--height",sheet.offsetHeight+"px");
    }
    if(note.position)place(note.position.x,note.position.y);

    sheet.onpointerdown=e=>{
      if(e.button!==0 || !e.isPrimary)return;
      const rect=sheet.getBoundingClientRect();
      start={x:e.clientX,y:e.clientY,dx:e.clientX-rect.left,dy:e.clientY-rect.top};
      moved=false;sheet.setPointerCapture(e.pointerId);
    };
    sheet.onpointermove=e=>{
      if(!start || !e.isPrimary)return;
      if(!moved && Math.hypot(e.clientX-start.x,e.clientY-start.y)<5)return;
      moved=true;
      sheet.classList.add("placed");
      const clamp=n=>Math.max(0,Math.min(1,n));
      place(clamp((e.clientX-start.dx)/Math.max(1,innerWidth/2-sheet.offsetWidth)),clamp((e.clientY-start.dy)/Math.max(1,innerHeight-sheet.offsetHeight)));
    };
    sheet.onpointerup=()=>{
      if(start && moved){note.position={x:Number(sheet.style.getPropertyValue("--nx")),y:Number(sheet.style.getPropertyValue("--ny"))};persist()}
      start=null;
    };
    sheet.onpointercancel=()=>{start=null;if(note.position)place(note.position.x,note.position.y);else sheet.classList.remove("placed")};
    sheet.onclick=e=>{if(!moved||e.detail===0)openNote(note);moved=false};
  }
  function render(){
    paint();board.replaceChildren();
    const add=board.appendChild(document.createElement("button"));
    add.className="add";add.textContent="+";add.setAttribute("aria-label","Add note");add.title="Add note";add.onclick=()=>openNote();
    for(const note of data.notes){
      const sheet=board.appendChild(document.createElement("button"));
      sheet.className="sheet";sheet.style.setProperty("--paper",note.color||"#ffefb1");
      if(note.target && note.target!=="Personal")sheet.appendChild(document.createElement("strong")).textContent=note.target;
      sheet.appendChild(document.createElement("span")).textContent=note.text;
      enableDragging(sheet,note);
    }
  }
  function show(open){$("section").hidden=!open;$(".tab").setAttribute("aria-expanded",String(open));data.open=open;persist()}
  function sync(){account=owner();recent=[];data=JSON.parse(localStorage.getItem("private-notes:"+account)||"null")||{notes:[]};$("form").hidden=!account;$("form").style.display=account?"grid":"none";$("small").textContent=account?"Private · Saved in this browser":"Sign in to keep private notes.";options();$("textarea").value=data.draft||"";render();show(Boolean(account&&data.open))}
  $(".tab").onclick=()=>{if(account!==owner())sync();if($("section").hidden){if(recent.length&&!data.draft)data.target=recent.at(-1);options()}show($("section").hidden)};
  $("header button").onclick=()=>show(false);
  $("textarea").oninput=()=>{data.draft=$("textarea").value;persist()};$("select").onchange=()=>{data.target=$("select").value;persist()};
  $("form").onsubmit=e=>{e.preventDefault();if(!account||account!==owner())return sync();const text=$("textarea").value.trim();if(!text)return;const note={...data.notes.find(n=>n.id===data.edit),color:color.value,id:data.edit||crypto.randomUUID(),target:$("select").value,text};data.notes=[note,...data.notes.filter(n=>n.id!==note.id)];data.draft="";data.edit=null;$("textarea").value="";show(false);render()};
  addEventListener("storage",e=>{if(!e.key||e.key==="cu-auth-user"||e.key==="private-notes:"+account)sync()});setInterval(()=>{if(owner()!==account)sync()},500);sync();
})();

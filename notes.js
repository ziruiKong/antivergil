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
    #private-paper-board{display:none;position:fixed;z-index:10001;left:clamp(14px,14vw,230px);top:clamp(110px,19vh,210px);width:min(35vw,510px)}
    body:has(#av-ai-panel:not([hidden]):not(.is-hover-only):not(.is-settings-only)) #private-paper-board{display:block}
    @media(max-width:760px){#private-paper-board{left:10px;top:76px;width:min(60vw,360px)}}
  `;
  const skin=root.appendChild(document.createElement("style"));
  skin.textContent=`
    .tab{display:none}.board{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}
    .sheet{position:relative;min-width:0;aspect-ratio:1.38;padding:clamp(8px,1.3vw,20px);display:flex;flex-direction:column;align-items:stretch;text-align:left;border:0;border-radius:5px 7px 18px 5px;color:#302d25;background:radial-gradient(ellipse at 15% 0%,#ffffff50,transparent 72%),linear-gradient(135deg,var(--paper),var(--paper) 82%,#ffffff99 95%,var(--paper));background-color:var(--paper);box-shadow:0 2px 2px #3d301832,1px 9px 13px -5px #37290c61;font:clamp(12px,1.05vw,16px)/1.5 "Segoe Print","Bradley Hand",cursive}
    .sheet strong{border-bottom:1px solid #55462720;padding-bottom:5px;margin-bottom:5px}.sheet span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sheet i{margin-top:auto;align-self:flex-end;font-style:normal;opacity:.65}
    .sheet:first-child:before{content:"";position:absolute;top:-9px;left:31%;width:32%;height:19px;background:repeating-linear-gradient(102deg,#a79b7c15 0 1px,transparent 1px 3px),linear-gradient(#ded9c8bd,#e9e3cfcd);box-shadow:0 1px 2px #564e333b;transform:rotate(-7deg)}
    .sheet:nth-child(2):before{content:"";position:absolute;top:-9px;left:45%;width:17px;height:17px;border-radius:50%;background:radial-gradient(circle at 32% 22%,#fffced,#d4bf86 35%,#887548 66%,#493c25);box-shadow:1px 3px 3px #51402068}
    section.paper{inset:0 auto auto 0;width:100%;z-index:1;background-color:#fff0af}.board:has(+section:not([hidden])){visibility:hidden}
    @media(max-width:480px){.board{gap:7px}.sheet{aspect-ratio:1.15}}
  `;
  const board=document.createElement("div");
  board.className="board";
  $("section").before(board);
  const groups=["Notes","To Do","Ideas","Reminder"];
  function drawBoard(){
    board.replaceChildren();
    groups.forEach((group,index)=>{
      const sheet=document.createElement("button");
      sheet.className="sheet";sheet.style.setProperty("--paper",["#ffefb1","#f8d8d1","#e6efc3","#d5e6ef"][index]);
      const title=sheet.appendChild(document.createElement("strong"));
      title.textContent=["♧  ","☑  ","✧  ","▦  "][index]+group;
      data.notes.filter(n=>(n.group||"Notes")===group).slice(0,3).forEach(n=>{const line=sheet.appendChild(document.createElement("span"));line.textContent=(group==="Ideas"?"•  ":"▫  ")+n.text});
      sheet.appendChild(document.createElement("i")).textContent="+";
      sheet.onclick=()=>{if(owner()!==account)sync();if(data.group!==group){data.edit=null;data.draft="";$("textarea").value=""}data.group=group;if(recent.length&&!data.draft)data.target=recent.at(-1);options();render();show(true)};
      board.append(sheet);
    });
  }
  function render(){drawBoard();$("h2").textContent=data.group||"Notes";const list=$("ul");list.replaceChildren();for(const n of data.notes.filter(n=>(n.group||"Notes")===(data.group||"Notes"))){const li=document.createElement("li");for(const [tag,value] of [["b",n.target],["p",n.text]]){const item=document.createElement(tag);item.textContent=value;li.append(item)}for(const label of ["Edit","Delete"]){const b=document.createElement("button");b.textContent=label;b.onclick=()=>{if(account!==owner())return sync();if(label==="Edit"){data.edit=n.id;data.target=n.target;data.draft=n.text;options();$("textarea").value=n.text;$("textarea").focus()}else{data.notes=data.notes.filter(x=>x.id!==n.id);if(data.edit===n.id){data.edit=null;data.draft="";$("textarea").value=""}render()}persist()};li.append(b)}list.append(li)}}
  function show(open){$("section").hidden=!open;$(".tab").setAttribute("aria-expanded",String(open));data.open=open;persist()}
  function sync(){account=owner();recent=[];data=JSON.parse(localStorage.getItem("private-notes:"+account)||"null")||{notes:[]};$("form").hidden=!account;$("form").style.display=account?"grid":"none";$("small").textContent=account?"Private · Saved in this browser":"Sign in to keep private notes.";options();$("textarea").value=data.draft||"";render();show(Boolean(account&&data.open))}
  $(".tab").onclick=()=>{if(account!==owner())sync();if($("section").hidden){if(recent.length&&!data.draft)data.target=recent.at(-1);options()}show($("section").hidden)};
  $("header button").onclick=()=>show(false);
  $("textarea").oninput=()=>{data.draft=$("textarea").value;persist()};$("select").onchange=()=>{data.target=$("select").value;persist()};
  $("form").onsubmit=e=>{e.preventDefault();if(!account||account!==owner())return sync();const text=$("textarea").value.trim();if(!text)return;const note={group:data.group||"Notes",id:data.edit||crypto.randomUUID(),target:$("select").value,text};data.notes=[note,...data.notes.filter(n=>n.id!==note.id)];data.draft="";data.edit=null;$("textarea").value="";persist();render()};
  addEventListener("storage",e=>{if(!e.key||e.key==="cu-auth-user"||e.key==="private-notes:"+account)sync()});setInterval(()=>{if(owner()!==account)sync()},500);sync();
})();

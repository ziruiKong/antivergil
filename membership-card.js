(() => {
  const stage = document.querySelector(".card-stage");
  const model = stage.querySelector(".card-model");
  let yaw = 0, pitch = 0, previous;
  function render() {
    model.style.transform = 'rotateX(' + pitch + 'deg) rotateY(' + yaw + 'deg)';
  }
  function buildEdge() {
    model.querySelectorAll(".edge-wall").forEach(node => node.remove());
    const w = model.clientWidth, h = model.clientHeight, r = w * .05;
    const points = [];
    for (const [x,y,start] of [[w-r,r,-90],[w-r,h-r,0],[r,h-r,90],[r,r,180]]) {
      for (let step = 0; step <= 10; step++) {
        const angle = (start + step * 9) * Math.PI / 180;
        points.push([x+r*Math.cos(angle),y+r*Math.sin(angle)]);
      }
    }
    points.forEach(([x,y],i) => {
      const [nx,ny] = points[(i+1)%points.length];
      const length = Math.hypot(nx-x,ny-y);
      const wall = document.createElement("i");
      wall.className = "edge-wall";
      Object.assign(wall.style,{width:(length+.25)+"px",left:((x+nx-length)/2)+"px",top:((y+ny)/2-2)+"px",transform:"rotateZ("+Math.atan2(ny-y,nx-x)+"rad) rotateX(90deg)"});
      model.append(wall);
    });
  }
  new ResizeObserver(buildEdge).observe(model);
  stage.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    stage.setPointerCapture(e.pointerId);
    previous = [e.clientX, e.clientY];
  };
  stage.onpointermove = e => {
    if (!previous || !stage.hasPointerCapture(e.pointerId)) return;
    yaw += (e.clientX - previous[0]) * 0.9;
    pitch -= (e.clientY - previous[1]) * 0.9;
    previous = [e.clientX, e.clientY];
    render();
  };
  stage.onlostpointercapture = () => { previous = null; };
  stage.onkeydown = e => {
    if (!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    yaw += e.key === 'ArrowRight' ? 15 : e.key === 'ArrowLeft' ? -15 : 0;
    pitch += e.key === 'ArrowUp' ? 15 : e.key === 'ArrowDown' ? -15 : 0;
    render();
  };
})();

(() => {
  const field = id => document.getElementById(id);
  const read = key => JSON.parse(localStorage.getItem(key) || 'null');
  async function personalize() {
    const user = read('cu-auth-user');
    if (!user) return;
    const profile = window.AntivergilProfile?.read(user.email) || user.profile;
    field('card-name').textContent = user.name || 'Supporter';
    field('card-initial').textContent = (user.name || 'A').trim().slice(0,1);
    const avatar = profile?.avatarUrl || user.avatarUrl || user.picture;
    function showAvatar(avatar) {
      if (!avatar) return;
      const img = field('card-avatar');
      img.onload = () => { img.hidden = false; field('card-initial').hidden = true; };
      const portrait = new URL(avatar, location.href);
      if (portrait.hostname === "api.dicebear.com") portrait.searchParams.delete("backgroundColor");
      img.src = portrait.href;
    }
    showAvatar(avatar);
    const session = read('antivergil-schedule-session');
    if (!session?.token || session.sub !== user.sub) return;
    const url = new URL(window.COLUMBIA_AUTH.scheduleApi, location.href);
    const profileUrl = new URL(url);
    profileUrl.searchParams.set("profile","1");
    fetch(profileUrl,{headers:{Authorization:"Bearer "+session.token}}).then(r => r.ok ? r.json() : null).then(data => {
      if (data?.profile?.avatarUrl && read("cu-auth-user")?.sub === user.sub) showAvatar(data.profile.avatarUrl);
    }).catch(() => {});
    url.searchParams.set('points','1');
    const response = await fetch(url,{headers:{Authorization:'Bearer ' + session.token}});
    if (!response.ok) return;
    const data = await response.json();
    const start = data.membershipStartedAt || (data.subscription?.provider === 'promo' && data.subscription.currentPeriodStart);
    if (!start) return;
    const date = new Date(start).toISOString().slice(0,10);
    field('card-year').textContent = field('card-since').textContent = date.slice(0,4);
    field('card-day').textContent = date.slice(5).replace('-','');
  }
  window.addEventListener("pageshow", e => { if (e.persisted) personalize().catch(() => {}); });
  window.addEventListener("storage", e => { if (e.key?.includes("profile") || e.key === "cu-auth-user") location.reload(); });
  personalize().catch(() => {});
})();

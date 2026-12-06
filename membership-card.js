(() => {
  const stage = document.querySelector(".card-stage");
  if (!stage) return;
  const model = stage.querySelector(".card-model");
  if (!model) return;
  let yaw = 0, pitch = 0, activePointer = null, previous = null;
  function render() {
    model.style.transform = 'rotateX(' + pitch + 'deg) rotateY(' + yaw + 'deg)';
  }
  function buildEdge() {
    model.querySelectorAll(".edge-wall").forEach(node => node.remove());
    const w = model.clientWidth, h = model.clientHeight, r = w * .05;
    if (!w || !h) return;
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
  stage.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0 || activePointer !== null) return;
    activePointer = e.pointerId;
    stage.setPointerCapture(e.pointerId);
    previous = [e.clientX, e.clientY];
  });
  stage.addEventListener("pointermove", e => {
    if (activePointer !== e.pointerId || !previous) return;
    yaw += (e.clientX - previous[0]) * 0.9;
    pitch -= (e.clientY - previous[1]) * 0.9;
    previous = [e.clientX, e.clientY];
    render();
  });
  const endDrag = e => {
    if (e && activePointer !== e.pointerId) return;
    activePointer = null;
    previous = null;
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("lostpointercapture", endDrag);
  stage.addEventListener("keydown", e => {
    if (!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    yaw += e.key === 'ArrowRight' ? 15 : e.key === 'ArrowLeft' ? -15 : 0;
    pitch += e.key === 'ArrowUp' ? 15 : e.key === 'ArrowDown' ? -15 : 0;
    render();
  });
})();

(() => {
  const field = id => document.getElementById(id);
  const read = key => JSON.parse(localStorage.getItem(key) || 'null');
  const validYear = value => Number.isInteger(Number(value)) && Number(value) >= 2000 && Number(value) <= 2100;
  const validDate = value => {
    const date = value ? new Date(value) : null;
    return date && Number.isFinite(date.getTime()) ? date : null;
  };
  function setCardDate(profile, membershipStartedAt, user) {
    const joined = validDate(membershipStartedAt)
      || validDate(profile?.completedAt)
      || validDate(user?.createdAt)
      || new Date();
    const year = joined.getFullYear();
    field('card-year').textContent = String(year);
    field('card-day').textContent = String(joined.getMonth() + 1).padStart(2, '0')
      + String(joined.getDate()).padStart(2, '0');
    const startYear = validYear(profile?.startYear)
      ? Number(profile.startYear)
      : (validDate(membershipStartedAt)?.getFullYear() || null);
    field('card-since').textContent = startYear ? String(startYear).slice(-2) : '—';
  }
  async function personalize() {
    const user = read('cu-auth-user');
    if (!user) return;
    let profile = window.AntivergilProfile?.read(user.email) || user.profile || null;
    const name = user.name || user.email?.split('@')[0] || 'Supporter';
    field('card-name').textContent = name;
    field('card-initial').textContent = name.trim().slice(0,1).toUpperCase();
    setCardDate(profile, null, user);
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
    if (!session?.token || session.sub !== user.sub || !window.COLUMBIA_AUTH?.scheduleApi) return;
    const url = new URL(window.COLUMBIA_AUTH.scheduleApi, location.href);
    const profileUrl = new URL(url);
    profileUrl.searchParams.set("profile","1");
    fetch(profileUrl,{headers:{Authorization:"Bearer "+session.token}}).then(r => r.ok ? r.json() : null).then(data => {
      if (read("cu-auth-user")?.sub !== user.sub) return;
      if (data?.profile) {
        profile = data.profile;
        setCardDate(profile, null, user);
        if (profile.avatarUrl) showAvatar(profile.avatarUrl);
      }
    }).catch(() => {});
    url.searchParams.set('points','1');
    const response = await fetch(url,{headers:{Authorization:'Bearer ' + session.token}});
    if (!response.ok) return;
    const data = await response.json();
    setCardDate(profile, data.membershipStartedAt, user);
  }
  window.addEventListener("pageshow", e => { if (e.persisted) personalize().catch(() => {}); });
  window.addEventListener("storage", e => { if (e.key?.includes("profile") || e.key === "cu-auth-user") location.reload(); });
  personalize().catch(() => {});
})();

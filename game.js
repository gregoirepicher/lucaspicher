// Warning Track: run down fly balls in center field. Distances are in feet, time in seconds.
(() => {
    const DT = 1 / 120, G = 32.17, MPH = 1.4667;
    const DRAG = 0.0019, LIFT = 0.0010;            // per foot, for a baseball near sea level
    const RUN = 28, REACH = 6, DIVE_REACH = 9, HOME_SPOT = { x: 0, y: 300 };
    const rad = d => d * Math.PI / 180;
    const wallAt = angle => 330 + 75 * Math.cos(2 * angle); // angle from straightaway center
    const between = (a, b, r = Math.random) => a + (b - a) * r();

    function launch(ev, la, spray, wind) {
        const v = ev * MPH, flat = v * Math.cos(rad(la));
        return { x: 0, y: 0, z: 3, vx: flat * Math.sin(rad(spray)), vy: flat * Math.cos(rad(spray)), vz: v * Math.sin(rad(la)), wind };
    }
    function step(b) {
        const rx = b.vx - b.wind.x, ry = b.vy - b.wind.y, s = Math.hypot(rx, ry, b.vz), flat = Math.hypot(rx, ry) || 1;
        // Backspin pushes at right angles to the flight path, in the vertical plane.
        const lx = -b.vz / s * rx / flat, ly = -b.vz / s * ry / flat, lz = flat / s, L = LIFT * s * s;
        b.vx += (-DRAG * s * rx + L * lx) * DT;
        b.vy += (-DRAG * s * ry + L * ly) * DT;
        b.vz += (-DRAG * s * b.vz + L * lz - G) * DT;
        b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
    }
    function flight(ev, la, spray, wind) {
        const b = launch(ev, la, spray, wind);
        let t = 0;
        while (b.z > 0 && t < 12) { step(b); t += DT; }
        return { x: b.x, y: b.y, t };
    }
    // Picks a hit that can be caught, and gets harder as the game goes on.
    function makeHit(n, from, r = Math.random) {
        const lo = Math.min(.25 + n * .035, .72), hi = Math.min(.5 + n * .04, .96), gust = Math.min(n * 1.5, 16);
        let best = null;
        for (let i = 0; i < 500; i++) {
            const a = between(0, 2 * Math.PI, r), w = between(0, gust, r);
            const wind = { x: Math.cos(a) * w * MPH, y: Math.sin(a) * w * MPH, mph: w };
            const ev = between(76, 108, r), la = between(18, 48, r), spray = between(-38, 38, r);
            const land = flight(ev, la, spray, wind), dist = Math.hypot(land.x, land.y), angle = Math.atan2(land.x, land.y);
            if (dist < 190 || dist > wallAt(angle) - 12 || Math.abs(angle) > rad(41)) continue;
            const need = Math.max(0, Math.hypot(land.x - from.x, land.y - from.y) - REACH) / (RUN * (land.t - .35));
            const miss = need < lo ? lo - need : need > hi ? need - hi : 0;
            if (!best || miss < best.miss) best = { ev, la, spray, wind, land, need, miss };
            if (!miss) break;
        }
        return best;
    }
    if (typeof module !== 'undefined') { module.exports = { flight, makeHit, wallAt, HOME_SPOT }; return; }

    const $ = id => document.getElementById(id), canvas = $('canvas'), ctx = canvas.getContext('2d');
    let W = 0, H = 0, scale = 1, state = 'idle', hit = null, ball = null, clock = 0, wait = 0, plays = 0, score = 0, streak = 0, misses = 0, trail = [];
    let best = 0;
    try { best = +localStorage.getItem('warning-track-best') || 0; } catch {}
    const me = { ...HOME_SPOT, fx: 0, fy: -1, dive: 0, down: 0, ran: 0, stride: 0 }, keys = new Set();
    let pointer = null;

    const sx = x => W / 2 + x * scale, sy = y => (436 - y) * scale;
    function resize() {
        const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
        W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); scale = W / 520;
    }
    const hud = () => { $('score').textContent = score; $('streak').textContent = streak; $('misses').textContent = `${misses} of 3`; $('best').textContent = best; };

    function start() {
        score = streak = misses = plays = 0; hud(); $('panel').hidden = true; $('call').textContent = ''; canvas.focus({ preventScroll: true });
        Object.assign(me, HOME_SPOT); nextHit();
    }
    function nextHit() { state = 'ready'; wait = 1.1; pointer = null; trail = []; Object.assign(me, { dive: 0, down: 0 }); hit = null; ball = null; }
    function swing() {
        hit = makeHit(plays++, me); ball = launch(hit.ev, hit.la, hit.spray, hit.wind); clock = 0; me.ran = 0; state = 'live';
    }
    function finish(caught) {
        const play = hit.need < .5 ? 'Routine play' : hit.need < .72 ? 'Good running catch' : 'Highlight-reel catch';
        const facts = `${Math.round(hit.ev)} mph off the bat at ${Math.round(hit.la)}°, ${hit.land.t.toFixed(1)} seconds in the air.`;
        if (caught) {
            streak++;
            const pts = Math.round((100 + hit.need * 150 + (me.dive > 0 ? 50 : 0)) * (1 + Math.min(streak - 1, 10) * .1));
            score += pts; $('call').textContent = `${me.dive > 0 ? 'Diving catch!' : play + '.'} +${pts}. ${facts} You ran ${Math.round(me.ran)} feet.`;
        } else { streak = 0; misses++; $('call').textContent = `It drops in. ${facts}`; }
        if (score > best) { best = score; try { localStorage.setItem('warning-track-best', best); } catch {} }
        hud(); state = 'after'; wait = 1.7;
    }
    function gameOver() {
        state = 'idle'; $('panel-title').textContent = `Final score: ${score}`;
        $('panel-text').textContent = `You caught ${plays - 3} of ${plays}.` + (score && score === best ? ' That’s your best yet.' : ` Your best is ${best}.`);
        $('start').textContent = 'Play again'; $('panel').hidden = false; $('start').focus({ preventScroll: true });
    }
    function dive() { if ((state === 'live') && me.dive <= 0 && me.down <= 0) me.dive = .42; }

    function tick() {
        if (state === 'idle') return;
        let dx = 0, dy = 0;
        if (keys.has('left')) dx--; if (keys.has('right')) dx++; if (keys.has('up')) dy++; if (keys.has('down')) dy--;
        if (!dx && !dy && pointer) { dx = pointer.x - me.x; dy = pointer.y - me.y; if (Math.hypot(dx, dy) < 1.5) dx = dy = 0; }
        let v = 0;
        const m = Math.hypot(dx, dy);
        if (me.dive > 0) { v = 36; me.dive -= DT; if (me.dive <= 0) me.down = .8; }
        else if (me.down > 0) me.down -= DT;
        else if (m && state !== 'after') { me.fx = dx / m; me.fy = dy / m; v = RUN; }
        const nx = me.x + me.fx * v * DT, ny = me.y + me.fy * v * DT;
        if (v && Math.hypot(nx, ny) < wallAt(Math.atan2(nx, ny)) - 3 && Math.abs(nx) < 256 && ny > 110) { me.x = nx; me.y = ny; me.ran += v * DT; me.stride += v * DT; }
        if (state === 'live') {
            step(ball); clock += DT;
            if (trail.length === 0 || clock - trail[trail.length - 1].t > .04) { trail.push({ x: ball.x, y: ball.y, z: ball.z, t: clock }); if (trail.length > 14) trail.shift(); }
            const d = Math.hypot(ball.x - me.x, ball.y - me.y);
            if (ball.vz < 0 && ball.z < 8 && d < (me.dive > 0 ? DIVE_REACH : REACH) && me.down <= 0) finish(true);
            else if (ball.z <= 0) { ball.z = 0; finish(false); }
        } else if ((wait -= DT) <= 0) {
            if (state === 'ready') swing(); else if (misses >= 3) gameOver(); else nextHit();
        }
    }

    function arc(offset) { ctx.beginPath(); for (let a = -45; a <= 45; a += 1.5) { const r = wallAt(rad(a)) - offset, x = sx(r * Math.sin(rad(a))), y = sy(r * Math.cos(rad(a))); a === -45 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } }
    function draw() {
        ctx.fillStyle = '#1c4b3d'; ctx.fillRect(0, 0, W, H);
        const wedge = off => { arc(off); ctx.lineTo(sx(0), sy(0)); ctx.closePath(); };
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
        ctx.fillStyle = '#4b9558'; ctx.beginPath(); for (let a = -62; a <= 62; a += 2) ctx.lineTo(sx(332 * Math.sin(rad(a))), sy(332 * Math.cos(rad(a)))); ctx.lineTo(sx(0), sy(-90)); ctx.fill();
        wedge(0); ctx.fillStyle = '#c69a62'; ctx.fill();
        wedge(15); ctx.fillStyle = '#4fa05e'; ctx.fill();
        ctx.save(); wedge(15); ctx.clip(); ctx.fillStyle = '#5aac69'; for (let i = -10; i < 10; i += 2) ctx.fillRect(sx(i * 28), 0, 28 * scale, H); ctx.restore();
        ctx.save(); wedge(15); ctx.clip(); ctx.fillStyle = '#c69a62'; ctx.beginPath(); ctx.arc(sx(0), sy(60.5), 95 * scale, 0, 7); ctx.fill(); ctx.restore();
        ctx.fillStyle = '#5aac69'; ctx.beginPath(); [[0, 12], [54, 64], [0, 116], [-54, 64]].forEach(p => ctx.lineTo(sx(p[0]), sy(p[1]))); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.2, scale); ctx.beginPath(); ctx.moveTo(sx(-233), sy(233)); ctx.lineTo(sx(0), sy(0)); ctx.lineTo(sx(233), sy(233)); ctx.stroke();
        ctx.fillStyle = '#fff'; [[64, 64], [0, 127], [-64, 64], [0, 2]].forEach(p => ctx.fillRect(sx(p[0]) - 2.5 * scale, sy(p[1]) - 2.5 * scale, 5 * scale, 5 * scale));
        arc(-3); ctx.strokeStyle = '#0f3a2e'; ctx.lineWidth = 7 * scale; ctx.stroke(); arc(-7); ctx.strokeStyle = '#f4b942'; ctx.lineWidth = 2 * scale; ctx.stroke();

        if (hit && state === 'live' && (plays <= 3 || (plays <= 9 && clock < 1.4))) {
            ctx.strokeStyle = '#ffd069'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(sx(hit.land.x), sy(hit.land.y), (7 + 2 * Math.sin(clock * 7)) * scale + 2, 0, 7); ctx.stroke();
        }
        drawPlayer();
        if (ball && state !== 'ready') {
            const k = 1 + ball.z / 70, up = ball.z * .5 * scale;
            ctx.fillStyle = 'rgba(5,30,20,.5)'; ctx.beginPath(); ctx.ellipse(sx(ball.x), sy(ball.y), 3.4 * scale + 1.5, 2.2 * scale + 1, 0, 0, 7); ctx.fill();
            if (state === 'live') trail.forEach((p, i) => { ctx.fillStyle = `rgba(255,255,255,${i / 40})`; ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y) - p.z * .5 * scale, 2 * scale + 1, 0, 7); ctx.fill(); });
            ctx.fillStyle = '#fff'; ctx.strokeStyle = '#c9402f'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(sx(ball.x), sy(ball.y) - up, (2.4 * scale + 1.6) * k, 0, 7); ctx.fill(); ctx.stroke();
        }
        if (hit && hit.wind.mph > 2) {
            const a = Math.atan2(-hit.wind.y, hit.wind.x), cx = 34, cy = H - 34;
            ctx.fillStyle = 'rgba(12,40,33,.72)'; ctx.beginPath(); ctx.roundRect(10, H - 58, 132, 48, 10); ctx.fill();
            ctx.save(); ctx.translate(cx, cy); ctx.rotate(a); ctx.strokeStyle = '#ffd069'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(12, 0); ctx.moveTo(5, -7); ctx.lineTo(13, 0); ctx.lineTo(5, 7); ctx.stroke(); ctx.restore();
            ctx.fillStyle = '#fff'; ctx.font = '600 14px Archivo, sans-serif'; ctx.fillText(`Wind ${Math.round(hit.wind.mph)}`, 58, H - 29);
        }
        ctx.restore();
    }
    function drawPlayer() {
        const u = Math.max(scale, .95) * 1.15, flat = me.dive > 0 || me.down > 0, swingLeg = Math.sin(me.stride * .55) * 3;
        ctx.save(); ctx.translate(sx(me.x), sy(me.y)); ctx.rotate(Math.atan2(-me.fy, me.fx));
        ctx.fillStyle = 'rgba(5,30,20,.35)'; ctx.beginPath(); ctx.ellipse(-1 * u, 2 * u, 8 * u, 6 * u, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#f4f1e6';
        if (flat) ctx.fillRect(-15 * u, -3.6 * u, 12 * u, 7.2 * u);
        else { ctx.fillRect((-3 + swingLeg) * u, -4.4 * u, 6 * u, 3.2 * u); ctx.fillRect((-3 - swingLeg) * u, 1.2 * u, 6 * u, 3.2 * u); }
        ctx.fillStyle = '#17324f'; ctx.beginPath(); ctx.ellipse(0, 0, (flat ? 7 : 4.6) * u, 6.4 * u, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#8a4f27'; ctx.beginPath(); ctx.arc((flat ? 12 : 6.4) * u, -4.6 * u, 3.2 * u, 0, 7); ctx.fill();
        ctx.fillStyle = '#f4b942'; ctx.beginPath(); ctx.arc((flat ? 4 : .6) * u, 0, 3.5 * u, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse((flat ? 7 : 3.6) * u, 0, 2.2 * u, 2.6 * u, 0, 0, 7); ctx.fill();
        ctx.restore();
    }

    const map = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
    addEventListener('keydown', e => {
        if (state === 'idle' || e.ctrlKey || e.metaKey || e.altKey) return;
        if (map[e.code]) { keys.add(map[e.code]); pointer = null; e.preventDefault(); }
        if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) dive(); }
    });
    addEventListener('keyup', e => keys.delete(map[e.code]));
    addEventListener('blur', () => keys.clear());
    const aim = e => { const r = canvas.getBoundingClientRect(); pointer = { x: (e.clientX - r.left - W / 2) / scale, y: 436 - (e.clientY - r.top) / scale }; };
    canvas.addEventListener('pointerdown', e => { aim(e); canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (e.buttons) aim(e); });
    ['pointerup', 'pointercancel'].forEach(n => canvas.addEventListener(n, () => { pointer = null; }));
    $('start').addEventListener('click', start);
    $('dive').addEventListener('pointerdown', dive);
    $('dive').addEventListener('click', dive);
    new ResizeObserver(() => { resize(); draw(); }).observe(canvas);

    let last = performance.now(), spare = 0;
    function frame(now) {
        spare += Math.min((now - last) / 1000, .1); last = now;
        while (spare >= DT) { tick(); spare -= DT; }
        draw(); requestAnimationFrame(frame);
    }
    resize(); hud(); requestAnimationFrame(frame);
    // Read-only view of the game, used for testing.
    window.warningTrack = () => ({ state, plays, score, misses, streak, me: { ...me }, land: hit && { ...hit.land }, need: hit && hit.need, clock });
})();

/* Course 10: the animated scenes. Original flat artwork, drawn as SVG from a clock (seconds).
   The same code makes the MP4/WebM (scripts/render-scorm-video.mjs) and the fallback player used when a browser cannot play the video.
   No text is drawn here: all words are captions from content.json. ES5 only. */
(function (root) {
  var W = 640, H = 360, INK = '#1E1E1E', ACC = '#27455C', ACC2 = '#4F8FBF', OK = '#2A7F52', WARN = '#B87A12', GOLD = '#D9A520', GREY = '#9EA1A5', SURF = '#F3F1ED', ALT = '#ECE8E2', LINE = '#D8D2C8';
  var SEGMENTS = [
    { id: 's1', from: 0, to: 16 }, { id: 's2', from: 16, to: 32 }, { id: 's3', from: 32, to: 48 }, { id: 's4', from: 48, to: 64 }, { id: 's5', from: 64, to: 80 },
    { id: 'r1', from: 80, to: 88 }, { id: 'r2', from: 88, to: 96 }, { id: 'r3', from: 96, to: 104 }
  ];
  var DURATION = 104;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function smoothstep(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function round1(v) { return Math.round(v * 10) / 10; }

  function car(x, y, s, body) {
    return '<g transform="translate(' + round1(x) + ' ' + round1(y) + ') scale(' + s + ')">'
      + '<path d="M0 60 L0 42 Q0 34 10 32 L52 27 L78 7 Q84 2 94 2 L152 2 Q164 2 170 10 L192 27 L226 32 Q240 34 240 46 L240 60 Z" fill="' + body + '"/>'
      + '<path d="M84 12 L146 12 L176 28 L60 28 Z" fill="#CFE3F2"/><path d="M118 12 L118 28" stroke="' + body + '" stroke-width="4"/>'
      + '<rect x="100" y="38" width="22" height="4" rx="2" fill="#fff" opacity=".55"/>'
      + '<circle cx="54" cy="62" r="17" fill="' + INK + '"/><circle cx="54" cy="62" r="8" fill="' + GREY + '"/>'
      + '<circle cx="190" cy="62" r="17" fill="' + INK + '"/><circle cx="190" cy="62" r="8" fill="' + GREY + '"/></g>';
  }
  function person(x, y, col, arm, walk) {
    var sw = Math.sin(walk || 0) * 9;
    return '<g transform="translate(' + round1(x) + ' ' + round1(y) + ')">'
      + '<line x1="-5" y1="-20" x2="' + round1(-5 + sw) + '" y2="0" stroke="' + INK + '" stroke-width="7" stroke-linecap="round"/>'
      + '<line x1="5" y1="-20" x2="' + round1(5 - sw) + '" y2="0" stroke="' + INK + '" stroke-width="7" stroke-linecap="round"/>'
      + '<rect x="-13" y="-62" width="26" height="46" rx="9" fill="' + col + '"/>'
      + '<line x1="-11" y1="-54" x2="-17" y2="-30" stroke="' + col + '" stroke-width="7" stroke-linecap="round"/>'
      + '<g transform="translate(11 -54) rotate(' + round1(arm || 0) + ')"><line x1="0" y1="0" x2="6" y2="26" stroke="' + col + '" stroke-width="7" stroke-linecap="round"/></g>'
      + '<circle cx="0" cy="-74" r="11" fill="#E7C9A9"/></g>';
  }
  function room(floorY) {
    return '<rect width="' + W + '" height="' + H + '" fill="' + SURF + '"/><rect y="' + floorY + '" width="' + W + '" height="' + (H - floorY) + '" fill="' + ALT + '"/>'
      + '<line x1="0" y1="' + floorY + '" x2="' + W + '" y2="' + floorY + '" stroke="' + LINE + '" stroke-width="3"/>';
  }
  function dots(x, y, t) { var s = ''; for (var i = 0; i < 3; i++) s += '<circle cx="' + (x + i * 12) + '" cy="' + round1(y - 3 * Math.max(0, Math.sin(t * 5 - i))) + '" r="3.5" fill="' + INK + '"/>'; return '<rect x="' + (x - 10) + '" y="' + (y - 14) + '" width="52" height="26" rx="13" fill="#fff" stroke="' + LINE + '"/>' + s; }

  function sceneShowroom(u) { // showroom, greeting
    var cx = -30 + 230 * smoothstep(u / 6), walking = u < 6, wave = u > 6 && u < 11 ? 25 + 35 * Math.sin(u * 7) : 0;
    return room(280) + '<rect x="40" y="50" width="150" height="120" rx="3" fill="#CFE3F2" stroke="' + LINE + '" stroke-width="4"/><line x1="115" y1="50" x2="115" y2="170" stroke="' + LINE + '" stroke-width="3"/>'
      + '<rect x="470" y="60" width="110" height="70" rx="3" fill="' + ACC + '"/><circle cx="525" cy="95" r="18" fill="' + GOLD + '"/>'
      + car(210, 212, 1.2, ACC2) + person(cx * .9, 296, GREY, 0, walking ? u * 9 : 0) + person(560, 296, ACC, wave, 0)
      + (u > 11 ? dots(580, 205, u) : '');
  }
  function dash(hl, u) {
    var icons = [[255, 135], [320, 135], [385, 135]], s = '';
    for (var i = 0; i < 3; i++) s += '<circle cx="' + icons[i][0] + '" cy="' + icons[i][1] + '" r="22" fill="' + (i === hl ? ACC : ALT) + '"/><rect x="' + (icons[i][0] - 9) + '" y="' + (icons[i][1] - 3) + '" width="18" height="6" rx="3" fill="' + (i === hl ? '#fff' : GREY) + '"/>';
    var pulse = 26 + 8 * Math.abs(Math.sin(u * 3));
    return '<rect width="' + W + '" height="' + H + '" fill="' + INK + '"/><path d="M0 360 L0 250 Q320 190 640 250 L640 360 Z" fill="#2B2B2B"/>'
      + '<circle cx="110" cy="300" r="85" fill="none" stroke="#3A3A3A" stroke-width="16"/>'
      + '<rect x="205" y="70" width="230" height="170" rx="10" fill="#0E1A24" stroke="' + GREY + '" stroke-width="3"/>' + s
      + '<circle cx="' + icons[hl][0] + '" cy="' + icons[hl][1] + '" r="' + round1(pulse) + '" fill="none" stroke="' + GOLD + '" stroke-width="3" opacity="' + round1(1.4 - pulse / 34) + '"/>'
      + '<rect x="235" y="185" width="170" height="10" rx="5" fill="#1F3A52"/><rect x="235" y="185" width="' + round1(40 + 90 * smoothstep((u % 5) / 5)) + '" height="10" rx="5" fill="' + ACC2 + '"/>';
  }
  function sceneControls(u) { var hl = Math.min(2, Math.floor(u / 5)); var fx = 255 + 65 * hl + 20; return dash(hl, u) + '<g transform="translate(' + round1(fx + 10 * Math.sin(u * 2)) + ' 175)"><circle r="11" fill="#E7C9A9"/><rect x="-5" y="8" width="10" height="40" rx="5" fill="#E7C9A9"/></g>'; }
  function sceneCharging(u, d, tint) {
    var pct = 20 + 60 * smoothstep(u / (d - 3)), plug = smoothstep(u / 3);
    var cable = 'M110 200 C150 ' + round1(260 + 30 * (1 - plug)) + ' 190 ' + round1(260 + 30 * (1 - plug)) + ' ' + round1(260 + plug * 30) + ' 235';
    return room(280) + '<rect x="70" y="150" width="50" height="90" rx="6" fill="' + ACC + '"/><circle cx="95" cy="185" r="9" fill="' + (u % 1 < .5 ? GOLD : '#fff') + '"/>'
      + car(240, 212, 1.2, tint || ACC2) + '<path d="' + cable + '" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/>'
      + '<rect x="200" y="320" width="240" height="22" rx="4" fill="#fff" stroke="' + LINE + '" stroke-width="2"/><rect x="204" y="324" width="' + round1(232 * pct / 100) + '" height="14" rx="2" fill="' + (pct > 70 ? OK : GOLD) + '"/>'
      + '<path d="M470 320 l-10 14 h8 l-4 12 l14 -16 h-8 l4 -10 z" fill="' + GOLD + '" opacity="' + (u % 1.2 < .6 ? 1 : .35) + '"/>';
  }
  function sceneChecklist(u, d, flash) {
    var rows = '', k = Math.floor(u / 2.5);
    for (var i = 0; i < 5; i++) {
      var y = 80 + i * 46, done = i < k && !(flash && i === 3);
      rows += '<rect x="215" y="' + y + '" width="26" height="26" rx="3" fill="#fff" stroke="' + (flash && i === 3 ? WARN : GREY) + '" stroke-width="3"/>'
        + (done ? '<path d="M221 ' + (y + 14) + ' l6 7 l12 -14" fill="none" stroke="' + OK + '" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' : '')
        + (flash && i === 3 && u % 1 < .5 ? '<rect x="211" y="' + (y - 4) + '" width="34" height="34" rx="5" fill="none" stroke="' + WARN + '" stroke-width="3"/>' : '')
        + '<rect x="260" y="' + (y + 8) + '" width="' + (120 + (i * 37) % 90) + '" height="10" rx="5" fill="' + (done ? ACC : LINE) + '"/>';
    }
    return '<rect width="' + W + '" height="' + H + '" fill="' + ALT + '"/><rect x="190" y="30" width="260" height="310" rx="12" fill="#C9C2B6"/><rect x="200" y="46" width="240" height="284" rx="6" fill="#fff"/><rect x="290" y="22" width="60" height="26" rx="6" fill="' + GREY + '"/>' + rows
      + '<g transform="translate(' + round1(470 + 12 * Math.sin(u * 2)) + ' ' + round1(250 - 5 * Math.sin(u * 2)) + ') rotate(35)"><rect x="-4" y="-50" width="8" height="70" rx="3" fill="' + ACC + '"/><path d="M-4 20 L4 20 L0 30 Z" fill="' + INK + '"/></g>';
  }
  function sceneFarewell(u) {
    var go = clamp((u - 5) / 11, 0, 1), cx = 200 + 560 * go * go, sun = 80 + 4 * Math.sin(u);
    return '<rect width="' + W + '" height="' + H + '" fill="#DDEBF6"/><circle cx="520" cy="' + sun + '" r="40" fill="' + GOLD + '"/>'
      + '<rect y="285" width="' + W + '" height="75" fill="#4A4A4A"/><g stroke="#fff" stroke-width="4">' + [0, 1, 2, 3, 4].map(function (i) { return '<line x1="' + round1(((i * 160 - cx * .3) % 800 + 800) % 800 - 80) + '" y1="325" x2="' + round1(((i * 160 - cx * .3) % 800 + 800) % 800 - 30) + '" y2="325"/>'; }).join('') + '</g>'
      + car(cx, 218, 1.2, ACC2) + person(90, 290, GREY, 40 + 30 * Math.sin(u * 6), 0) + person(30, 290, ACC, 20, 0)
      + (u < 5 ? '<g transform="translate(' + round1(60 + 20 * Math.sin(u)) + ' 236)"><circle r="7" fill="none" stroke="' + GOLD + '" stroke-width="4"/><rect x="5" y="-2" width="20" height="4" fill="' + GOLD + '"/></g>' : '');
  }
  function reviewControls(u) { var base = dash(1, u), b = 8 * Math.abs(Math.sin(u * 4)); return base + '<path d="M320 ' + round1(105 - b) + ' l-18 -26 h12 v-24 h12 v24 h12 z" fill="' + GOLD + '"/><rect x="2" y="2" width="636" height="356" fill="none" stroke="' + GOLD + '" stroke-width="4"/>'; }
  function reviewCharging(u, d) { return sceneCharging(u * 1.4 % 8, 8, WARN) + '<rect x="2" y="2" width="636" height="356" fill="none" stroke="' + GOLD + '" stroke-width="4"/>'; }
  function reviewChecklist(u, d) { return sceneChecklist(u + 7.5, d, true) + '<rect x="2" y="2" width="636" height="356" fill="none" stroke="' + GOLD + '" stroke-width="4"/>'; }
  var DRAW = { s1: sceneShowroom, s2: sceneControls, s3: sceneCharging, s4: sceneChecklist, s5: sceneFarewell, r1: reviewControls, r2: reviewCharging, r3: reviewChecklist };

  function frame(t) {
    t = clamp(t, 0, DURATION - 0.001);
    for (var i = 0; i < SEGMENTS.length; i++) {
      var g = SEGMENTS[i];
      if (t >= g.from && t < g.to) return DRAW[g.id](t - g.from, g.to - g.from);
    }
    return '';
  }
  /** Draw time t (seconds) into an <svg> element. */
  function render(svg, t) { svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = frame(t); }
  root.Scene = { W: W, H: H, DURATION: DURATION, SEGMENTS: SEGMENTS, render: render, frame: frame };
})(window);

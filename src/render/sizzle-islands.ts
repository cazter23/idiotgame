// A single island stays in view as the boat channel, jungle and crater rim scroll past.
export function paintIslands(c: CanvasRenderingContext2D, layer: number, r: () => number) {
  const w = c.canvas.width;
  function poly(color: string | CanvasGradient, ...p: number[]) {
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function wash(y: number, end: number, a: string, b: string) {
    const g = c.createLinearGradient(0, y, 0, end);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    return g;
  }
  function wrap(x: number, y: number, draw: () => void) {
    for (const dx of [-w, 0, w]) {
      c.save();
      c.translate(x + dx, y);
      draw();
      c.restore();
    }
  }
  if (layer === 0) {
    for (let i = 0; i < 10; i++) {
      const h = 45 + r() * 87;
      wrap((i * w) / 10, 290, () => {
        poly(
          wash(-h, 0, '#6395a6', '#afe3d3'),
          -220,
          12,
          -118,
          -33,
          -55,
          -h * 0.69,
          -42,
          -h,
          0,
          -h + 4,
          29,
          -h * 0.62,
          70,
          -h * 0.56,
          170,
          0,
          210,
          360,
          -210,
          360,
        );
        poly('#477e9566', -42, -h, 0, -h + 4, 29, -h * 0.62, 70, -h * 0.56, 124, -9, 37, -23);
      });
    }
    c.save();
    c.translate(1110, 124);
    poly(
      wash(0, 203, '#414361', '#268d8c'),
      -409,
      183,
      -217,
      124,
      -131,
      85,
      -66,
      28,
      -47,
      5,
      37,
      4,
      83,
      52,
      105,
      60,
      149,
      99,
      213,
      121,
      332,
      153,
      406,
      183,
      404,
      540,
      -410,
      540,
    );
    poly('#ee947e', -218, 125, -131, 85, -66, 28, -47, 5, 11, 6, -53, 28, -93, 75, -89, 57, -132, 98);
    poly('#a8727a', -51, 116, -7, 36, -22, 80, 6, 57, -19, 97, -93, 143);
    poly('#30385c', 36, 7, 83, 52, 105, 60, 149, 99, 223, 125, 163, 116, 71, 77, 114, 119, 60, 88);
    poly('#633f57', -47, 6, -34, -2, 15, -5, 40, 4, 21, 11, -15, 9);
    poly('#ffad60', -43, 5, -19, 2, 30, 4, 16, 8, -22, 8);
    for (let i = 0; i < 3; i++) {
      const side = i === 0 ? -1 : 1;
      const x = [-33, 9, 29][i];
      const dx = side * [119, 41, 140][i];
      poly(
        '#ff8653',
        x,
        6,
        x + 5,
        6,
        x + dx * 0.31 + 3,
        53,
        x + dx * 0.55 + 7,
        70,
        x + dx,
        126,
        x + dx * 0.55,
        73,
        x + dx * 0.31 - 2,
        54,
      );
    }
    c.restore();
    return;
  }
  if (layer === 1) {
    c.fillStyle = wash(267, 433, '#1178a1', '#45ebca');
    c.fillRect(0, 267, w, 380);
    for (let i = 0; i < 420; i++) {
      const y = 268 + r() * 137,
        len = 3 + r() ** 3 * 78;
      wrap(r() * w, y, () => poly(i % 3 ? '#bfffff8c' : '#027fa980', 0, 0, len, -1, len * 0.72, 2, 4, 2));
    }
    for (let i = 0; i < 7; i++) {
      const s = 0.42 + r() * 0.64;
      wrap((i * w) / 7 + 24, 282 + r() * 60, () => {
        c.scale(s, s);
        poly('#fff3cf', -4, 0, -4, -47, -29, -5);
        poly('#ff654a', 0, -4, 0, -38, 19, -6);
        poly('#343b60', -33, 0, 26, 0, 18, 7, -24, 7);
        poly('#fffad9', -47, 9, 30, 7, 5, 11);
      });
    }
    return;
  }
  for (let i = 0; i < 12; i++) {
    const h = 40 + r() * 126,
      x = (i * w) / 12;
    wrap(x, 394, () => {
      poly(
        wash(-h, 44, '#17716f', '#134559'),
        -152,
        14,
        -94,
        -h * 0.3,
        -50,
        -h * 0.76,
        -20,
        -h,
        25,
        -h + 4,
        66,
        -h * 0.37,
        148,
        12,
        148,
        310,
        -152,
        310,
      );
      poly('#133e5377', -18, -h, 25, -h + 4, 66, -h * 0.37, 148, 12, 33, -20, 14, -h * 0.5, 0, -32);
      if (i % 3 === 1) {
        poly(
          '#8cdeda',
          -36,
          -h + 12,
          -26,
          -h + 6,
          -32,
          -h * 0.48,
          -24,
          -h * 0.4,
          -28,
          9,
          -43,
          8,
          -39,
          -h * 0.4,
          -43,
          -h * 0.49,
        );
      }
    });
  }
  for (let x = 0; x < w; x += 8) {
    const y = 373 + 32 * Math.sin((x * 8 * Math.PI) / w) + 19 * Math.sin((x * 18 * Math.PI) / w),
      size = 10 + r() * 22;
    wrap(x, y, () => {
      c.fillStyle = '#11495b';
      c.beginPath();
      c.arc(0, 0, size, 0, Math.PI * 2);
      c.fill();
      c.fillRect(-size, 0, size * 2, 340);
      if (x % 88 === 0) {
        poly('#11495b', -4, 0, 10, -52, 11, -80, 14, -51, 4, 0);
        for (const side of [-1, 1]) {
          c.save();
          c.translate(11, -76);
          c.scale(side, 1);
          poly('#11495b', 0, 0, 13, -15, 32, -11, 16, -8, 4, 1, 26, -3, 40, 17, 20, 7, 2, 4, 17, 15, 17, 30, -2, 4);
          c.restore();
        }
      }
    });
  }
}

// Work in painted pixels so the eruption stays attached to the vent through camera zooms.
// The lagoon and vegetation give way to a lava lake and purple cliffs at the upper rim.
export const islandShader = /* glsl */ `
if (uIsland.x >= 0.0) {
  float climb = uIsland.y;
  float t = uIsland.z;
  float heat = smoothstep(.32,.72,climb);
  vec2 q = vec2(vMapUv.x*2048.0-1110.0,vMapUv.y*640.0-512.0);
  if (uIsland.x < .5) {
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.08,.027,.11)+diffuseColor.rgb*.36,heat*(1.0-diffuseColor.r));
    float blast = pow(.5+.5*sin(t*1.3),5.0)*heat;
    float rise = max(q.y,0.);
    float drift = rise*(.42+.12*sin(t*.43))+sin(rise*.058-t*.75)*rise*.09;
    float plume = abs(q.x-drift)/(10.+heat*22.+rise*(.26+.32*heat));
    float smoke = (1.-smoothstep(.42,1.,plume+.11*sin(rise*.23-t*1.6))) *
      smoothstep(-3.,6.,q.y)*(1.-smoothstep(28.+heat*80.,87.+heat*110.,rise));
    vec3 ash = mix(vec3(.96,.84,.68),vec3(.12,.056,.14),smoothstep(.08,.56,climb));
    diffuseColor.rgb=mix(diffuseColor.rgb,ash,smoke);
    diffuseColor.a=max(diffuseColor.a,smoke*.86);
    float glow = exp(-length(q*vec2(.8,1.))/(24.+41.*heat+blast*22.));
    diffuseColor.rgb+=vec3(1.,.25,.019)*glow*(.31+heat+blast);
    diffuseColor.a=max(diffuseColor.a,glow*heat);
    // Short ballistic trails above the rim, confined to the distant cone.
    if (rise>0. && abs(q.x)<135. && heat>0. && t>0.) {
      float lane=floor(q.x/11.);
      float age=fract(t*.53+sin(lane*37.)*28.);
      float height=(1.-abs(lane)*.076)*(72.+blast*52.);
      float trail=abs(rise-4.*age*(1.-age)*height);
      float spark=(1.-smoothstep(0.,6.,trail))*(1.-smoothstep(.06,.2,abs(fract(q.x/11.)-.5)));
      diffuseColor.rgb+=vec3(1.,.55,.12)*spark*heat;
      diffuseColor.a=max(diffuseColor.a,spark*heat);
    }
  } else if (uIsland.x < 1.5) {
    // Short reflections break up the surface without drawing continuous stripes
    // across the screen. The lake has a darker shelf at its distant shore.
    float ripple=sin(q.y*.57+t*.82+sin(q.x*.074+q.y*.19));
    float glint=smoothstep(.82,1.,ripple)*smoothstep(.4,.96,cos(q.x*.046+q.y*.59-t*.51));
    float channel=sin(q.y*.09+sin(q.x*.016+t*.2)+sin(q.x*.028-q.y*.05));
    float bank=-151.+7.*sin(q.x*.012)+3.*sin(q.x*.043);
    vec3 lake=mix(vec3(.32,.024,.039),vec3(.75,.096,.024),smoothstep(-.84,.7,channel));
    lake=mix(lake,vec3(.095,.035,.09),smoothstep(bank-18.,bank,q.y));
    diffuseColor.a*=1.-heat*smoothstep(bank-1.,bank+2.,q.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,lake,heat)+vec3(.29,.17,.08)*glint;
  } else {
    // Replace the treeline with an uneven rim of basalt and distant lava falls.
    float ridgeX=fract(vMapUv.x)*6.283185;
    float ridge=-209.+38.*sin(5.*ridgeX)+23.*cos(9.*ridgeX)+7.*floor(1.6*sin(37.*ridgeX));
    float rock=1.-smoothstep(ridge-1.,ridge+1.,q.y);
    float drops=sin(13.*ridgeX+.02*sin(q.y*.08));
    vec3 wall=vec3(.064,.021,.071)+.019*sin(68.*ridgeX);
    if(drops>.992) wall+=vec3(.64,.12,.02)*(.86+.14*sin(q.y*.13-t*3.));
    diffuseColor.rgb=mix(diffuseColor.rgb,wall,heat);
    diffuseColor.a=mix(diffuseColor.a,rock,heat);
  }
}`;

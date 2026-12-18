// The licensed hoof WAVs contain short sequences. Select individual contacts
// within each take so the rider hears the weight of the leg that just landed.
const surfaces = {
  ground: ['horse-surface-ground', [[0,.066],[.069,.064],[.171,.061]]],
  grass:  ['horse-surface-grass', [[0,.063],[.064,.059],[.137,.071],[.278,.063]]],
  sand:   ['horse-surface-muffled', [[0,.095],[.098,.093],[.224,.094]]],
  hard:   ['horse-surface-hall', [[0,.075],[.103,.081],[.212,.087]]]
};

// Project the strike relative to the horse onto the camera's right axis.
// Keep the centre open for dialogue, even for a long stride in a side view.
export function hoofPan(dx, dz, rightX, rightZ) {
  return Math.max(-.32, Math.min(.32, .31 * (dx * rightX + dz * rightZ)));
}

export function hoofStroke(surface, speed, contact, index) {
  const [id, strikes] = (surface==='water' ? surfaces.sand : surfaces[surface]) || surfaces.ground;
  const [offset, duration] = strikes[index % strikes.length];
  const motion = Math.min(1, Math.max(0,speed / 12));
  const force = contact?.strength ?? .78;
  const side = contact?.side ?? (index % 2 ? 1 : -1);
  return {
    id, offset, duration,
    gain: (.31 + .23 * motion) * (.45 + .55 * force),
    rate: (contact?.front ? 1.04 : .96) + .039*Math.sin(2.4*index),
    pan: contact?.pan ?? .16 * side
  };
}

// All clips are mono. A short envelope also removes cut-sample clicks on
// devices that resample to 44.1/48 kHz. Older Safari can use the mono path.
export function connectSample(ctx, source, output, buffer, options) {
  const { gain, rate = 1, offset = 0, duration = buffer.duration, pan = 0 } = options;
  const length = Math.min(buffer.duration - offset, duration);
  const start = ctx.currentTime;
  const volume = ctx.createGain();
  const panner = pan && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  source.buffer = buffer;
  source.playbackRate.value = rate;
  source.connect(volume);
  if (panner) {
    panner.pan.value = Math.max(-1,Math.min(1,pan));
    volume.connect(panner); panner.connect(output);
  } else volume.connect(output);
  const end = start + length / rate;
  volume.gain.setValueAtTime(0,start);
  volume.gain.linearRampToValueAtTime(gain,Math.min(end,start+.002));
  volume.gain.setValueAtTime(gain,Math.max(start+.002,end-.012));
  volume.gain.linearRampToValueAtTime(0,end);
  return {
    start() { source.start(start,offset,length); },
    disconnect() { volume.disconnect(); panner?.disconnect(); }
  };
}

// Air passing through the nostrils produces mostly filtered turbulence. A
// quiet exhale swells, flutters and falls away. This is original Foley.
export function createBreath(ctx, output) {
  let buffer, source, attachment, exertion = 0, untilBreath = 4.3, count = 0;
  function reset() {
    if (source) {
      source.onended = null;
      try { source.stop(); } catch {}
      source.disconnect(); attachment.disconnect();
    }
    source = attachment = null;
    untilBreath = 4.3; exertion = 0;
  }
  function tick(dt, speed) {
    if (!(dt > 0) || !ctx.createBuffer) return;
    const target = Math.min(1,speed/11);
    exertion += (target-exertion) * (1-Math.exp(-dt/(target>exertion ? 2.7 : 5.6)));
    untilBreath -= dt;
    if (untilBreath > 0 || source) return;
    ++count;
    untilBreath = 5.5 - 4.55*exertion + .24*Math.sin(count*2.3);
    if (!buffer) {
      buffer = ctx.createBuffer(1,18240,24000);
      const samples = buffer.getChannelData(0);
      let seed=143341, low=0, high=0;
      for (let i=0;i<samples.length;i++) {
        const t=i/samples.length;
        seed = (Math.imul(seed,1664525)+1013904223)>>>0;
        const noise=seed/2147483648-1;
        low+=.22*(noise-low); high+=.038*(noise-high);
        const envelope=Math.sin(Math.PI*t)**1.4 * (1-.55*t);
        const flutter=1+.15*Math.sin(39*t+14*t*t);
        samples[i]=1.65*(low-high)*envelope*flutter;
      }
    }
    source=ctx.createBufferSource();
    attachment=connectSample(ctx,source,output,buffer,{
      gain:.12+.19*exertion, rate:.87+.31*exertion+.036*Math.sin(count*1.9),pan:.06
    });
    // Chromium can deliver a second ended event for a duration-limited sample.
    // A delayed callback must never release the next breath after a reset.
    const playing = source;
    playing.onended = () => {
      if (source !== playing) return;
      playing.onended = null;
      playing.disconnect();
      attachment.disconnect();
      source = attachment = null;
    };
    attachment.start();
  }
  return {tick,reset};
}

export function createWaterImpact(ctx) {
  const splash=ctx.createBuffer(1,6480,24000);
  const data=splash.getChannelData(0);
  let seed=772091, smooth=0;
  for(let i=0;i<data.length;i++) {
    const t=i/24000;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const raw=seed/2147483648-1;
    smooth+=.18*(raw-smooth);
    const spray=(.64*smooth+.22*raw)*(1-Math.exp(-190*t))*Math.exp(-20*t);
    const drops=Math.sin(2*Math.PI*(450*t+5500*t*t))*.07*Math.exp(-21*Math.max(t-.042,0))*Math.min(1,Math.max(0,(t-.035)*120));
    data[i]=spray+drops;
  }
  return splash;
}

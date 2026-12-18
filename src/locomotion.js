// World units per second. The story's arrival radii and gait thresholds use
// these same units. Resolve momentum in small simulation steps on slow GPUs.
const limit = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const follow = (a, b, rate, dt) => a + (b - a) * -Math.expm1(-rate * dt);

export function ridingStride(speed, requested, grade, headingError, dt) {
  // Gather before a tight turn. At a standstill the rider can still turn
  // within a doorway or approach a friend without describing a broad arc.
  const corner = 1 - .71 * Math.sin(Math.min(Math.abs(headingError), Math.PI) / 2) ** 2;
  const slope = limit(1 - Math.max(grade, 0) * .43 + Math.max(-grade, 0) * .07, .69, 1.045);
  const target = requested * corner * slope;
  const rate = target > speed ? (speed < 3 ? 7.8 : 5.8) : 12.5;
  return speed + limit(target - speed, -rate * dt, rate * dt);
}

// Integrate a short run with a longer braking phase. The last stride ends
// exactly at the family, independent of how the browser splits the frames.
export function reunionStride(distance, elapsed) {
  if (distance <= 0) return { progress: 1, speed: 0 };
  const launch = .55, brake = .85;
  const cruise = Math.max(0, distance / 10 - (launch + brake) / 2);
  const peak = distance / (cruise + (launch + brake) / 2);
  const time = Math.max(0, elapsed);
  const left = launch + cruise + brake - time;
  if (left <= 0) return { progress: 1, speed: 0 };
  if (time < launch) {
    const speed = peak * time / launch;
    return { progress: .5 * speed * time / distance, speed };
  }
  if (left < brake) {
    const speed = peak * left / brake;
    return { progress: 1 - .5 * speed * left / distance, speed };
  }
  return { progress: (time - launch / 2) * peak / distance, speed: peak };
}

export function steerOnGround(heading, yawRate, desired, speed, dt) {
  const error = Math.atan2(Math.sin(desired-heading), Math.cos(desired-heading));
  const turnLimit = 3.8 - 2.18 * Math.min(1, speed / 12);
  const rate = follow(yawRate, limit(error * 5.2, -turnLimit, turnLimit), 10, dt);
  // A single long frame must never overshoot the target heading.
  const step = rate * dt;
  return heading + (Math.sign(step) === Math.sign(error) && Math.abs(step) > Math.abs(error) ? error : step);
}

export function balanceHorse(balance, acceleration, yawRate, speed, grounded, dt) {
  const lean = grounded ? limit(-Math.atan(speed * yawRate / 19), -.18, .18) : 0;
  const pitch = grounded ? limit(-acceleration * .0085, -.065, .095) : 0;
  balance.roll = follow(balance.roll, lean, 4.9, dt);
  balance.pitch = follow(balance.pitch, pitch, 5.8, dt);
}

// Grounded horses can brush past a trunk or the tip of a log. The velocity
// component along the outward normal determines a head-on collision.
export function grazingContact(dx,dz,nx,nz) {
  const length=Math.hypot(dx,dz);
  return length>0 && dx*nx+dz*nz>-.85*length;
}

// A horse can follow a grade lengthwise while keeping its ribcage much more
// upright across a bank. Resolve grade in travelling axes and soften only
// extreme values. The grounded rig absorbs the difference at individual feet.
export function ridingUp(normal, heading) {
  const sin = Math.sin(heading), cos = Math.cos(heading);
  function soften(grade, start, max) {
    const magnitude = Math.abs(grade);
    if (magnitude <= start) return grade;
    const room = max - start;
    return Math.sign(grade) * (start + room * Math.tanh((magnitude - start) / room));
  }
  const cross = soften((cos * normal.x - sin * normal.z) / normal.y, .16, .29);
  const along = soften((sin * normal.x + cos * normal.z) / normal.y, .31, .59);
  return normal.set(cross*cos + along*sin, 1, along*cos - cross*sin).normalize();
}

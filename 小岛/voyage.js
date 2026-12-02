'use strict';

const dockEntrance = [-9.22, 9.65];
const dockRadius = 1.48;
const heldDirections = new Set();
const touchDirections = new Map();
const directions = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const voyagePanel = document.querySelector('#voyage');
const voyageTitle = document.querySelector('#voyage-title');
const voyageHint = document.querySelector('#voyage-hint');
const steering = document.querySelector('#steering');
const retryVoyage = document.querySelector('#retry-voyage');

let voyage;
let parkedBoat;

function beginVoyage() {
  parkedBoat=undefined;
  voyage = {
    boat: {x: 9.8, z: -6.9, angle: 2.45},
    shark: {x: 12.18, z: -8.82, angle: 2.45},
    trail: [[9.8, -6.9]],
    state: 'ready',
    speed: 0,
    previousTime: undefined
  };
  voyagePanel.hidden = false;
  steering.hidden = false;
  retryVoyage.hidden = true;
  voyageTitle.textContent = '驶向小岛';
  voyageHint.textContent = '用方向键绕过小岛，驶向发光的码头。小心身后的鲨鱼！';
}

function endVoyage(state, now) {
  voyage.state = state;
  islandAudio.effect(state);
  voyage.finishedAt = now;
  steering.hidden = true;
  touchDirections.clear();
  if (state === 'docked') {
    parkedBoat={...voyage.boat};
    canvas.setAttribute('aria-label','已登岛。游艇停在木码头，图书馆位于上岸后靠左的草地。');
    voyageTitle.textContent = '安全登岛';
    voyageHint.textContent = '欢迎来到我的小岛！';
  } else {
    voyageTitle.textContent = '鲨鱼追上了游艇';
    voyageHint.textContent = '沿外海绕行，就能避开浅滩。';
    retryVoyage.hidden = false;
    retryVoyage.focus();
  }
}

function waterAt(x, z) {
  const ex = x / 9.6;
  const ez = z / 7;
  return Math.hypot(ex, ez) > coast(Math.atan2(ez, ex)) + .072;
}

function updateVoyage(now, entrance) {
  if (!voyage) return;
  const {boat, shark, trail, state} = voyage;
  if (state === 'docked') {
    if (now - voyage.finishedAt > 1900) {
      voyagePanel.hidden = true;
      voyage = undefined;
    }
    return;
  }
  if (state === 'caught' || entrance < .97) return;
  const active = key => Number(heldDirections.has(key) || [...touchDirections.values()].includes(key));
  const dx = active('ArrowRight') - active('ArrowLeft');
  const dz = active('ArrowDown') - active('ArrowUp');
  const directionLength = Math.hypot(dx, dz);
  if (state === 'ready' && !directionLength) return;
  voyage.state = 'sailing';
  const dt = Math.min(.05, (now - (voyage.previousTime ?? now - 16)) / 1000);
  voyage.previousTime = now;
  const oldX = boat.x;
  const oldZ = boat.z;
  if (directionLength) {
    const speed = 4.6 * dt / directionLength;
    const x = Math.max(-13.5, Math.min(12.8, oldX + dx * speed));
    const z = Math.max(-10.8, Math.min(10.5, oldZ + dz * speed));
    if (waterAt(x, z)) {
      boat.x = x;
      boat.z = z;
    } else if (waterAt(x, oldZ)) {
      boat.x = x;
    } else if (waterAt(oldX, z)) {
      boat.z = z;
    }
    const difference = Math.atan2(dz, dx) - boat.angle;
    boat.angle += Math.atan2(Math.sin(difference), Math.cos(difference)) * Math.min(1, dt * 9);
  }
  voyage.speed = Math.hypot(boat.x - oldX, boat.z - oldZ) / Math.max(dt, .001);
  const last = trail[trail.length - 1];
  if (Math.hypot(boat.x - last[0], boat.z - last[1]) >= .30) trail.push([boat.x, boat.z]);
  if (Math.hypot(boat.x - dockEntrance[0], boat.z - dockEntrance[1]) < dockRadius) {
    endVoyage('docked', now);
    return;
  }
  let pursuit = trail[0];
  while (trail.length > 1 && Math.hypot(pursuit[0] - shark.x, pursuit[1] - shark.z) < .3) {
    trail.shift();
    pursuit = trail[0];
  }
  if (trail.length === 1) pursuit = [boat.x, boat.z];
  const chaseX = pursuit[0] - shark.x;
  const chaseZ = pursuit[1] - shark.z;
  const distance = Math.hypot(chaseX, chaseZ);
  if (distance > .001) {
    const step = Math.min(distance, (voyage.speed > 1 ? 4.42 : 3.35) * dt);
    shark.x += chaseX / distance * step;
    shark.z += chaseZ / distance * step;
    shark.angle = Math.atan2(chaseZ, chaseX);
  }
  if (Math.hypot(boat.x - shark.x, boat.z - shark.z) < .92) endVoyage('caught', now);
}

function voyageModels(time) {
  if (!voyage && !parkedBoat) return null;
  const boat=parkedBoat??voyage.boat;
  const shark=parkedBoat?null:voyage.shark;
  return {
    boat: [boat.x, .12 + Math.sin(time * 2.7) * .027, boat.z, boat.angle],
    shark: shark?[shark.x, -.20, shark.z, shark.angle + Math.sin(time * 10) * .34]:null,
    wake: !parkedBoat && voyage.speed > .4 ? 1 : 0
  };
}

function clearSteering() {
  heldDirections.clear();
  touchDirections.clear();
  if (voyage?.state === 'sailing') voyage.state = 'ready';
}

window.addEventListener('keydown', event => {
  if (!voyage || !directions.includes(event.key)) return;
  event.preventDefault();
  heldDirections.add(event.key);
});
window.addEventListener('keyup', event => heldDirections.delete(event.key));
window.addEventListener('blur', clearSteering);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearSteering();
});
for (const button of steering.querySelectorAll('button')) {
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    touchDirections.set(event.pointerId, button.dataset.direction);
  });
  button.addEventListener('lostpointercapture', event => touchDirections.delete(event.pointerId));
}
retryVoyage.addEventListener('click', () => {
  clearSteering();
  beginVoyage();
  document.querySelector('#island').focus();
});

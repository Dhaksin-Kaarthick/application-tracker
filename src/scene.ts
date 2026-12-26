import {
  AmbientLight, CapsuleGeometry, Color, DirectionalLight, Fog, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera,
  Scene, WebGLRenderer,
} from 'three';

const SKY = '#140a22';
const STAGES = { saved: '#7d63d1', applied: '#3f62e8', interview: '#d9921a', offer: '#1f9d68' };
type Stage = keyof typeof STAGES;

// Each lane is someone's application moving through time: bars of different stages, end to end.
const LANES: { y: number; z: number; speed: number; bars: [Stage, number][] }[] = [
  { y: 12.5, z: -8, speed: 0.5, bars: [['applied', 17], ['interview', 9], ['offer', 5]] },
  { y: 8.4, z: -2, speed: 0.75, bars: [['saved', 5], ['applied', 14], ['interview', 8]] },
  { y: 4.6, z: -6, speed: 0.45, bars: [['applied', 20], ['offer', 7]] },
  { y: 0.8, z: 0, speed: 0.85, bars: [['applied', 12], ['interview', 10], ['offer', 5]] },
  { y: -3.2, z: -5, speed: 0.55, bars: [['saved', 6], ['applied', 18]] },
  { y: -7, z: 1, speed: 0.95, bars: [['applied', 15], ['interview', 7], ['saved', 4]] },
  { y: -11.2, z: -4, speed: 0.6, bars: [['interview', 12], ['offer', 6], ['applied', 13]] },
  { y: -15.5, z: -9, speed: 0.4, bars: [['applied', 19], ['saved', 7]] },
];
const RADIUS = 0.92;
const GAP = 0.55;
const FRAME = 1000 / 30;

export interface SceneHandle {
  setMoving(moving: boolean): void;
  dispose(): void;
}

/** Throws when the browser can't do WebGL. `onSlow` is called once if this computer can't keep up. */
export function startScene(canvas: HTMLCanvasElement, onSlow: () => void): SceneHandle {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  // The panels blur most of it, so full resolution on a phone would be wasted work.
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new Scene();
  scene.background = new Color(SKY);
  scene.fog = new Fog(SKY, 22, 46);
  const camera = new PerspectiveCamera(34, 1, 1, 90);

  // A key light from above, and a violet rim from below so the undersides glow instead of going black.
  scene.add(new HemisphereLight('#dcd2ff', '#2a1250', 1.1), new AmbientLight('#ffffff', 0.25));
  const key = new DirectionalLight('#ffffff', 2.6);
  key.position.set(-10, 16, 10);
  const rim = new DirectionalLight('#a06bff', 1.6);
  rim.position.set(12, -14, 4);
  scene.add(key, rim);

  const world = new Group();
  world.rotation.set(0.1, -0.34, 0.25);
  scene.add(world);

  const materials = Object.fromEntries(
    Object.entries(STAGES).map(([stage, color]) => [
      stage, new MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1 }),
    ]),
  ) as Record<Stage, MeshStandardMaterial>;
  const geometries = new Map<number, CapsuleGeometry>();
  const capsule = (size: number) => {
    const known = geometries.get(size) ?? new CapsuleGeometry(RADIUS, size, 6, 20);
    geometries.set(size, known);
    return known;
  };

  const lanes = LANES.map(({ y, z, speed, bars }, index) => {
    const group = new Group();
    const length = bars.reduce((sum, [, size]) => sum + size + 2 * RADIUS + GAP, 0);
    // Enough copies to fill the widest screen while one slides out of view.
    const copies = Math.ceil(80 / length) + 1;
    let x = 0;
    for (let copy = 0; copy < copies; copy++) {
      for (const [stage, size] of bars) {
        const bar = new Mesh(capsule(size), materials[stage]);
        bar.rotation.z = Math.PI / 2;
        bar.position.x = x + size / 2 + RADIUS;
        group.add(bar);
        x += size + 2 * RADIUS + GAP;
      }
    }
    group.position.set(0, y, z);
    world.add(group);
    return { group, y, length, start: -x / 2, speed, phase: index * 1.7 };
  });

  const aim = { x: 0, y: 0 };
  const eye = { x: 0, y: 0 };
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    aim.x = event.clientX / innerWidth - 0.5;
    aim.y = event.clientY / innerHeight - 0.5;
  };
  addEventListener('pointermove', onPointer, { passive: true });

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    draw(0);
  };

  let time = 6;
  function draw(seconds: number) {
    time += seconds;
    for (const lane of lanes) {
      lane.group.position.x = lane.start + ((time * lane.speed) % lane.length);
      lane.group.position.y = lane.y + Math.sin(time * 0.35 + lane.phase) * 0.35;
      lane.group.rotation.x = Math.sin(time * 0.25 + lane.phase) * 0.06;
    }
    // Ease towards the pointer; scrolling moves the camera down past the bars.
    const ease = Math.min(1, seconds * 2.5);
    eye.x += (aim.x - eye.x) * ease;
    eye.y += (aim.y - eye.y) * ease;
    const scroll = Math.min(scrollY / 900, 1.5);
    camera.position.set(eye.x * 7, -eye.y * 4 - scroll * 2.5, 31);
    camera.lookAt(0, -scroll * 1.5, 0);
    renderer.render(scene, camera);
  }

  let moving = false;
  let request = 0;
  let last = 0;
  let slow = 0;
  let watched = 0;
  const loop = (now: number) => {
    request = requestAnimationFrame(loop);
    const passed = now - last;
    if (passed < FRAME - 4) return;
    last = now;
    if (passed < 500 && watched < 150) {
      watched++;
      if (passed > 85) slow++;
      if (watched === 150 && slow > 60) onSlow();
    }
    draw(Math.min(passed, 100) / 1000);
  };
  const update = () => {
    cancelAnimationFrame(request);
    if (moving && document.visibilityState === 'visible') {
      last = performance.now();
      request = requestAnimationFrame(loop);
    }
  };
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', update);
  resize();

  return {
    setMoving(next) {
      moving = next;
      update();
    },
    dispose() {
      moving = false;
      update();
      removeEventListener('pointermove', onPointer);
      removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', update);
      for (const geometry of geometries.values()) geometry.dispose();
      for (const material of Object.values(materials)) material.dispose();
      renderer.dispose();
    },
  };
}

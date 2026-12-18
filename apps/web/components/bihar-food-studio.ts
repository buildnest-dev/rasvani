import { biharFoodShots, camera, closeupPose, foodPose, smoothstep } from '@/components/bihar-food-motion';
import { crumbsFor, loadFoodTexture, prepareTable } from '@/components/bihar-food-plate';
import { createFoodRenderer, createSoftwareFoodRenderer } from '@/components/bihar-food-renderer';

type FoodRenderer = NonNullable<ReturnType<typeof createFoodRenderer> | ReturnType<typeof createSoftwareFoodRenderer>>;
type PlayingShot = {
  draw: (elapsed: number) => boolean;
  dispose: () => void;
  start: number;
};

export function watchFoodStudio(scenes: NodeListOf<HTMLElement>) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!('IntersectionObserver' in window)) return;
  let renderer: FoodRenderer | null | undefined;
  let frame = 0, wakeup = 0, nextStart = 0;
  let disposed = false;
  const loading = new Set<HTMLElement>();
  const playing = new Map<HTMLElement, PlayingShot>();
  const inView = new Map<HTMLElement,number>();
  const nextPlay = new Map<HTMLElement,number>();

  function finish(scene: HTMLElement) {
    playing.get(scene)?.dispose();
    playing.delete(scene);
    delete scene.dataset.foodPlaying;
    scene.style.removeProperty('--food-stage');
  }

  function tick(now: number) {
    frame = 0;
    for (const [scene, shot] of playing) {
      if (now >= shot.start && !shot.draw(now - shot.start)) {
        finish(scene);
        nextPlay.set(scene,now + 1180);
      }
    }
    schedule();
  }

  async function start(scene: HTMLElement, engine: FoodRenderer) {
    const id = scene.dataset.foodMotion;
    const definition = id ? biharFoodShots[id] : undefined;
    const canvas = scene.querySelector<HTMLCanvasElement>('.bh-food-render');
    if (!id || !definition || !canvas) {
      nextPlay.set(scene,Infinity);
      return;
    }
    loading.add(scene);
    try {
      const texture = await loadFoodTexture(id,scene.dataset.foodTexture);
      if (disposed || preference.matches || document.hidden || !inView.has(scene)) return;
      const context = canvas.getContext('2d',{alpha:false});
      if (!context || !texture) {
        nextPlay.set(scene,Infinity);
        return;
      }
      const table = prepareTable(texture,definition);
      const crumbs = crumbsFor(id,definition,texture);
      const model = engine.load(id,texture,definition.pieces);
      if (!model) {
        nextPlay.set(scene,Infinity);
        return;
      }
      canvas.width = engine.type === 'webgl' ? 768 : 512;
      canvas.height = canvas.width * 3 / 4;
      scene.dataset.foodRenderer = engine.type;
      const duration = definition.seconds * 1000;
      playing.set(scene,{
        start: performance.now(),
        draw(elapsed) {
          if (elapsed >= duration) return false;
          const p = elapsed/duration;
          const view = camera(definition,p);
          const poses = definition.macro ? [closeupPose(definition,p)] :
            definition.pieces.map((piece,i) => foodPose(piece,p,definition,i));
          table(context,view,poses);
          crumbs(context,p,false);
          if (!model.draw(context,poses)) return false;
          crumbs(context,p,true);
          const weight = smoothstep(p/.067)*smoothstep((1-p)/.065);
          scene.style.setProperty('--food-stage',String(weight));
          scene.dataset.foodPlaying = p < .36 ? 'lift' : p < .67 ? 'airborne' : 'settle';
          return true;
        },
        dispose:model.dispose,
      });
    } catch {
      if (!disposed) nextPlay.set(scene,Infinity);
    } finally {
      loading.delete(scene);
      schedule();
    }
  }

  function schedule() {
    clearTimeout(wakeup);
    if (disposed || preference.matches || document.hidden) return;
    const now = performance.now();
    const concurrent = renderer?.type === 'software' ? 3 : 5;
    if (playing.size + loading.size < concurrent && inView.size) {
      // Older turns always go first, even in a tall viewport with several rows.
      let candidate: HTMLElement | undefined, earliest = Infinity;
      for (const [scene, visibility] of inView) {
        if (playing.has(scene) || loading.has(scene)) continue;
        const image = scene.querySelector('img');
        if (!image?.complete || !image.naturalWidth) continue;
        const next = nextPlay.get(scene) ?? 0;
        if (next < earliest || (next === earliest && candidate && visibility > (inView.get(candidate) ?? 0))) {
          candidate = scene;
          earliest = next;
        }
      }
      if (candidate) {
        const due = Math.max(nextStart,earliest);
        if (due <= now) {
          if (renderer === undefined) renderer = createFoodRenderer() ?? createSoftwareFoodRenderer();
          if (renderer) {
            nextStart = now + (playing.size ? 570 : 380);
            void start(candidate,renderer);
          }
        } else if (!playing.size) wakeup = window.setTimeout(schedule,due-now+8);
      }
    }
    if (!frame && playing.size) frame = requestAnimationFrame(tick);
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const scene = entry.target as HTMLElement;
      if (entry.intersectionRatio >= .34) inView.set(scene,entry.intersectionRatio);
      else {
        inView.delete(scene);
        nextPlay.delete(scene);
        finish(scene);
      }
    }
    schedule();
  },{threshold:[0,.34,.72,.98]});

  function updatePreference() {
    if (document.hidden || preference.matches) {
      playing.forEach((_,scene) => finish(scene));
      nextPlay.clear();
      nextStart = 0;
    }
    schedule();
  }

  scenes.forEach((scene) => {
    scene.querySelector('img')?.addEventListener('load',schedule);
    observer.observe(scene);
  });
  preference.addEventListener('change',updatePreference);
  document.addEventListener('visibilitychange',updatePreference);
  return () => {
    disposed = true;
    observer.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(wakeup);
    preference.removeEventListener('change',updatePreference);
    document.removeEventListener('visibilitychange',updatePreference);
    scenes.forEach((scene) => {
      scene.querySelector('img')?.removeEventListener('load',schedule);
      finish(scene);
    });
    renderer?.dispose();
  };
}

import * as THREE from "three";
import { cameras, clamp, type When } from "@/lib/day";
import { colourOf, type Lens } from "@/lib/lens";
import { airAt, moonAt, sunAt } from "./light";
import { ground, lay, loadPack, type Named, pave, raise, type Tile } from "./pack";
import * as S from "./shaders";
import { View } from "./view";

export type Moment = { minute: number; kind: When };
export const spots = cameras.map((c) => ground(c.lon, c.lat));

type Uniforms = Record<string, THREE.IUniform>;
/** The buildings of one tile in one picture; how many of them are drawn, from 0 to 1. */
type Part = { show: (share: number, away?: number) => void };

/** One side of the picture: its own hour, light, shadow and traffic. */
class Side {
  readonly sun = new THREE.Vector3();
  readonly moon = new THREE.Vector3();
  readonly place = cameras.map(() => new THREE.Vector4());
  readonly target: THREE.WebGLRenderTarget;
  readonly cast = new THREE.Matrix4();
  air = airAt(sunAt(720));
  private drawn = "";
  /** The ground the shadow covers: its middle and half its width. */
  reach = { x: 0, z: 0, wide: 0 };

  constructor(size: number) {
    this.target = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat });
    const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    depth.minFilter = depth.magFilter = THREE.LinearFilter;
    depth.compareFunction = THREE.LessEqualCompare; // the graphics card compares and softens by itself
    this.target.depthTexture = depth;
  }

  set({ minute, kind }: Moment, lens: Lens) {
    this.sun.copy(sunAt(minute));
    this.moon.copy(moonAt(minute));
    this.air = airAt(this.sun);
    cameras.forEach((_, i) => {
      const { colour, weight } = colourOf(lens, i, minute, kind, true);
      const c = new THREE.Color(colour);
      this.place[i].set(c.r, c.g, c.b, weight);
    });
  }

  /** Points the shadow at what is in view; false when the last one still holds. */
  aim(view: View, rise: number) {
    const reach = clamp(view.now.far * 1.05, 900, 10000);
    const grid = reach / 5;
    const [x, z] = [Math.round(view.now.x / grid) * grid, Math.round(view.now.z / grid) * grid];
    const step = Math.round(Math.log2(reach) * 3) / 3;
    const wide = 2 ** step;
    const key = [x, z, step, this.sun.x.toFixed(3), this.sun.y.toFixed(3), rise.toFixed(3)].join();
    if (key === this.drawn) return false;
    this.drawn = key;
    this.reach = { x, z, wide };
    const back = wide * 1.35 + 500;
    const eye = new THREE.OrthographicCamera(-wide, wide, wide, -wide, 1, back * 2);
    eye.position.set(x, 0, z).addScaledVector(this.sun, back);
    eye.up.set(0, 0, -1);
    eye.lookAt(x, 0, z);
    eye.updateMatrixWorld();
    this.cast.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    return true;
  }
}

export class City {
  readonly view = new View();
  readonly still: boolean;
  lens: Lens = "now";
  moments: [Moment, Moment] = [{ minute: 1060, kind: "work" }, { minute: 460, kind: "work" }];
  /** Where the picture is cut in two, from 0 to 1; null shows a single one. */
  cut: number | null = null;
  focus: { x: number; z: number } | null = null;
  pointer: { x: number; z: number } | null = null;
  /** Called after each drawn frame, with the map ready to say where things are on the screen. */
  onframe: (() => void) | null = null;

  names: { stations: Named[]; roads: Named[] } = { stations: [], roads: [] };
  private rail: THREE.Mesh | null = null;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private casting = new THREE.Scene();
  private sides: Side[];
  private shared: Uniforms;
  private blocks: { tile: Tile; ball: THREE.Sphere; seen: Part; cast: Part }[] = [];
  private frustum = new THREE.Frustum();
  private matrix = new THREE.Matrix4();
  /** Pixels for each point of the screen, at rest and while moving. */
  private sharp: number;
  private quick: number;
  /** Share of the buildings that are drawn. */
  private detail = 1;
  private raf = 0;
  private last = 0;
  private pace: number[] = [];
  /** The last step down, until the next look says whether it helped. */
  private tried: { mean: number; quick: number; detail: number } | null = null;
  private wait = 0;
  private calm = 0;
  private stirring = false;
  private rise = { from: 0, start: 0, long: 1 };
  private stale = true;
  private small: boolean;

  constructor(canvas: HTMLCanvasElement) {
    this.still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.small = Math.min(screen.width, screen.height) < 700;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the shaders finish the colour themselves
    this.sharp = Math.min(devicePixelRatio, this.small ? 2 : 1.75);
    this.quick = Math.min(this.sharp, 1.4);
    this.renderer.setPixelRatio(this.sharp);
    const size = this.small ? 2048 : 4096;
    this.sides = [new Side(size), new Side(size)];
    const v3 = () => ({ value: new THREE.Vector3() });
    this.shared = {
      uUnit: { value: 0.5 }, uSun: v3(), uSunColour: v3(), uSkyTop: v3(), uSkyLow: v3(), uAmbient: v3(), uLand: v3(), uEye: v3(),
      uNight: { value: 0 }, uHaze: { value: 0 }, uShade: { value: 0 }, uShadowMatrix: { value: new THREE.Matrix4() },
      uShadowMap: { value: null }, uFocus: { value: new THREE.Vector4(0, 0, 1, 0) }, uPointer: v3(), uRise: { value: 0 },
      uCast: { value: new THREE.Matrix4() }, uClock: { value: 40 }, uFlow: { value: 0.5 }, uPixel: { value: 0.001 },
      uPlace: { value: this.sides[0].place }, uUnproject: { value: new THREE.Matrix4() },
    };
  }

  private material(vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) {
    return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, side: THREE.DoubleSide, uniforms: this.shared, ...more });
  }

  async load(folder: string) {
    const pack = await loadPack(folder);
    this.shared.uUnit.value = pack.unit;
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, order: number, scene = this.scene) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      scene.add(mesh);
      return mesh;
    };
    // Buildings come first, then the sky and the ground, so that little is painted twice.
    const flat = { depthWrite: false };
    add(new THREE.PlaneGeometry(2, 2), this.material(S.skyVertex, S.skyFragment, flat), 1.5);
    const plain = (points: Int16Array | Float32Array, faces: Uint32Array | number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("corner", new THREE.BufferAttribute(points, 2));
      g.setIndex(new THREE.BufferAttribute(faces instanceof Uint32Array ? faces : new Uint32Array(faces), 1));
      return g;
    };
    const wide = 180000;
    add(plain(new Float32Array([-wide, -wide, wide, -wide, wide, wide, -wide, wide]), [0, 1, 2, 0, 2, 3]), this.material(S.flatVertex, S.landFragment(false), flat), 2);
    add(plain(pack.park, pack.parkFaces), this.material(S.flatVertex, S.landFragment(true), flat), 3);
    add(plain(pack.water, pack.waterFaces), this.material(S.flatVertex, S.waterFragment, flat), 4);

    const road = pave(pack, spots);
    const ribbon = new THREE.BufferGeometry();
    ribbon.setAttribute("spot", new THREE.BufferAttribute(road.spot, 4));
    ribbon.setAttribute("turn", new THREE.BufferAttribute(road.turn, 3));
    ribbon.setAttribute("near", new THREE.BufferAttribute(road.near, 4));
    ribbon.setIndex(new THREE.BufferAttribute(road.faces, 1));
    const roadVertex = S.roadVertex(cameras.length);
    add(ribbon, this.material(roadVertex, S.roadFragment(false), { ...flat, uniforms: { ...this.shared, uWide: { value: 1 } } }), 5);
    const glow = { ...flat, depthTest: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor };
    add(ribbon, this.material(roadVertex, S.roadFragment(true), { ...glow, uniforms: { ...this.shared, uWide: { value: 4.5 } } }), 6);
    const line = lay(pack);
    const track = new THREE.BufferGeometry();
    track.setAttribute("spot", new THREE.BufferAttribute(line.spot, 3));
    track.setAttribute("turn", new THREE.BufferAttribute(line.turn, 2));
    track.setAttribute("colour", new THREE.BufferAttribute(line.colour, 3));
    track.setIndex(new THREE.BufferAttribute(line.faces, 1));
    this.rail = add(track, this.material(S.railVertex, S.railFragment), 6);
    this.names = { stations: pack.stations, roads: pack.roads };
    this.stale = true;

    const tiles = await raise(pack, this.small ? 42000 : pack.size.length);
    const quad = new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3);
    const order = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
    const [wall, roof] = [this.material(S.wallVertex(false), S.wallFragment), this.material(S.roofVertex(false), S.roofFragment)];
    // The same buildings once more, only as deep as the sun sees them.
    const cast = { colorWrite: false };
    const [castWall, castRoof] = [this.material(S.wallVertex(true), S.shadowFragment, cast), this.material(S.roofVertex(true), S.shadowFragment, cast)];
    this.blocks = tiles.map((tile) => {
      const edge = new THREE.InstancedBufferAttribute(tile.edge, 4);
      const edgeTall = new THREE.InstancedBufferAttribute(tile.edgeTall, 2);
      const corner = new THREE.BufferAttribute(tile.roof, 2);
      const cornerTall = new THREE.BufferAttribute(tile.roofTall, 2);
      const faces = new THREE.BufferAttribute(tile.faces, 1);
      const pair = (scene: THREE.Scene, wallLook: THREE.Material, roofLook: THREE.Material) => {
        const walls = new THREE.InstancedBufferGeometry();
        walls.setAttribute("position", quad).setAttribute("edge", edge).setAttribute("tall", edgeTall).setIndex(order);
        const roofs = new THREE.BufferGeometry();
        roofs.setAttribute("corner", corner).setAttribute("tall", cornerTall).setIndex(faces);
        const meshes = [add(walls, wallLook, 0, scene), add(roofs, roofLook, 1, scene)];
        return {
          show(share: number, away = 0) {
            const n = Math.ceil(tile.buildings * share);
            walls.instanceCount = tile.wallsUpTo[n];
            roofs.setDrawRange(0, tile.facesUpTo[n]);
            meshes.forEach((mesh, i) => {
              mesh.visible = n > 0;
              // Nearest first, so that what stands behind costs nothing.
              mesh.renderOrder = i + Math.min(0.99, away / 1e5);
            });
          },
        };
      };
      const ball = new THREE.Sphere(new THREE.Vector3(tile.x, tile.tallest / 2, tile.z), Math.hypot(tile.reach, tile.tallest / 2));
      return { tile, ball, seen: pair(this.scene, wall, roof), cast: pair(this.casting, castWall, castRoof) };
    });
    this.stale = true;
  }

  /** Lets the buildings stand up over some seconds. */
  open(seconds: number) {
    this.rise = { from: 0, start: performance.now(), long: Math.max(1, seconds * 1000) };
    this.stale = true;
  }

  showRail(on: boolean) {
    if (this.rail) this.rail.visible = on;
    this.stale = true;
  }

  /** Says that something other than the eye has changed. */
  change() {
    this.sides.forEach((side, i) => (i === 0 || this.cut !== null) && side.set(this.moments[i], this.lens));
    this.stale = this.stirring = true;
  }
  touch() {
    this.stale = true;
  }

  resize(width: number, height: number) {
    this.view.resize(width, height);
    this.renderer.setSize(width, height, false);
    this.stale = true;
  }

  start() {
    let shown = 0;
    let stirred = 0;
    const frame = (time: number) => {
      this.raf = requestAnimationFrame(frame);
      const gap = time - this.last || 16;
      this.last = time;
      const rising = clamp((performance.now() - this.rise.start) / this.rise.long, 0, 1);
      const ms = Math.min(100, gap);
      const moving = this.view.step(ms, this.still);
      if (moving || this.stirring || rising < 1) stirred = time;
      this.stirring = false;
      const busy = time - stirred < 220;
      if (this.still && !moving && !this.stale && this.shared.uRise.value === rising && !this.sharpen(false)) return;
      // At rest only the water and the headlights move: half the frames are enough, and the picture is at its sharpest.
      if (!busy && !this.stale && time - shown < 30) return;
      this.stale = false;
      this.shared.uRise.value = rising;
      if (!this.still) this.shared.uClock.value += Math.min(100, time - shown) / 1000;
      this.sharpen(busy && !this.still);
      if (busy && !this.still) this.keepSmooth(gap, rising);
      this.draw(Math.min(100, time - shown));
      shown = time;
      this.onframe?.();
    };
    this.raf = requestAnimationFrame(frame);
  }

  /** Fewer pixels while the picture moves, all of them once it rests. True when that changed something. */
  private sharpen(moving: boolean) {
    const ratio = moving ? Math.min(this.quick, this.sharp) : this.sharp;
    if (Math.abs(ratio - this.renderer.getPixelRatio()) < 0.01) return false;
    this.renderer.setPixelRatio(ratio);
    return true;
  }

  /** Finds the sharpness, and then the number of buildings, that this machine can move at full speed. */
  private keepSmooth(gap: number, rising: number) {
    if (!this.blocks.length || rising < 1 || document.hidden || gap > 250) return;
    this.pace.push(gap);
    if (this.pace.length < 20) return;
    const mean = this.pace.reduce((a, b) => a + b, 0) / this.pace.length;
    this.pace = [];
    const tried = this.tried;
    this.tried = null;
    // When a step did not help, the map is not what is slow: take it back, and leave the picture alone for a while.
    if (tried && mean > tried.mean * 0.92) {
      [this.quick, this.detail] = [tried.quick, tried.detail];
      this.wait = 40;
    } else if (this.wait > 0) this.wait--;
    else if (mean > 20) {
      this.tried = { mean, quick: this.quick, detail: this.detail };
      this.calm = -24;
      if (this.quick > this.sharp * 0.6) this.quick = Math.max(this.sharp * 0.6, this.quick * 0.8);
      else this.detail = Math.max(0.35, this.detail * 0.75);
    } else if (mean < 18 && ++this.calm > 12) {
      // Fast for a long time: give back what was taken, last things first.
      this.calm = 0;
      if (this.detail < 1) this.detail = Math.min(1, this.detail / 0.75);
      else this.quick = Math.min(this.sharp, 1.4, this.quick / 0.8);
    }
  }

  /** Leaves out what is behind the eye, and the small buildings of the parts that are far away. */
  private choose() {
    const { camera } = this.view;
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { ball, seen } of this.blocks) {
      if (!this.frustum.intersectsSphere(ball)) {
        seen.show(0);
        continue;
      }
      const away = Math.max(0, camera.position.distanceTo(ball.center) - ball.radius);
      seen.show(Math.min(1, (6500 / Math.max(1, away)) ** 1.5) * this.detail, away);
    }
  }

  private draw(ms: number) {
    const { renderer, shared, view } = this;
    const ease = this.still ? 1 : 1 - Math.exp(-ms / 220);
    const focus = shared.uFocus.value as THREE.Vector4;
    if (this.focus) focus.set(this.focus.x, this.focus.z, 420, focus.w + (1 - focus.w) * ease);
    else focus.w += -focus.w * ease;
    const pointer = shared.uPointer.value as THREE.Vector3;
    if (this.pointer) pointer.set(this.pointer.x, this.pointer.z, pointer.z + (1 - pointer.z) * ease);
    else pointer.z += -pointer.z * ease;
    shared.uEye.value.copy(view.camera.position);
    shared.uHaze.value = 1 / clamp(view.now.far * 2.2, 9000, 26000);
    shared.uPixel.value = (2 * Math.tan((view.camera.fov * Math.PI) / 360)) / view.size.height;
    shared.uUnproject.value.multiplyMatrices(view.camera.matrixWorld, view.camera.projectionMatrixInverse);

    this.choose();
    const { width, height } = view.size;
    const cut = this.cut === null ? width : Math.round(width * this.cut);
    this.sides.forEach((side, i) => {
      if (i === 1 && this.cut === null) return;
      const shade = clamp((side.sun.y - 0.03) / 0.08, 0, 1);
      renderer.initRenderTarget(side.target); // an empty shadow has to exist before anything may ask it
      if (this.blocks.length && shade > 0 && side.aim(view, shared.uRise.value)) {
        const { x, z, wide } = side.reach;
        for (const { tile, cast } of this.blocks) {
          const near = Math.max(Math.abs(tile.x - x), Math.abs(tile.z - z)) < wide * 1.5 + tile.reach;
          cast.show(near ? (wide > 3000 ? 0.45 : 1) * this.detail : 0);
        }
        shared.uCast.value.copy(side.cast);
        shared.uShadowMap.value = null;
        renderer.setRenderTarget(side.target);
        renderer.setScissorTest(false);
        renderer.clear();
        renderer.render(this.casting, view.camera);
        renderer.setRenderTarget(null);
      }
      const { air } = side;
      const put = (name: string, c: THREE.Color) => shared[name].value.set(c.r, c.g, c.b);
      put("uSkyTop", air.top);
      put("uSkyLow", air.low);
      put("uAmbient", air.ambient);
      put("uSunColour", air.sun);
      put("uLand", air.land);
      shared.uSun.value.copy(side.sun.y > -0.06 ? side.sun : side.moon);
      shared.uNight.value = air.night;
      shared.uShade.value = this.blocks.length ? shade : 0;
      shared.uShadowMatrix.value.copy(side.cast);
      shared.uShadowMap.value = side.target.depthTexture;
      shared.uPlace.value = side.place;
      renderer.setScissorTest(this.cut !== null);
      if (i === 0) renderer.setScissor(0, 0, cut, height);
      else renderer.setScissor(cut, 0, width - cut, height);
      renderer.clear();
      renderer.render(this.scene, view.camera);
    });
  }

  get built() {
    return this.blocks.length > 0;
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.sides.forEach((side) => side.target.dispose());
    this.renderer.dispose();
  }
}

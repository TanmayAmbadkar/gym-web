// Draws a MuJoCo model with three.js: same geometry, colours, textures and default camera as Gymnasium's
// viewer. It is a different rasteriser, so pixels are close to rgb_array frames from Python, not identical.
import * as THREE from '../vendor/three.module.min.js';
THREE.ColorManagement.enabled = false;

const median = (a) => {
  a = [...a].sort((x, y) => x - y);
  const h = a.length >> 1;
  return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2;
};
const rad = Math.PI / 180;

export class Renderer {
  constructor(canvas) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 400);
    this.camera.up.set(0, 0, 1);
    this.follow = true;
    this.scene = null;
  }
  setSize(w, h) {
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  load(env) {
    this.dispose();
    const u = (this.env = env.unwrapped);
    const m = u.model;
    const s = (this.scene = new THREE.Scene());
    s.background = this._sky(m) ?? new THREE.Color(0x0d2036);
    s.add(new THREE.AmbientLight(0xffffff, 0.42 * Math.PI));
    this.sun = new THREE.DirectionalLight(0xffffff, 0.62 * Math.PI);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -5e-4;
    this.reach = Math.max(1.2, Math.min(4, m.stat.extent * 1.2));
    Object.assign(this.sun.shadow.camera, {
      left: -this.reach,
      right: this.reach,
      top: this.reach,
      bottom: -this.reach,
      near: 0.1,
      far: 30,
    });
    s.add(this.sun, this.sun.target);
    this.fill = new THREE.DirectionalLight(0xffffff, 0.22 * Math.PI);
    s.add(this.fill, this.fill.target);
    this.meshes = [];
    for (let g = 0; g < m.ngeom; g++) {
      const mesh = m.geom_group[g] < 3 && this._geom(m, g);
      if (mesh) {
        mesh.matrixAutoUpdate = false;
        s.add(mesh);
      }
      this.meshes.push(mesh || null);
    }
    this.resetCamera();
  }
  _texture(m, t, face = 0, faces = 1) {
    const w = m.tex_width[t];
    const h = m.tex_height[t] / faces;
    const c = m.tex_nchannel[t];
    const src = m.tex_data;
    const o = Number(m.tex_adr[t]) + face * w * h * c;
    const px = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      for (let k = 0; k < 3; k++) px[4 * i + k] = src[o + c * i + Math.min(k, c - 1)];
      px[4 * i + 3] = 255;
    }
    const T = new THREE.DataTexture(px, w, h);
    T.needsUpdate = true;
    return T;
  }
  _sky(m) {
    for (let t = 0; t < m.ntex; t++)
      if (m.tex_type[t] === 2) {
        const faces = m.tex_height[t] / m.tex_width[t];
        if (faces !== 6) return null;
        const c = new THREE.CubeTexture([0, 1, 2, 3, 4, 5].map((f) => this._texture(m, t, f, 6)));
        c.format = THREE.RGBAFormat;
        c.magFilter = c.minFilter = THREE.LinearFilter;
        c.generateMipmaps = false;
        c.needsUpdate = true;
        this.skyRotation = new THREE.Euler(Math.PI / 2, 0, 0);
        return c;
      }
    return null;
  }
  _geom(m, g) {
    const type = m.geom_type[g];
    const [a, b, c] = m.geom_size.slice(3 * g, 3 * g + 3);
    const mat = m.geom_matid[g];
    let rgba = [...m.geom_rgba.slice(4 * g, 4 * g + 4)];
    if (mat >= 0 && rgba.every((v, i) => v === [0.5, 0.5, 0.5, 1][i]))
      rgba = [...m.mat_rgba.slice(4 * mat, 4 * mat + 4)];
    if (rgba[3] === 0) return null;
    const R = m.mat_texid ? m.mat_texid.length / Math.max(1, m.nmat) : 1;
    const tex = mat < 0 ? -1 : (m.mat_texid.slice(R * mat, R * mat + R).find((t) => t >= 0) ?? -1);
    const p = { transparent: rgba[3] < 1, opacity: rgba[3], specular: 0x333333, shininess: 40 };
    let G;
    if (type === 0) {
      const X = a || 100;
      const Y = b || 100;
      G = new THREE.PlaneGeometry(2 * X, 2 * Y);
      if (tex >= 0 && m.tex_type[tex] === 0) {
        const T = (p.map = this._texture(m, tex));
        const [rx, ry] = m.mat_texrepeat.slice(2 * mat, 2 * mat + 2);
        const uni = m.mat_texuniform[mat];
        T.wrapS = T.wrapT = THREE.RepeatWrapping;
        T.repeat.set(uni ? rx * X : rx, uni ? ry * Y : ry);
        T.magFilter = THREE.LinearFilter;
        T.minFilter = THREE.LinearMipmapLinearFilter;
        T.generateMipmaps = true;
        T.anisotropy = 8;
      }
      p.specular = 0x000000;
      p.side = THREE.DoubleSide;
    } else if (type === 2) G = new THREE.SphereGeometry(a, 32, 20);
    else if (type === 3) G = new THREE.CapsuleGeometry(a, 2 * b, 12, 28).rotateX(Math.PI / 2);
    else if (type === 4) G = new THREE.SphereGeometry(1, 32, 20).scale(a, b, c);
    else if (type === 5) G = new THREE.CylinderGeometry(a, a, 2 * b, 40).rotateX(Math.PI / 2);
    else if (type === 6) G = new THREE.BoxGeometry(2 * a, 2 * b, 2 * c);
    else return null; // no Gymnasium model uses meshes or height fields
    if (tex >= 0 && m.tex_type[tex] === 1) {
      // flat cube texture: multiply by its colour
      const o = Number(m.tex_adr[tex]) + 3 * (m.tex_width[tex] * 20 + 20);
      rgba = rgba.map((v, i) => (i < 3 ? (v * m.tex_data[o + i]) / 255 : v));
    }
    p.color = new THREE.Color(rgba[0], rgba[1], rgba[2]);
    const mesh = new THREE.Mesh(G, new THREE.MeshPhongMaterial(p));
    mesh.castShadow = type !== 0;
    mesh.receiveShadow = true;
    return mesh;
  }
  /** Gymnasium's default free camera, with default_camera_config applied on top. */
  resetCamera() {
    const u = this.env;
    const x = u.data.geom_xpos;
    const n = u.model.ngeom;
    const c = u.default_camera_config ?? {};
    const at =
      c.lookat ?? [0, 1, 2].map((k) => median(Array.from({ length: n }, (_, i) => x[3 * i + k])));
    this.cam = {
      lookat: [...at],
      distance: c.distance ?? u.model.stat.extent,
      azimuth: 90,
      elevation: c.elevation ?? -45,
    };
    this.body = Math.max(1, c.trackbodyid ?? 1);
    this.anchor = this._com();
  }
  _com() {
    const i = 3 * this.body;
    return [...this.env.data.subtree_com.slice(i, i + 3)];
  }
  orbit(dx, dy) {
    this.cam.azimuth -= dx * 180;
    this.cam.elevation = Math.max(-89, Math.min(20, this.cam.elevation - dy * 120));
  }
  zoom(f) {
    this.cam.distance = Math.max(0.15, Math.min(60, this.cam.distance * f));
  }
  update() {
    const { data: d } = this.env;
    const x = d.geom_xpos;
    const r = d.geom_xmat;
    this.meshes.forEach((mesh, g) => {
      if (!mesh) return;
      const i = 3 * g;
      const j = 9 * g;
      mesh.matrix.set(
        r[j],
        r[j + 1],
        r[j + 2],
        x[i],
        r[j + 3],
        r[j + 4],
        r[j + 5],
        x[i + 1],
        r[j + 6],
        r[j + 7],
        r[j + 8],
        x[i + 2],
        0,
        0,
        0,
        1,
      );
      mesh.matrixWorldNeedsUpdate = true;
    });
    const { lookat, distance, azimuth, elevation } = this.cam;
    const off = [0, 0, 0];
    if (this.follow) {
      const c = this._com();
      for (const k of [0, 1]) off[k] = c[k] - this.anchor[k];
    }
    const t = lookat.map((v, k) => v + off[k]);
    const ce = Math.cos(elevation * rad);
    const se = Math.sin(elevation * rad);
    const ca = Math.cos(azimuth * rad);
    const sa = Math.sin(azimuth * rad);
    this.camera.position.set(
      t[0] - distance * ce * ca,
      t[1] - distance * ce * sa,
      t[2] - distance * se,
    );
    this.camera.lookAt(...t);
    this.sun.position.set(t[0] - 2, t[1] - 3, t[2] + 9);
    this.sun.target.position.set(...t);
    this.fill.position.copy(this.camera.position);
    this.fill.target.position.set(...t);
    if (this.skyRotation) this.scene.backgroundRotation.copy(this.skyRotation);
    this.gl.render(this.scene, this.camera);
  }
  /** env.render() for render_mode='rgb_array': height x width x 3, top row first. */
  rgb_array(width = 480, height = 480) {
    const T = new THREE.WebGLRenderTarget(width, height, { samples: 4 });
    const px = new Uint8Array(width * height * 4);
    const out = new Uint8Array(width * height * 3);
    const asp = this.camera.aspect;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.gl.setRenderTarget(T);
    this.update();
    this.gl.readRenderTargetPixels(T, 0, 0, width, height, px);
    this.gl.setRenderTarget(null);
    this.camera.aspect = asp;
    this.camera.updateProjectionMatrix();
    T.dispose();
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        for (let k = 0; k < 3; k++)
          out[3 * (y * width + x) + k] = px[4 * ((height - 1 - y) * width + x) + k];
    return out;
  }
  /** Frees the WebGL context too. Browsers allow only about 16 at once. */
  destroy() {
    this.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
  dispose() {
    this.scene?.traverse((o) => {
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.dispose?.();
    });
    this.scene?.background?.dispose?.();
    this.scene = null;
    this.skyRotation = null;
  }
}

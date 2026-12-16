// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Backdrops for the 3D view: photographed panoramas from Poly Haven (polyhaven.com), CC0, shrunk to
// 2048 x 1024 (see NOTICE.md). When one is picked, the viewer draws it into the six faces of a cube map.
// The model's own shading doesn't change with the scene, so filament colours look the same in all.

/**
 * In menu order. 'plain' is the theme's own background. file: assets/scenes/<file>.jpg; title and by
 * are for the credits. turn: the direction the middle of the panorama faces, in degrees anticlockwise
 * from +X (the viewer's default camera looks towards about 58 degrees).
 */
export const SCENES = [
  { id: 'plain', name: 'Plain' },
  { id: 'studio', name: 'Studio', file: 'studio_small_08', title: 'Studio Small 08', by: 'Sergej Majboroda', turn: 0 },
  { id: 'woodland', name: 'Woodland', file: 'forest_slope', title: 'Forest Slope', by: 'Andreas Mischok', turn: 0 },
  { id: 'rainforest', name: 'Rainforest', file: 'rainforest_trail', title: 'Rainforest Trail', by: 'Dimitrios Savva and Jarod Guest', turn: 0 },
  { id: 'grassland', name: 'Grassland', file: 'meadow_2', title: 'Meadow 2', by: 'Sergej Majboroda', turn: 0 },
  { id: 'desert', name: 'Desert', file: 'goegap', title: 'Goegap', by: 'Greg Zaal', turn: 0 },
  { id: 'rocky', name: 'Rocky slope', file: 'kloppenheim_06', title: 'Kloppenheim 06', by: 'Greg Zaal', turn: 0 },
  { id: 'snowfield', name: 'Snowfield', file: 'snowy_field', title: 'Snowy Field', by: 'Andreas Mischok', turn: 0 },
  { id: 'city', name: 'City', file: 'urban_street_01', title: 'Urban Street 01', by: 'Andreas Mischok', turn: 0 },
  { id: 'golden', name: 'Golden hour', file: 'spruit_sunrise', title: 'Spruit Sunrise', by: 'Greg Zaal', turn: 0 },
];
/** Not in the menu: one colour per axis, a white horizon and a black line towards +X, to check the cube
 * map's directions against the bed's axes (red X, green Y). Open the page with ?scene=axes. */
const AXES = { id: 'axes', name: 'Axes', axes: true };
export const SCENE_BY_ID = Object.fromEntries([...SCENES, AXES].map((s) => [s.id, s]));
export const sceneUrl = (s) => `assets/scenes/${s.file}.jpg`;

export const SCENE_VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

// Draws cube face uFace, uSize texels square, with 2 x 2 samples a texel. faceDir inverts the GPU's
// own cube map lookup, so the face's texel for direction d is the one texture(cube, d) reads.
const FACE = (body) => `#version 300 es
precision highp float;
uniform int uFace;
uniform float uSize;
uniform float uTurn;
uniform float uLods;
uniform sampler2D uPano;
out vec4 outColor;
const float PI = 3.14159265358979;
vec3 faceDir(vec2 st) {
  float s = st.x, t = st.y;
  if (uFace == 0) return vec3(1.0, -t, -s);
  if (uFace == 1) return vec3(-1.0, -t, s);
  if (uFace == 2) return vec3(s, 1.0, t);
  if (uFace == 3) return vec3(s, -1.0, -t);
  if (uFace == 4) return vec3(s, -t, 1.0);
  return vec3(-s, -t, -1.0);
}
vec3 colourAt(vec3 d) {${body}}
void main() {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1), float(i >> 1)) * 0.5 - 0.25;
    c += colourAt(normalize(faceDir((gl_FragCoord.xy + o) / uSize * 2.0 - 1.0)));
  }
  outColor = vec4(c * 0.25, 1.0);
}`;

/** A panorama: longitude across, the zenith at the top row; seen from inside, so left to right is
 * clockwise. Towards the poles a texel spans more of the panorama, so it reads a smaller mip level. */
export const PANO_FS = FACE(`
  float az = atan(d.y, d.x), el = asin(clamp(d.z, -1.0, 1.0));
  vec2 uv = vec2(fract(0.5 - (az - uTurn) / (2.0 * PI)), 0.5 - el / PI);
  return textureLod(uPano, uv, clamp(0.5 * log2(1.0 / max(cos(el), 1e-3)), 0.0, uLods)).rgb;
`);

export const AXES_FS = FACE(`
  vec3 a = abs(d), c;
  if (a.x >= a.y && a.x >= a.z) c = d.x > 0.0 ? vec3(0.9, 0.2, 0.2) : vec3(0.2, 0.75, 0.75);
  else if (a.y >= a.z) c = d.y > 0.0 ? vec3(0.25, 0.75, 0.3) : vec3(0.75, 0.3, 0.75);
  else c = d.z > 0.0 ? vec3(0.25, 0.4, 0.9) : vec3(0.85, 0.8, 0.3);
  if (abs(d.z) < 0.01) c = vec3(1.0);
  if (abs(d.y) < 0.01 && d.x > 0.0) c = vec3(0.0);
  return c;
`);

// 표면 질감: 이미지 파일 없이 셰이더에서 월드 좌표로 무늬를 그린다.
// 상자 크기가 제각각이어도 무늬 크기가 같게 보이도록 UV 대신 월드 위치를 쓴다.
//   build  = 윗면은 돌판(줄눈), 옆면은 세로 나무판 + 결
//   roof   = 기와 줄(가로 골) + 세로 이음
//   ground = 흙 얼룩 + 드문드문 자갈
//   shoji  = 장지문 격자
import * as THREE from 'three';

export type SurfaceKind = 'build' | 'roof' | 'ground' | 'shoji';

const NOISE = /* glsl */ `
varying vec3 vSurfW;
varying vec3 vSurfN;
float sHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sNoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), u.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float sFbm(vec2 p){ return sNoise(p) * 0.55 + sNoise(p * 2.3) * 0.3 + sNoise(p * 5.1) * 0.15; }
/** 줄눈: 칸 경계에서 0, 안쪽은 1 */
float sLine(float x, float w){ float f = fract(x); return smoothstep(0.0, w, f) * smoothstep(0.0, w, 1.0 - f); }
`;

const PATTERN: Record<SurfaceKind, string> = {
  build: /* glsl */ `
    vec3 n = abs(vSurfN);
    float k = 1.0;
    if (n.y > 0.6) {
      // 돌판: 1.6m 칸, 줄마다 반 칸 어긋나게
      vec2 p = vSurfW.xz / 1.6;
      p.x += step(1.0, mod(floor(p.y), 2.0)) * 0.5;
      float tile = sHash(floor(p));
      k = mix(0.55, 1.0, sLine(p.x, 0.04) * sLine(p.y, 0.04)) * (0.82 + tile * 0.3) * (0.85 + sFbm(vSurfW.xz * 1.7) * 0.3);
    } else {
      // 세로 나무판 0.32m + 결
      float u = n.x > n.z ? vSurfW.z : vSurfW.x;
      float plank = u / 0.32;
      float grain = sNoise(vec2(plank * 3.0, vSurfW.y * 0.6)) * 0.5 + sNoise(vec2(floor(plank) * 7.0, vSurfW.y * 9.0)) * 0.15;
      k = mix(0.6, 1.0, sLine(plank, 0.06)) * (0.78 + grain * 0.4) * (0.9 + sHash(vec2(floor(plank), 3.0)) * 0.2);
    }
    diffuseColor.rgb *= k;
  `,
  roof: /* glsl */ `
    // 기와: 0.32m마다 가로 골, 0.26m마다 세로 이음
    float row = vSurfW.y / 0.32;
    float u = (abs(vSurfN.x) > abs(vSurfN.z) ? vSurfW.z : vSurfW.x) / 0.26;
    float ridge = 0.65 + 0.35 * smoothstep(0.0, 0.7, fract(row));
    float k = ridge * mix(0.7, 1.0, sLine(u, 0.1)) * (0.85 + sFbm(vSurfW.xz * 2.0) * 0.25);
    diffuseColor.rgb *= k;
  `,
  ground: /* glsl */ `
    float big = sFbm(vSurfW.xz * 0.08);
    float mid = sFbm(vSurfW.xz * 0.6);
    vec2 c = vSurfW.xz / 0.9;
    float pebble = step(0.86, sHash(floor(c))) * smoothstep(0.42, 0.25, length(fract(c) - 0.5));
    float k = (0.7 + big * 0.45) * (0.85 + mid * 0.3) + pebble * 0.35;
    diffuseColor.rgb *= k;
  `,
  shoji: /* glsl */ `
    // 장지문: 가로 0.3m × 세로 0.45m 격자, 살은 어둡게
    vec3 n = abs(vSurfN);
    float u = (n.x > n.z ? vSurfW.z : vSurfW.x) / 0.3;
    float v = vSurfW.y / 0.45;
    float frame = sLine(u, 0.08) * sLine(v, 0.06);
    diffuseColor.rgb *= mix(0.25, 1.0, frame);
    totalEmissiveRadiance *= mix(0.15, 1.0, frame);
  `,
};

/** MeshStandardMaterial에 무늬를 덧입힌다 (InstancedMesh 지원) */
export function surface(mat: THREE.MeshStandardMaterial, kind: SurfaceKind) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSurfW;\nvarying vec3 vSurfN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 sw = vec4(transformed, 1.0);
          vec3 sn = objectNormal;
          #ifdef USE_INSTANCING
            sw = instanceMatrix * sw;
            sn = mat3(instanceMatrix) * sn;
          #endif
          vSurfW = (modelMatrix * sw).xyz;
          vSurfN = normalize(mat3(modelMatrix) * sn);
        }`,
      );
    const fragHook = kind === 'shoji' ? '#include <emissivemap_fragment>' : '#include <color_fragment>';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace(fragHook, `${fragHook}\n{${PATTERN[kind]}}`);
  };
  mat.customProgramCacheKey = () => `surface-${kind}`;
  return mat;
}

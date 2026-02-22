import * as THREE from "three";
export const MAX_CHAIN_SEGMENTS = 48;
type DissolveUniforms = {
  uTime: { value: number };
  uOpacity: { value: number };
  uStepCount: { value: number };
  uDensityBoost: { value: number };
  uThreshold: { value: number };
  uNoiseScale: { value: number };
  uNoiseContrast: { value: number };
  uDotScale: { value: number };
  uDotStrength: { value: number };
  uStrandScale: { value: number };
  uStrandStrength: { value: number };
  uFlow: { value: THREE.Vector3 };
  uLightDir: { value: THREE.Vector3 };
  uLightColor: { value: THREE.Color };
  uLightEnabled: { value: number };
  uAmbient: { value: number };
  uLightStrength: { value: number };
  uRimStrength: { value: number };
  uSpecStrength: { value: number };
  uModel: { value: THREE.Matrix4 };
  uViewProj: { value: THREE.Matrix4 };
  uCameraPosLocal: { value: THREE.Vector3 };
  uVolumeTex: { value: THREE.Data3DTexture };
  uBaseColor: { value: THREE.Color };
  uAccentColor: { value: THREE.Color };
  uDissolveEnabled: { value: number };
  uDissolveRadius: { value: number };
  uDissolveSoftness: { value: number };
  uDissolveStrength: { value: number };
  uDissolveGlow: { value: number };
  uPovDissolveEnabled: { value: number };
  uPovDissolveInner: { value: number };
  uPovDissolveOuter: { value: number };
  uPovDissolveStrength: { value: number };
  uPovDissolveGlow: { value: number };
  uPovLookAhead: { value: number };
  uCameraForwardLocal: { value: THREE.Vector3 };
  uChainSegmentCount: { value: number };
  uChainSegA: { value: THREE.Vector3[] };
  uChainSegB: { value: THREE.Vector3[] };
};
export type TopologyVolumeDissolveMaterial = THREE.ShaderMaterial & {
  uniforms: DissolveUniforms;
};
const vertexShader = /* glsl */ `
  out vec3 vLocalPos;
  out vec3 vWorldPos;
  void main() {
    vLocalPos = position;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPos = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const fragmentShader = /* glsl */ `
  precision highp float;
  precision highp sampler3D;
  #define MAX_CHAIN_SEGMENTS ${MAX_CHAIN_SEGMENTS}
  uniform float uTime;
  uniform float uOpacity;
  uniform float uStepCount;
  uniform float uDensityBoost;
  uniform float uThreshold;
  uniform float uNoiseScale;
  uniform float uNoiseContrast;
  uniform float uDotScale;
  uniform float uDotStrength;
  uniform float uStrandScale;
  uniform float uStrandStrength;
  uniform vec3 uFlow;
  uniform vec3 uLightDir;
  uniform vec3 uLightColor;
  uniform float uLightEnabled;
  uniform float uAmbient;
  uniform float uLightStrength;
  uniform float uRimStrength;
  uniform float uSpecStrength;
  uniform mat4 uModel;
  uniform mat4 uViewProj;
  uniform vec3 uCameraPosLocal;
  uniform sampler3D uVolumeTex;
  uniform vec3 uBaseColor;
  uniform vec3 uAccentColor;
  uniform float uDissolveEnabled;
  uniform float uDissolveRadius;
  uniform float uDissolveSoftness;
  uniform float uDissolveStrength;
  uniform float uDissolveGlow;
  uniform float uPovDissolveEnabled;
  uniform float uPovDissolveInner;
  uniform float uPovDissolveOuter;
  uniform float uPovDissolveStrength;
  uniform float uPovDissolveGlow;
  uniform float uPovLookAhead;
  uniform vec3 uCameraForwardLocal;
  uniform int uChainSegmentCount;
  uniform vec3 uChainSegA[MAX_CHAIN_SEGMENTS];
  uniform vec3 uChainSegB[MAX_CHAIN_SEGMENTS];
  in vec3 vLocalPos;
  in vec3 vWorldPos;
  out vec4 outColor;
  bool rayBoxIntersect(vec3 ro, vec3 rd, out float tNear, out float tFar) {
    vec3 invDir = 1.0 / rd;
    vec3 t0 = (vec3(-0.5) - ro) * invDir;
    vec3 t1 = (vec3(0.5) - ro) * invDir;
    vec3 tMin = min(t0, t1);
    vec3 tMax = max(t0, t1);
    tNear = max(max(tMin.x, tMin.y), tMin.z);
    tFar = min(min(tMax.x, tMax.y), tMax.z);
    return tFar > max(tNear, 0.0);
  }
  float hash13(vec3 p) {
    return fract(sin(dot(p, vec3(127.1, 311.7, 191.9))) * 43758.5453123);
  }
  vec3 hash33(vec3 p) {
    return vec3(
      hash13(p + vec3(17.0, 37.0, 11.0)),
      hash13(p + vec3(47.0, 13.0, 23.0)),
      hash13(p + vec3(29.0, 19.0, 41.0))
    );
  }
  float valueNoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);
    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);
    return mix(nxy0, nxy1, u.z);
  }
  float fbm3(vec3 p) {
    float total = 0.0;
    float amp = 0.64;
    total += valueNoise3(p) * amp;
    p = p * 2.01 + vec3(13.0, 5.0, 17.0);
    amp *= 0.5;
    total += valueNoise3(p) * amp;
    return total;
  }
  float worleyDots(vec3 p) {
    vec3 q = p * uDotScale;
    vec3 cell = floor(q);
    vec3 f = fract(q);
    float minDist = 10.0;
    for (int z = -1; z <= 1; z++) {
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec3 offset = vec3(float(x), float(y), float(z));
          vec3 feature = offset + hash33(cell + offset);
          float d = length(feature - f);
          minDist = min(minDist, d);
        }
      }
    }
    return 1.0 - smoothstep(0.075, 0.102, minDist);
  }
  float sampleFieldDensity(vec3 pLocal) {
    vec3 uvw = pLocal + vec3(0.5);
    if (uvw.x < 0.0 || uvw.y < 0.0 || uvw.z < 0.0 || uvw.x > 1.0 || uvw.y > 1.0 || uvw.z > 1.0) {
      return 0.0;
    }
    vec3 field = texture(uVolumeTex, uvw).rgb;
    float density = max(field.r - uThreshold, 0.0);
    density = pow(density, 0.72);
    return density * (0.38 + field.g * 0.82);
  }
  float strandField(vec3 p, vec3 strandDir) {
    vec3 d = normalize(strandDir);
    vec3 up = abs(d.y) < 0.93 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 t1 = normalize(cross(d, up));
    vec3 t2 = normalize(cross(d, t1));
    vec3 q = p * uStrandScale;
    float u = dot(q, t1);
    float v = dot(q, t2);
    float w = dot(q, d);
    float drift = valueNoise3(vec3(w * 0.6, v * 0.35, u * 0.22) + vec3(7.0, 13.0, 3.0));
    float lane = abs(fract(u + drift * 2.1) - 0.5);
    float lines = 1.0 - smoothstep(0.045, 0.098, lane);
    float breakup = fbm3(vec3(v * 0.84, w * 0.52, u * 0.34) + vec3(19.0, 5.0, 11.0));
    breakup = smoothstep(0.24, 0.9, breakup);
    return lines * breakup;
  }
  float segmentDistance(vec3 p, vec3 a, vec3 b) {
    vec3 ab = b - a;
    float denom = dot(ab, ab);
    if (denom <= 1e-6) return length(p - a);
    float t = clamp(dot(p - a, ab) / denom, 0.0, 1.0);
    vec3 proj = a + ab * t;
    return length(p - proj);
  }
  float chainMask(vec3 pLocal) {
    if (uDissolveEnabled < 0.5 || uChainSegmentCount <= 0) return 0.0;
    float minD = 999999.0;
    for (int i = 0; i < MAX_CHAIN_SEGMENTS; i++) {
      if (i >= uChainSegmentCount) break;
      float d = segmentDistance(pLocal, uChainSegA[i], uChainSegB[i]);
      minD = min(minD, d);
    }
    float outer = max(uDissolveRadius * uDissolveSoftness, uDissolveRadius + 0.0001);
    return 1.0 - smoothstep(uDissolveRadius, outer, minD);
  }
  float povMask(vec3 pLocal) {
    if (uPovDissolveEnabled < 0.5) return 0.0;
    vec3 forwardLocal = normalize(uCameraForwardLocal + vec3(1e-6));
    vec3 center = uCameraPosLocal + forwardLocal * uPovLookAhead;
    float d = length(pLocal - center);
    return 1.0 - smoothstep(uPovDissolveInner, max(uPovDissolveOuter, uPovDissolveInner + 1e-4), d);
  }
  void main() {
    vec3 rayOrigin = uCameraPosLocal;
    vec3 rayDir = normalize(vLocalPos - rayOrigin);
    float tNear;
    float tFar;
    if (!rayBoxIntersect(rayOrigin, rayDir, tNear, tFar)) discard;
    float tStart = max(tNear, 0.0);
    float tEnd = tFar;
    float dist = tEnd - tStart;
    if (dist <= 0.0001) discard;
    int steps = int(clamp(uStepCount, 24.0, 128.0));
    float stepLen = dist / float(steps);
    float jitter = hash13(vWorldPos + vec3(uTime * 0.09));
    float t = tStart + stepLen * jitter;
    vec3 accum = vec3(0.0);
    float alpha = 0.0;
    float densityPeak = 0.0;
    float branchPeak = 0.0;
    float firstHitT = -1.0;
    for (int i = 0; i < 128; i++) {
      if (i >= steps || alpha > 0.985) break;
      float sampleT = t + float(i) * stepLen;
      vec3 pLocal = rayOrigin + rayDir * sampleT;
      vec3 uvw = pLocal + vec3(0.5);
      vec3 field = texture(uVolumeTex, uvw).rgb;
      float flux = field.r;
      float branch = field.g;
      float curation = field.b;
      float density = max(flux - uThreshold, 0.0);
      density = pow(density, 0.72);
      density *= (0.38 + branch * 0.82) * uDensityBoost;
      if (firstHitT < 0.0 && density > 0.012) {
        firstHitT = sampleT;
      }
      densityPeak = max(densityPeak, density);
      branchPeak = max(branchPeak, branch);
      float a = 1.0 - exp(-density * stepLen * 8.4);
      vec3 color = mix(uBaseColor, uAccentColor, smoothstep(0.36, 0.98, flux));
      color = mix(color, uAccentColor, smoothstep(0.5, 1.0, curation) * 0.08);
      accum += (1.0 - alpha) * color * a;
      alpha += (1.0 - alpha) * a;
    }
    alpha *= uOpacity;
    if (alpha < 0.025) discard;
    alpha = clamp(alpha * 1.35, 0.0, 1.0);
    vec3 hitPosLocal = firstHitT > 0.0
      ? (rayOrigin + rayDir * firstHitT)
      : (rayOrigin + rayDir * tStart);
    float densityNorm = clamp(densityPeak * 0.42, 0.0, 1.0);
    float mixValue = clamp(0.035 + densityNorm * 0.22 + branchPeak * 0.05, 0.0, 0.42);
    vec3 color = mix(uBaseColor, uAccentColor, mixValue);
    color = mix(color, accum, 0.18);
    vec3 flowPos = hitPosLocal + uFlow * uTime * 0.18;
    float cloud = fbm3(flowPos * (uNoiseScale * 0.35));
    cloud = clamp((cloud - 0.5) * uNoiseContrast + 0.5, 0.0, 1.0);
    color *= mix(0.44, 1.1, cloud);
    float aoStep = max(stepLen * 1.9, 0.012);
    float centerD = sampleFieldDensity(hitPosLocal);
    float neighD =
      sampleFieldDensity(hitPosLocal + vec3( aoStep, 0.0, 0.0)) +
      sampleFieldDensity(hitPosLocal + vec3(-aoStep, 0.0, 0.0)) +
      sampleFieldDensity(hitPosLocal + vec3(0.0,  aoStep, 0.0)) +
      sampleFieldDensity(hitPosLocal + vec3(0.0, -aoStep, 0.0)) +
      sampleFieldDensity(hitPosLocal + vec3(0.0, 0.0,  aoStep)) +
      sampleFieldDensity(hitPosLocal + vec3(0.0, 0.0, -aoStep));
    neighD /= 6.0;
    float cavity = clamp((neighD - centerD * 0.62) * 1.58, 0.0, 1.0);
    color *= mix(1.0, 0.18, cavity);
    float gradStep = max(aoStep * 0.75, 0.008);
    vec3 grad = vec3(
      sampleFieldDensity(hitPosLocal + vec3( gradStep, 0.0, 0.0)) - sampleFieldDensity(hitPosLocal + vec3(-gradStep, 0.0, 0.0)),
      sampleFieldDensity(hitPosLocal + vec3(0.0,  gradStep, 0.0)) - sampleFieldDensity(hitPosLocal + vec3(0.0, -gradStep, 0.0)),
      sampleFieldDensity(hitPosLocal + vec3(0.0, 0.0,  gradStep)) - sampleFieldDensity(hitPosLocal + vec3(0.0, 0.0, -gradStep))
    );
    vec3 gradN = normalize(grad + vec3(0.0007));
    vec3 ref = abs(gradN.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 strandDir = normalize(cross(gradN, ref));
    float strands = strandField(hitPosLocal + uFlow * uTime * 0.16, strandDir);
    float strandMask = strands * smoothstep(0.24, 0.9, cloud) * (1.0 - cavity * 0.55);
    float dots = worleyDots(hitPosLocal + uFlow * uTime * 0.09);
    float dotMask = dots * smoothstep(0.26, 0.9, cloud) * (1.0 - cavity * 0.4);
    vec3 highlightColor = mix(uAccentColor, vec3(0.9, 0.98, 1.0), 0.72);
    color = mix(color, highlightColor, dotMask * uDotStrength * 1.05);
    color = mix(color * 0.74, highlightColor * 1.1, strandMask * uStrandStrength * 1.08);
    float detailMask = clamp(dotMask * 0.95 + strandMask * 1.12 + cloud * 0.22, 0.0, 1.0);
    float reveal = clamp(max(detailMask, densityNorm * 0.42), 0.0, 1.0);
    reveal = max(reveal, 0.28);
    color = mix(uBaseColor * 0.24, color, reveal);
    color *= mix(0.48, 1.0, reveal);
    float blend = chainMask(hitPosLocal);
    float pov = povMask(hitPosLocal);
    float dissolve = max(blend * uDissolveStrength, pov * uPovDissolveStrength);
    alpha *= (1.0 - clamp(dissolve, 0.0, 0.98));
    if (alpha < 0.03) discard;
    float glowMix = max(blend * uDissolveGlow, pov * uPovDissolveGlow);
    color = mix(color, uAccentColor * 1.2, glowMix * 0.55);
    vec3 hitWorld = (uModel * vec4(hitPosLocal, 1.0)).xyz;
    vec3 lightDir = normalize(uLightDir);
    vec3 viewDir = normalize(cameraPosition - hitWorld);
    float ndl = max(dot(gradN, lightDir), 0.0);
    float rim = pow(1.0 - max(dot(gradN, viewDir), 0.0), 2.2);
    float spec = pow(max(dot(reflect(-lightDir, gradN), viewDir), 0.0), 26.0);
    spec *= (0.05 + strandMask * 0.08);
    vec3 litColor = color;
    litColor *= uLightColor * (uAmbient + ndl * uLightStrength);
    litColor += uLightColor * rim * uRimStrength * (0.35 + detailMask * 0.65);
    litColor += uLightColor * spec * uSpecStrength;
    color = mix(color, litColor, clamp(uLightEnabled, 0.0, 1.0));
    color = clamp((color - vec3(0.06)) * 1.24 + vec3(0.06), 0.0, 1.0);
    vec4 clipPos = uViewProj * vec4(hitWorld, 1.0);
    float ndcDepth = clipPos.z / max(clipPos.w, 1e-6);
    gl_FragDepth = clamp(ndcDepth * 0.5 + 0.5, 0.0, 1.0);
    outColor = vec4(color, 1.0);
  }
`;
export function createTopologyVolumeDissolveMaterial(
  texture: THREE.Data3DTexture,
): TopologyVolumeDissolveMaterial {
  const chainA = Array.from({ length: MAX_CHAIN_SEGMENTS }, () => new THREE.Vector3(2, 2, 2));
  const chainB = Array.from({ length: MAX_CHAIN_SEGMENTS }, () => new THREE.Vector3(2, 2, 2));
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
      uStepCount: { value: 72 },
      uDensityBoost: { value: 1.6 },
      uThreshold: { value: 0.012 },
      uNoiseScale: { value: 26.0 },
      uNoiseContrast: { value: 1.95 },
      uDotScale: { value: 142.0 },
      uDotStrength: { value: 0.62 },
      uStrandScale: { value: 38.0 },
      uStrandStrength: { value: 0.66 },
      uFlow: { value: new THREE.Vector3(0.005, -0.003, 0.002) },
      uLightDir: { value: new THREE.Vector3(0.34, 0.68, 0.44).normalize() },
      uLightColor: { value: new THREE.Color(0xf1f7ff) },
      uLightEnabled: { value: 1 },
      uAmbient: { value: 0.76 },
      uLightStrength: { value: 0.46 },
      uRimStrength: { value: 0.07 },
      uSpecStrength: { value: 1.0 },
      uModel: { value: new THREE.Matrix4() },
      uViewProj: { value: new THREE.Matrix4() },
      uCameraPosLocal: { value: new THREE.Vector3(0, 0, 2) },
      uVolumeTex: { value: texture },
      uBaseColor: { value: new THREE.Color(0x060b14) },
      uAccentColor: { value: new THREE.Color(0x79cfd0) },
      uDissolveEnabled: { value: 1 },
      uDissolveRadius: { value: 0.04 },
      uDissolveSoftness: { value: 2.2 },
      uDissolveStrength: { value: 0.8 },
      uDissolveGlow: { value: 0.52 },
      uPovDissolveEnabled: { value: 1 },
      uPovDissolveInner: { value: 0.035 },
      uPovDissolveOuter: { value: 0.082 },
      uPovDissolveStrength: { value: 0.84 },
      uPovDissolveGlow: { value: 0.58 },
      uPovLookAhead: { value: 0.06 },
      uCameraForwardLocal: { value: new THREE.Vector3(0, 0, -1) },
      uChainSegmentCount: { value: 0 },
      uChainSegA: { value: chainA },
      uChainSegB: { value: chainB },
    },
    vertexShader,
    fragmentShader,
    glslVersion: THREE.GLSL3,
    side: THREE.BackSide,
    transparent: false,
    depthWrite: true,
    depthTest: true,
    blending: THREE.NoBlending,
  }) as TopologyVolumeDissolveMaterial;
}

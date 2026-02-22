export const topologyVolumeCutVertexShader = /* glsl */ `
  out vec3 vLocalPos;
  out vec3 vWorldPos;
  void main() {
    vLocalPos = position;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPos = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const topologyVolumeCutFragmentShader = /* glsl */ `
  precision highp float;
  precision highp sampler3D;
  #define MAX_CHAIN_SEGMENTS 48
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
  uniform vec3 uCameraForwardLocal;
  uniform sampler3D uVolumeTex;
  uniform vec3 uBaseColor;
  uniform vec3 uAccentColor;
  uniform float uCutEnabled;
  uniform float uCutRadius;
  uniform float uCutTaper;
  uniform float uCutWedgeCos;
  uniform float uCutWedgeSoftness;
  uniform float uCutStrength;
  uniform float uCutWallThickness;
  uniform float uCutWallBoost;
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
    float n000 = hash13(i + vec3(0.0));
    float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash13(i + vec3(1.0));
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
          vec3 off = vec3(float(x), float(y), float(z));
          vec3 feature = off + hash33(cell + off);
          minDist = min(minDist, length(feature - f));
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
    return lines * smoothstep(0.24, 0.9, breakup);
  }
  float distanceToBoxBoundary(vec3 ro, vec3 rd) {
    vec3 dir = normalize(rd + vec3(1e-6));
    vec3 invDir = 1.0 / dir;
    vec3 t0 = (vec3(-0.5) - ro) * invDir;
    vec3 t1 = (vec3(0.5) - ro) * invDir;
    vec3 tMax = max(t0, t1);
    return max(min(min(tMax.x, tMax.y), tMax.z), 0.0);
  }
  vec2 cutField(vec3 pLocal) {
    if (uCutEnabled < 0.5 || uChainSegmentCount <= 0) return vec2(0.0);
    float minDist = 1e6;
    float bestRadius = uCutRadius;
    vec3 bestProj = vec3(0.0);
    vec3 bestTan = vec3(0.0, 0.0, 1.0);
    float segDenom = max(float(uChainSegmentCount), 1.0);
    for (int i = 0; i < MAX_CHAIN_SEGMENTS; i++) {
      if (i >= uChainSegmentCount) break;
      vec3 a = uChainSegA[i];
      vec3 b = uChainSegB[i];
      vec3 ab = b - a;
      float denom = dot(ab, ab);
      float t = denom > 1e-6 ? clamp(dot(pLocal - a, ab) / denom, 0.0, 1.0) : 0.0;
      vec3 proj = a + ab * t;
      vec3 rel = pLocal - proj;
      float d = length(rel);
      float segT = (float(i) + t) / segDenom;
      float endBlend = smoothstep(0.0, 0.32, segT) * smoothstep(0.0, 0.32, 1.0 - segT);
      float radius = uCutRadius * mix(uCutTaper, 1.0, endBlend);
      if (d < minDist) {
        minDist = d;
        bestRadius = radius;
        bestProj = proj;
        bestTan = denom > 1e-6 ? normalize(ab) : vec3(0.0, 0.0, 1.0);
      }
    }

    vec3 cameraVec = normalize(uCameraPosLocal - bestProj + vec3(1e-6));
    vec3 sideDir = cameraVec - bestTan * dot(cameraVec, bestTan);
    float sideLen = length(sideDir);
    if (sideLen < 1e-6) {
      sideDir = abs(bestTan.y) < 0.9
        ? normalize(cross(bestTan, vec3(0.0, 1.0, 0.0)))
        : normalize(cross(bestTan, vec3(1.0, 0.0, 0.0)));
    } else {
      sideDir /= sideLen;
    }
    float distPos = distanceToBoxBoundary(bestProj, sideDir);
    float distNeg = distanceToBoxBoundary(bestProj, -sideDir);
    float sideSign = distPos <= distNeg ? 1.0 : -1.0;
    float borderDistance = max(min(distPos, distNeg), 1e-4);
    sideDir *= sideSign;
    vec3 bitangent = normalize(cross(bestTan, sideDir));
    vec3 rel = pLocal - bestProj;
    float u = dot(rel, sideDir);
    float v = dot(rel, bitangent);

    float softness = max(uCutWedgeSoftness, 1e-4);
    float wallThickness = max(uCutWallThickness, 1e-4);
    float halfAngle = acos(clamp(uCutWedgeCos, -0.999, 0.999));
    float tanHalf = tan(max(halfAngle, 0.03));

    float frontMask = smoothstep(-softness, softness, u);
    float borderMask = 1.0 - smoothstep(borderDistance - softness, borderDistance + softness, u);
    float halfWidth = bestRadius + max(u, 0.0) * tanHalf;
    float wedgeCore = 1.0 - smoothstep(0.0, softness, abs(v) - halfWidth);
    float cutMask = frontMask * borderMask * wedgeCore;

    float sideWall = 1.0 - smoothstep(0.0, wallThickness, abs(abs(v) - halfWidth));
    float backWall = 1.0 - smoothstep(0.0, wallThickness, abs(u));
    float edgeWall = 1.0 - smoothstep(0.0, wallThickness, abs(u - borderDistance));
    float wall = max(sideWall * frontMask * borderMask, max(backWall * wedgeCore, edgeWall * wedgeCore));
    return vec2(cutMask, wall);
  }
  void main() {
    vec3 rayOrigin = uCameraPosLocal;
    vec3 rayDir = normalize(vLocalPos - rayOrigin);
    float tNear;
    float tFar;
    if (!rayBoxIntersect(rayOrigin, rayDir, tNear, tFar)) discard;
    float tStart = max(tNear, 0.0);
    float dist = tFar - tStart;
    if (dist <= 0.0001) discard;
    int steps = int(clamp(uStepCount, 24.0, 128.0));
    float stepLen = dist / float(steps);
    float jitter = hash13(vWorldPos + vec3(uTime * 0.09));
    float t = tStart + stepLen * jitter;
    vec3 accum = vec3(0.0);
    float alpha = 0.0;
    float densityPeak = 0.0;
    float branchPeak = 0.0;
    float wallPeak = 0.0;
    float firstHitT = -1.0;
    for (int i = 0; i < 128; i++) {
      if (i >= steps || alpha > 0.985) break;
      float sampleT = t + float(i) * stepLen;
      vec3 pLocal = rayOrigin + rayDir * sampleT;
      vec3 field = texture(uVolumeTex, pLocal + vec3(0.5)).rgb;
      float flux = field.r;
      float branch = field.g;
      float curation = field.b;
      float density = max(flux - uThreshold, 0.0);
      density = pow(density, 0.72);
      density *= (0.38 + branch * 0.82) * uDensityBoost;
      vec2 cutData = cutField(pLocal);
      float cutStrength = clamp(cutData.x * uCutStrength, 0.0, 1.0);
      density *= (1.0 - cutStrength);
      wallPeak = max(wallPeak, cutData.y);
      if (firstHitT < 0.0 && density > 0.012) firstHitT = sampleT;
      densityPeak = max(densityPeak, density);
      branchPeak = max(branchPeak, branch);
      float a = 1.0 - exp(-density * stepLen * 8.4);
      vec3 color = mix(uBaseColor, uAccentColor, smoothstep(0.36, 0.98, flux));
      color = mix(color, uAccentColor, smoothstep(0.5, 1.0, curation) * 0.08);
      accum += (1.0 - alpha) * color * a;
      alpha += (1.0 - alpha) * a;
    }
    alpha *= uOpacity;
    if (alpha < 0.02) discard;
    alpha = clamp(alpha * 1.35, 0.0, 1.0);
    vec3 hitPosLocal = firstHitT > 0.0 ? (rayOrigin + rayDir * firstHitT) : (rayOrigin + rayDir * tStart);
    vec2 cutAtHit = cutField(hitPosLocal);
    alpha *= (1.0 - clamp(cutAtHit.x * uCutStrength * 0.95, 0.0, 0.98));
    if (alpha < 0.03) discard;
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
    float cavity = clamp((neighD / 6.0 - centerD * 0.62) * 1.58, 0.0, 1.0);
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
    vec3 highlight = uAccentColor * 1.03;
    color = mix(color, highlight, dotMask * uDotStrength * 0.42);
    color = mix(color * 0.86, highlight * 1.03, strandMask * uStrandStrength * 0.36);
    float wallMix = clamp(max(wallPeak, cutAtHit.y) * uCutWallBoost, 0.0, 1.0);
    color = mix(color, uAccentColor * 1.06, wallMix * 0.54);
    vec3 hitWorld = (uModel * vec4(hitPosLocal, 1.0)).xyz;
    vec3 lightDir = normalize(uLightDir);
    vec3 viewDir = normalize(cameraPosition - hitWorld);
    float ndl = max(dot(gradN, lightDir), 0.0);
    float rim = pow(1.0 - max(dot(gradN, viewDir), 0.0), 2.4);
    float spec = pow(max(dot(reflect(-lightDir, gradN), viewDir), 0.0), 34.0);
    vec3 litColor = color;
    litColor *= uLightColor * (uAmbient + ndl * uLightStrength);
    litColor += uLightColor * rim * uRimStrength * 0.42;
    litColor += uLightColor * spec * uSpecStrength * 0.26;
    color = mix(color, litColor, clamp(uLightEnabled, 0.0, 1.0));
    color = clamp((color - vec3(0.06)) * 1.24 + vec3(0.06), 0.0, 1.0);
    vec4 clipPos = uViewProj * vec4(hitWorld, 1.0);
    float ndcDepth = clipPos.z / max(clipPos.w, 1e-6);
    gl_FragDepth = clamp(ndcDepth * 0.5 + 0.5, 0.0, 1.0);
    outColor = vec4(color, 1.0);
  }
`;

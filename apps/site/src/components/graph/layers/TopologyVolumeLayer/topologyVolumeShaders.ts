import * as THREE from "three";

type VolumeUniforms = {
  uTime: { value: number };
  uOpacity: { value: number };
  uStepCount: { value: number };
  uDensityBoost: { value: number };
  uThreshold: { value: number };
  uCameraPosLocal: { value: THREE.Vector3 };
  uVolumeTex: { value: THREE.Data3DTexture };
  uCoolColor: { value: THREE.Color };
  uDenseColor: { value: THREE.Color };
  uWarmColor: { value: THREE.Color };
};

export type TopologyVolumeMaterial = THREE.ShaderMaterial & {
  uniforms: VolumeUniforms;
};

const volumeVertexShader = /* glsl */ `
  out vec3 vLocalPos;
  out vec3 vWorldPos;

  void main() {
    vLocalPos = position;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPos = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const volumeFragmentShader = /* glsl */ `
  precision highp float;
  precision highp sampler3D;

  uniform float uTime;
  uniform float uOpacity;
  uniform float uStepCount;
  uniform float uDensityBoost;
  uniform float uThreshold;
  uniform vec3 uCameraPosLocal;
  uniform sampler3D uVolumeTex;
  uniform vec3 uCoolColor;
  uniform vec3 uDenseColor;
  uniform vec3 uWarmColor;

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

    for (int i = 0; i < 128; i++) {
      if (i >= steps || alpha > 0.985) break;
      vec3 pLocal = rayOrigin + rayDir * (t + float(i) * stepLen);
      vec3 uvw = pLocal + vec3(0.5);
      vec3 field = texture(uVolumeTex, uvw).rgb;

      float flux = field.r;
      float branch = field.g;
      float curation = field.b;

      float density = max(flux - uThreshold, 0.0);
      density = pow(density, 0.72);
      density *= (0.38 + branch * 0.82) * uDensityBoost;

      float a = 1.0 - exp(-density * stepLen * 14.0);
      vec3 color = mix(uCoolColor, uDenseColor, smoothstep(0.02, 0.95, flux));
      color = mix(color, uWarmColor, smoothstep(0.46, 1.0, curation) * 0.22);

      accum += (1.0 - alpha) * color * a;
      alpha += (1.0 - alpha) * a;
    }

    alpha *= uOpacity;
    if (alpha < 0.01) discard;
    alpha = clamp(alpha * 1.35, 0.0, 1.0);

    outColor = vec4(accum, alpha);
  }
`;

export function createTopologyVolumeMaterial(
  texture: THREE.Data3DTexture,
): TopologyVolumeMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.05 },
      uStepCount: { value: 84 },
      uDensityBoost: { value: 2.2 },
      uThreshold: { value: 0.012 },
      uCameraPosLocal: { value: new THREE.Vector3(0, 0, 2) },
      uVolumeTex: { value: texture },
      uCoolColor: { value: new THREE.Color(0x21334a) },
      uDenseColor: { value: new THREE.Color(0x54b8b2) },
      uWarmColor: { value: new THREE.Color(0xc89c47) },
    },
    vertexShader: volumeVertexShader,
    fragmentShader: volumeFragmentShader,
    glslVersion: THREE.GLSL3,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.NormalBlending,
  }) as TopologyVolumeMaterial;
}

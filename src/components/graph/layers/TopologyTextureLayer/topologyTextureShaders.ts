import * as THREE from "three";

type TextureUniforms = {
  uTime: { value: number };
  uOpacity: { value: number };
  uNoiseScale: { value: number };
  uMicroScale: { value: number };
  uFlowSpeed: { value: number };
  uCoverageMin: { value: number };
  uCoverageMax: { value: number };
  uRimStrength: { value: number };
  uCavityStrength: { value: number };
  uRidgeStrength: { value: number };
  uFlow: { value: THREE.Vector3 };
  uBaseColor: { value: THREE.Color };
  uAccentColor: { value: THREE.Color };
  uShellCenter: { value: THREE.Vector3 };
};

export type TopologyTextureMaterial = THREE.ShaderMaterial & {
  uniforms: TextureUniforms;
};

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPos = world.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  uniform float uTime;
  uniform float uOpacity;
  uniform float uNoiseScale;
  uniform float uMicroScale;
  uniform float uFlowSpeed;
  uniform float uCoverageMin;
  uniform float uCoverageMax;
  uniform float uRimStrength;
  uniform float uCavityStrength;
  uniform float uRidgeStrength;
  uniform vec3 uFlow;
  uniform vec3 uBaseColor;
  uniform vec3 uAccentColor;
  uniform vec3 uShellCenter;

  float hash13(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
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

  float fbm(vec3 p) {
    float total = 0.0;
    float amp = 0.58;
    total += valueNoise3(p) * amp;
    p = p * 2.05 + vec3(11.0, 5.0, 17.0);
    amp *= 0.48;
    total += valueNoise3(p) * amp;
    p = p * 2.01 + vec3(3.0, 19.0, 7.0);
    amp *= 0.5;
    total += valueNoise3(p) * amp;
    return total;
  }

  void main() {
    vec3 flow = uFlow * uTime * uFlowSpeed;
    vec3 noisePos = vWorldPos * uNoiseScale + flow;
    float cloud = fbm(noisePos);
    float coverage = smoothstep(uCoverageMin, uCoverageMax, cloud);

    float micro = valueNoise3(noisePos * uMicroScale + vec3(7.2, 1.3, 4.8));
    float rough = smoothstep(0.2, 0.88, micro);

    vec3 n = normalize(vWorldNormal);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 1.8);

    vec3 radial = normalize(vWorldPos - uShellCenter);
    float convex = dot(n, radial);
    float cavity = smoothstep(0.28, -0.48, convex);
    float ridge = smoothstep(-0.22, 0.72, convex);

    float alpha = uOpacity * (0.82 + coverage * 0.12 + rough * 0.06);
    alpha *= 1.0 - cavity * 0.24;
    alpha = clamp(alpha, uOpacity * 0.56, 1.0);

    float mixValue = clamp(0.26 + coverage * 0.36 + ridge * 0.24 + rough * 0.08, 0.0, 1.0);
    vec3 color = mix(uBaseColor, uAccentColor, mixValue);
    color *= 1.0 - cavity * uCavityStrength;
    color += vec3(0.14, 0.22, 0.28) * rim * uRimStrength;
    color = mix(color, uAccentColor, ridge * uRidgeStrength * 0.06);

    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

export function createTopologyTextureMaterial(): TopologyTextureMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.94 },
      uNoiseScale: { value: 0.013 },
      uMicroScale: { value: 5.4 },
      uFlowSpeed: { value: 0.18 },
      uCoverageMin: { value: 0.22 },
      uCoverageMax: { value: 0.82 },
      uRimStrength: { value: 0.16 },
      uCavityStrength: { value: 0.58 },
      uRidgeStrength: { value: 0.24 },
      uFlow: { value: new THREE.Vector3(0.01, -0.006, 0.004) },
      uBaseColor: { value: new THREE.Color(0x060b14) },
      uAccentColor: { value: new THREE.Color(0x79cfd0) },
      uShellCenter: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: true,
    depthTest: true,
    blending: THREE.NormalBlending,
  }) as TopologyTextureMaterial;
}

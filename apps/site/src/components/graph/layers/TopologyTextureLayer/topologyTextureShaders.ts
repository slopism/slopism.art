import * as THREE from "three";

type TextureUniforms = {
  uTime: { value: number };
  uOpacity: { value: number };
  uNoiseScale: { value: number };
  uFlow: { value: THREE.Vector3 };
  uBaseColor: { value: THREE.Color };
  uAccentColor: { value: THREE.Color };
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
  uniform vec3 uFlow;
  uniform vec3 uBaseColor;
  uniform vec3 uAccentColor;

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
    float amp = 0.56;
    total += valueNoise3(p) * amp;
    p = p * 2.02 + vec3(17.0, 3.0, 11.0);
    amp *= 0.5;
    total += valueNoise3(p) * amp;
    p = p * 2.01 + vec3(7.0, 19.0, 5.0);
    amp *= 0.5;
    total += valueNoise3(p) * amp;
    return total;
  }

  void main() {
    vec3 flowPos = vWorldPos * uNoiseScale + uFlow * uTime;
    float noise = fbm(flowPos);
    float grain = hash13(floor(vWorldPos * 58.0) + vec3(uTime * 4.0));
    float staticMask = smoothstep(0.36, 0.96, noise + grain * 0.24);

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = abs(dot(normalize(vWorldNormal), viewDir));
    float rim = pow(1.0 - ndv, 1.4);

    float alpha = (0.16 + staticMask * 0.52 + rim * 0.18) * uOpacity;
    if (alpha <= 0.001) discard;

    vec3 base = mix(uBaseColor, uAccentColor, smoothstep(0.25, 0.84, noise));
    vec3 color = base + vec3(1.0, 0.77, 0.32) * rim * 0.055;

    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

export function createTopologyTextureMaterial(): TopologyTextureMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.92 },
      uNoiseScale: { value: 0.024 },
      uFlow: { value: new THREE.Vector3(0.025, -0.018, 0.014) },
      uBaseColor: { value: new THREE.Color(0x10131d) },
      uAccentColor: { value: new THREE.Color(0x25585f) },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    depthTest: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
  }) as TopologyTextureMaterial;
}

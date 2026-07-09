export const densityVertexShader = /* glsl */ `
  attribute float aWeight;
  uniform float uPointSize;
  varying float vWeight;
  varying vec3 vWorldPos;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vWeight = aWeight;
    vWorldPos = position;
    gl_PointSize = uPointSize;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const densityFragmentShader = /* glsl */ `
  varying float vWeight;
  varying vec3 vWorldPos;
  uniform vec3 uCameraPos;
  uniform float uNearFadeStart;
  uniform float uNearFadeEnd;
  uniform float uDensityAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float alpha = smoothstep(1.0, 0.0, d);
    alpha = alpha * alpha;
    float camDist = distance(vWorldPos, uCameraPos);
    float nearMask = smoothstep(uNearFadeStart, uNearFadeEnd, camDist);
    alpha *= vWeight * uDensityAlpha;
    alpha *= nearMask;
    gl_FragColor = vec4(vec3(alpha), alpha);
  }
`;

export const passVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const blurFragmentShader = /* glsl */ `
  uniform sampler2D uInput;
  uniform vec2 uTexelSize;
  uniform vec2 uDirection;
  varying vec2 vUv;

  void main() {
    vec2 offset = uDirection * uTexelSize;
    vec4 color = texture2D(uInput, vUv) * 0.227027;
    color += texture2D(uInput, vUv + offset * 1.384615) * 0.316216;
    color += texture2D(uInput, vUv - offset * 1.384615) * 0.316216;
    color += texture2D(uInput, vUv + offset * 3.230769) * 0.070270;
    color += texture2D(uInput, vUv - offset * 3.230769) * 0.070270;
    gl_FragColor = color;
  }
`;

export const compositeFragmentShader = /* glsl */ `
  uniform sampler2D uDensity;
  uniform float uGlobalOpacity;
  uniform float uTime;
  uniform float uDensityMin;
  uniform float uDensityMax;
  uniform float uDensityGamma;
  uniform float uStaticMix;
  uniform float uTintStrength;
  uniform float uScanlineStrength;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    float densityRaw = texture2D(uDensity, vUv).a;
    float density = smoothstep(uDensityMin, uDensityMax, densityRaw);
    density = pow(density, uDensityGamma);

    float coarseStatic = hash(floor(vUv * vec2(320.0, 210.0) + uTime * 22.0));
    float fineStatic = hash(vUv * vec2(1400.0, 950.0) + vec2(uTime * 55.0, -uTime * 38.0));
    float scanline = 1.0 - uScanlineStrength + uScanlineStrength * sin(vUv.y * 1300.0 + uTime * 18.0);
    float staticNoise = mix(coarseStatic, fineStatic, 0.64) * scanline;
    float staticMask = smoothstep(0.28, 0.98, staticNoise);

    float body = density * mix(1.0 - uStaticMix, 1.0, staticMask);
    float alpha = body * uGlobalOpacity;
    if (alpha <= 0.0001) discard;

    vec3 lowColor = vec3(14.0 / 255.0, 14.0 / 255.0, 20.0 / 255.0);
    vec3 highColor = vec3(31.0 / 255.0, 31.0 / 255.0, 42.0 / 255.0);
    vec3 baseColor = mix(lowColor, highColor, sqrt(clamp(density, 0.0, 1.0)));

    float tintField = hash(vUv * vec2(67.0, 31.0) + vec2(0.0, uTime * 0.02));
    vec3 warmTint = vec3(196.0 / 255.0, 122.0 / 255.0, 24.0 / 255.0) * 0.03;
    vec3 coolTint = vec3(30.0 / 255.0, 40.0 / 255.0, 68.0 / 255.0) * 0.05;
    vec3 tint = mix(coolTint, warmTint, smoothstep(0.25, 0.75, tintField));
    vec3 finalColor = baseColor + tint * density * uTintStrength;

    gl_FragColor = vec4(finalColor * alpha, alpha);
  }
`;

export const contourFragmentShader = /* glsl */ `
  uniform sampler2D uDensity;
  uniform vec2 uTexelSize;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uEdgeMin;
  uniform float uEdgeMax;
  uniform float uContourMin;
  uniform float uContourMax;
  varying vec2 vUv;

  void main() {
    float c = texture2D(uDensity, vUv).a;
    if (c < 0.008) discard;

    float l = texture2D(uDensity, vUv - vec2(uTexelSize.x, 0.0)).a;
    float r = texture2D(uDensity, vUv + vec2(uTexelSize.x, 0.0)).a;
    float d = texture2D(uDensity, vUv - vec2(0.0, uTexelSize.y)).a;
    float u = texture2D(uDensity, vUv + vec2(0.0, uTexelSize.y)).a;

    float gx = r - l;
    float gy = u - d;
    float edge = length(vec2(gx, gy));
    edge = smoothstep(uEdgeMin, uEdgeMax, edge);
    edge *= smoothstep(uContourMin, uContourMax, c);

    float alpha = edge * uOpacity;
    if (alpha <= 0.0001) discard;
    gl_FragColor = vec4(uColor * alpha, alpha);
  }
`;

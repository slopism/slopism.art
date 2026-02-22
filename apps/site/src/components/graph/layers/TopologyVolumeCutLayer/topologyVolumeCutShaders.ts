import * as THREE from "three";
import {
  topologyVolumeCutFragmentShader,
  topologyVolumeCutVertexShader,
} from "./topologyVolumeCutShaderSource";

export const MAX_CHAIN_SEGMENTS = 48;

type CutUniforms = {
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
  uCameraForwardLocal: { value: THREE.Vector3 };
  uVolumeTex: { value: THREE.Data3DTexture };
  uBaseColor: { value: THREE.Color };
  uAccentColor: { value: THREE.Color };
  uCutEnabled: { value: number };
  uCutRadius: { value: number };
  uCutTaper: { value: number };
  uCutWedgeCos: { value: number };
  uCutWedgeSoftness: { value: number };
  uCutStrength: { value: number };
  uCutWallThickness: { value: number };
  uCutWallBoost: { value: number };
  uChainSegmentCount: { value: number };
  uChainSegA: { value: THREE.Vector3[] };
  uChainSegB: { value: THREE.Vector3[] };
};

export type TopologyVolumeCutMaterial = THREE.ShaderMaterial & {
  uniforms: CutUniforms;
};

export function createTopologyVolumeCutMaterial(
  texture: THREE.Data3DTexture,
): TopologyVolumeCutMaterial {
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
      uCameraForwardLocal: { value: new THREE.Vector3(0, 0, -1) },
      uVolumeTex: { value: texture },
      uBaseColor: { value: new THREE.Color(0x060b14) },
      uAccentColor: { value: new THREE.Color(0x79cfd0) },
      uCutEnabled: { value: 1 },
      uCutRadius: { value: 0.038 },
      uCutTaper: { value: 0.78 },
      uCutWedgeCos: { value: Math.cos(Math.PI * 0.32) },
      uCutWedgeSoftness: { value: 0.08 },
      uCutStrength: { value: 1.0 },
      uCutWallThickness: { value: 0.016 },
      uCutWallBoost: { value: 0.92 },
      uChainSegmentCount: { value: 0 },
      uChainSegA: { value: chainA },
      uChainSegB: { value: chainB },
    },
    vertexShader: topologyVolumeCutVertexShader,
    fragmentShader: topologyVolumeCutFragmentShader,
    glslVersion: THREE.GLSL3,
    side: THREE.BackSide,
    transparent: false,
    depthWrite: true,
    depthTest: true,
    blending: THREE.NoBlending,
  }) as TopologyVolumeCutMaterial;
}

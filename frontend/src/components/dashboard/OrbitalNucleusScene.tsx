"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import type { Theme } from "@/components/theme/ThemeProvider";

interface ScientificPalette {
  coreShadow: string;
  coreBase: string;
  coreViolet: string;
  coreHighlight: string;
  coreRim: string;
  shellTint: string;
  shellOpacity: number;
  ringColors: [string, string, string, string];
  ringHighlight: [string, string, string, string];
  dotColors: [string, string, string, string];
  dotHaloOpacity: number;
  dotCoreColor: string;
  particleColors: [string, string, string, string];
  particleOpacity: number;
  ambientIntensity: number;
  keyIntensity: number;
  rimIntensity: number;
  rimCyan: string;
  rimViolet: string;
  rimOpacity: number;
}

const LIGHT_PALETTE: ScientificPalette = {
  coreShadow: "#1B2452",
  coreBase: "#3A48A8",
  coreViolet: "#6458C8",
  coreHighlight: "#8E9CE6",
  coreRim: "#4FA8D1",
  shellTint: "#5B64C8",
  shellOpacity: 0.16,
  ringColors: ["#3A4AB8", "#2B8EB8", "#5F52C4", "#4F6EC4"],
  ringHighlight: ["#6C78E0", "#58B8DE", "#8D80E6", "#7A96E0"],
  dotColors: ["#2F3EA8", "#1F82AD", "#4D41B8", "#3B5FB8"],
  dotHaloOpacity: 0.18,
  dotCoreColor: "#F2F6FF",
  particleColors: ["#4B5BC4", "#3394BE", "#7264D2", "#8FA2DA"],
  particleOpacity: 0.56,
  ambientIntensity: 0.85,
  keyIntensity: 1.45,
  rimIntensity: 4.5,
  rimCyan: "#7DC6E6",
  rimViolet: "#998EE0",
  rimOpacity: 0.36,
};

const DARK_PALETTE: ScientificPalette = {
  coreShadow: "#0C1436",
  coreBase: "#283A8A",
  coreViolet: "#5246B0",
  coreHighlight: "#7D95DC",
  coreRim: "#59C9EA",
  shellTint: "#4E62B8",
  shellOpacity: 0.14,
  ringColors: ["#6C80D8", "#52B4D6", "#7C70D4", "#5F8AD0"],
  ringHighlight: ["#9EB4F2", "#8CE0F7", "#AEA3F2", "#8FBCE8"],
  dotColors: ["#C8E8FF", "#9AE4F8", "#C8C2FF", "#B4D8F8"],
  dotHaloOpacity: 0.24,
  dotCoreColor: "#FFFFFF",
  particleColors: ["#7B98DF", "#59C9EA", "#9488E8", "#DCE6FF"],
  particleOpacity: 0.48,
  ambientIntensity: 0.62,
  keyIntensity: 1.65,
  rimIntensity: 6.2,
  rimCyan: "#67CBE8",
  rimViolet: "#9183E0",
  rimOpacity: 0.42,
};

const CORE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uShadow;
  uniform vec3 uBase;
  uniform vec3 uViolet;
  uniform vec3 uHighlight;
  uniform vec3 uRim;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  // Subtle procedural micro-variation for refined optical depth (not flashy plasma)
  float softField(vec3 p, float t) {
    float a = sin(p.x * 3.1 + t * 0.22) * cos(p.y * 2.6 - t * 0.18);
    float b = sin(p.z * 3.4 - t * 0.16 + a * 0.65);
    return 0.5 + 0.5 * (0.6 * a + 0.4 * b);
  }

  void main() {
    vec3 n = normalize(vNormalView);
    vec3 v = normalize(vViewDir);
    vec3 lp = normalize(vLocalPos);

    // Restrained directional key shading for realistic 3D volume
    vec3 keyDir = normalize(vec3(0.55, 0.72, 0.62));
    vec3 fillDir = normalize(vec3(-0.65, -0.22, 0.38));

    float keyDiff = smoothstep(-0.35, 1.0, dot(n, keyDir));
    float fillDiff = max(dot(n, fillDir), 0.0);
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.75);

    float subtleTex = softField(lp, uTime);
    float latitudeBand = 0.5 + 0.5 * sin(lp.y * 5.2 + subtleTex * 0.8 + uTime * 0.15);

    // Blend deep indigo shadow -> rich blue base -> subtle violet undertone
    vec3 col = mix(uShadow, uBase, keyDiff * 0.86 + 0.14);
    col = mix(col, uViolet, smoothstep(0.28, 0.88, subtleTex) * 0.28 + fillDiff * 0.16);
    col = mix(col, uHighlight, latitudeBand * 0.09 * keyDiff);

    // Soft internal illumination slightly off-center (restrained, never neon)
    float innerCore = pow(ndv, 1.9);
    col += mix(uHighlight, uViolet, 0.45) * innerCore * 0.18;

    // Gentle moving specular reflection
    vec3 movingKey = normalize(vec3(
      0.52 + sin(uTime * 0.35) * 0.14,
      0.68 + cos(uTime * 0.27) * 0.08,
      0.62
    ));
    vec3 halfVec = normalize(movingKey + v);
    float softSpec = pow(max(dot(n, halfVec), 0.0), 22.0);
    float crispSpec = pow(max(dot(n, halfVec), 0.0), 64.0);
    col += mix(uHighlight, vec3(1.0), 0.65) * softSpec * 0.18;
    col += vec3(0.95, 0.97, 1.0) * crispSpec * 0.22;

    // Delicate atmospheric cyan/violet rim lighting
    col += mix(uRim, uHighlight, 0.35) * fresnel * 0.46;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const RING_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalPos;
  varying float vViewDepth;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDepth = -mvPos.z;
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const RING_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uHighlight;
  uniform float uOpacity;
  uniform float uHeadAngle;
  uniform float uDirection;
  varying vec3 vLocalPos;
  varying float vViewDepth;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    float angle = atan(vLocalPos.z, vLocalPos.x);

    // Subtle directional luminance lead behind the orbiting electron dot
    float signedDelta = atan(sin(angle - uHeadAngle), cos(angle - uHeadAngle)) * (-uDirection);
    float arcLead = (signedDelta > 0.0)
      ? smoothstep(1.35, 0.0, signedDelta)
      : smoothstep(0.28, 0.0, -signedDelta);

    // Perspective depth dimming: front rings crisper, rear arcs slightly softer
    float depthFade = smoothstep(8.2, 4.4, vViewDepth);
    float rim = pow(1.0 - clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0), 1.6);

    vec3 col = mix(uColor, uHighlight, arcLead * 0.72 + rim * 0.25);
    float alpha = uOpacity * (0.42 + 0.58 * depthFade) + arcLead * 0.26;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
  }
`;

const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vColor = aColor;
    vec3 p = position;
    // Almost imperceptible scientific drift
    p.y += sin(uTime * 0.34 + aPhase) * 0.045;
    p.x += cos(uTime * 0.22 + aPhase * 1.3) * 0.035;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = aSize * uPixelRatio * (5.2 / -mvPos.z);

    float twinkle = 0.72 + 0.28 * sin(uTime * 0.75 + aPhase * 2.1);
    float depthFade = smoothstep(9.0, 3.8, -mvPos.z);
    vAlpha = twinkle * (0.35 + 0.65 * depthFade);
  }
`;

const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    if (dist > 0.5) discard;
    float softDisc = smoothstep(0.5, 0.08, dist);
    gl_FragColor = vec4(vColor, softDisc * vAlpha * uOpacity);
  }
`;

interface OrbitSpec {
  id: string;
  rx: number;
  rz: number;
  tilt: [number, number, number];
  thickness: number;
  opacity: number;
  speed: number;
  direction: 1 | -1;
  startAngle: number;
  dotRadius: number;
  precessSpeed: number;
  wobbleAmp: number;
  secondary?: boolean;
  colorIndex: 0 | 1 | 2 | 3;
}

const ORBIT_SPECS: OrbitSpec[] = [
  {
    id: "ring-equatorial",
    rx: 2.02,
    rz: 1.18,
    tilt: [0.36, 0.08, -0.44],
    thickness: 0.0095,
    opacity: 0.66,
    speed: 0.42,
    direction: 1,
    startAngle: 0.55,
    dotRadius: 0.056,
    precessSpeed: 0.048,
    wobbleAmp: 0.035,
    colorIndex: 0,
  },
  {
    id: "ring-cyan",
    rx: 2.18,
    rz: 1.24,
    tilt: [-0.42, -0.26, 0.58],
    thickness: 0.008,
    opacity: 0.72,
    speed: 0.54,
    direction: -1,
    startAngle: 2.25,
    dotRadius: 0.048,
    precessSpeed: -0.042,
    wobbleAmp: 0.03,
    colorIndex: 1,
  },
  {
    id: "ring-polar",
    rx: 1.88,
    rz: 1.28,
    tilt: [1.08, 0.34, 0.22],
    thickness: 0.0068,
    opacity: 0.56,
    speed: 0.36,
    direction: 1,
    startAngle: 4.15,
    dotRadius: 0.044,
    precessSpeed: 0.038,
    wobbleAmp: 0.04,
    colorIndex: 2,
  },
  {
    id: "ring-outer",
    rx: 2.40,
    rz: 1.54,
    tilt: [0.58, -0.52, -0.14],
    thickness: 0.0056,
    opacity: 0.44,
    speed: 0.28,
    direction: -1,
    startAngle: 1.15,
    dotRadius: 0.038,
    precessSpeed: -0.028,
    wobbleAmp: 0.025,
    secondary: true,
    colorIndex: 3,
  },
];

class EllipseCurve3D extends THREE.Curve<THREE.Vector3> {
  rx: number;
  rz: number;

  constructor(rx: number, rz: number) {
    super();
    this.rx = rx;
    this.rz = rz;
  }

  getPoint(t: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
    const angle = t * Math.PI * 2;
    return optionalTarget.set(Math.cos(angle) * this.rx, 0, Math.sin(angle) * this.rz);
  }
}

// Deterministic pseudo-random generator for stable surrounding micro-particles
function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ScientificOrbitalRing({
  spec,
  palette,
  reducedMotion,
}: {
  spec: OrbitSpec;
  palette: ScientificPalette;
  reducedMotion: boolean;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const dot1Ref = useRef<THREE.Group | null>(null);
  const dot2Ref = useRef<THREE.Group | null>(null);
  const angleRef = useRef(spec.startAngle);

  const ringColor = palette.ringColors[spec.colorIndex];
  const highlightColor = palette.ringHighlight[spec.colorIndex];
  const dotColor = palette.dotColors[spec.colorIndex];

  const tubeGeometry = useMemo(() => {
    const curve = new EllipseCurve3D(spec.rx, spec.rz);
    return new THREE.TubeGeometry(curve, 144, spec.thickness, 10, true);
  }, [spec.rx, spec.rz, spec.thickness]);

  const ringMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        uniforms: {
          uColor: { value: new THREE.Color(ringColor) },
          uHighlight: { value: new THREE.Color(highlightColor) },
          uOpacity: { value: spec.opacity },
          uHeadAngle: { value: spec.startAngle },
          uDirection: { value: spec.direction },
        },
        vertexShader: RING_VERTEX_SHADER,
        fragmentShader: RING_FRAGMENT_SHADER,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    ringMaterial.uniforms.uColor.value.set(ringColor);
    ringMaterial.uniforms.uHighlight.value.set(highlightColor);
    ringMaterial.uniforms.uOpacity.value = spec.opacity;
  }, [ringColor, highlightColor, spec.opacity, ringMaterial]);

  useEffect(() => {
    return () => {
      tubeGeometry.dispose();
      ringMaterial.dispose();
    };
  }, [tubeGeometry, ringMaterial]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    if (!reducedMotion) {
      angleRef.current += dt * spec.speed * spec.direction;
    }

    const head = angleRef.current;
    ringMaterial.uniforms.uHeadAngle.value = head;

    if (groupRef.current) {
      groupRef.current.rotation.set(
        spec.tilt[0] + (reducedMotion ? 0 : Math.sin(t * 0.24 + spec.colorIndex * 1.3) * spec.wobbleAmp),
        spec.tilt[1] + (reducedMotion ? 0 : t * spec.precessSpeed),
        spec.tilt[2] + (reducedMotion ? 0 : Math.cos(t * 0.2 + spec.colorIndex) * spec.wobbleAmp * 0.55)
      );
    }

    if (dot1Ref.current) {
      dot1Ref.current.position.set(
        Math.cos(head) * spec.rx,
        0,
        Math.sin(head) * spec.rz
      );
    }

    if (spec.secondary && dot2Ref.current) {
      const opp = head + Math.PI;
      dot2Ref.current.position.set(
        Math.cos(opp) * spec.rx,
        0,
        Math.sin(opp) * spec.rz
      );
    }
  });

  return (
    <group ref={groupRef} rotation={spec.tilt}>
      <mesh geometry={tubeGeometry} material={ringMaterial} />

      {/* Delicate primary electron-like dot */}
      <group
        ref={dot1Ref}
        position={[
          Math.cos(spec.startAngle) * spec.rx,
          0,
          Math.sin(spec.startAngle) * spec.rz,
        ]}
      >
        <mesh>
          <sphereGeometry args={[spec.dotRadius, 18, 18]} />
          <meshStandardMaterial
            color={palette.dotCoreColor}
            emissive={dotColor}
            emissiveIntensity={0.78}
            roughness={0.2}
            metalness={0.1}
          />
        </mesh>
        {/* Whisper-soft restrained halo */}
        <mesh>
          <sphereGeometry args={[spec.dotRadius * 2.1, 14, 14]} />
          <meshBasicMaterial
            color={dotColor}
            transparent
            opacity={palette.dotHaloOpacity}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Optional opposing tiny dot on outer ring */}
      {spec.secondary ? (
        <group
          ref={dot2Ref}
          position={[
            Math.cos(spec.startAngle + Math.PI) * spec.rx,
            0,
            Math.sin(spec.startAngle + Math.PI) * spec.rz,
          ]}
        >
          <mesh>
            <sphereGeometry args={[spec.dotRadius * 0.88, 16, 16]} />
            <meshStandardMaterial
              color={palette.dotCoreColor}
              emissive={dotColor}
              emissiveIntensity={0.68}
              roughness={0.2}
              metalness={0.1}
            />
          </mesh>
          <mesh>
            <sphereGeometry args={[spec.dotRadius * 1.85, 14, 14]} />
            <meshBasicMaterial
              color={dotColor}
              transparent
              opacity={palette.dotHaloOpacity * 0.82}
              depthWrite={false}
            />
          </mesh>
        </group>
      ) : null}
    </group>
  );
}

function AmbientMicroParticles({
  palette,
  reducedMotion,
}: {
  palette: ScientificPalette;
  reducedMotion: boolean;
}) {
  const pointsRef = useRef<THREE.Points | null>(null);
  const count = 64;

  const { geometry, colorIndices } = useMemo(() => {
    const rand = mulberry32(20261221);
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const indices = new Uint8Array(count);

    for (let i = 0; i < count; i++) {
      // Spherical shell around the orbital structure (radius 1.15 - 2.65)
      const u = rand();
      const v = rand();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 1.2 + rand() * 1.45;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.82;
      positions[i * 3 + 2] = r * Math.cos(phi) * 0.85;

      sizes[i] = 1.9 + rand() * 3.1;
      phases[i] = rand() * Math.PI * 2;
      indices[i] = Math.floor(rand() * 4);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));

    return { geometry: geo, colorIndices: indices };
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: typeof window !== "undefined" ? Math.min(window.devicePixelRatio, 2) : 1 },
          uOpacity: { value: palette.particleOpacity },
        },
        vertexShader: PARTICLE_VERTEX_SHADER,
        fragmentShader: PARTICLE_FRAGMENT_SHADER,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    const colAttr = geometry.getAttribute("aColor") as THREE.BufferAttribute;
    const paletteObjs = palette.particleColors.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < count; i++) {
      const c = paletteObjs[colorIndices[i]];
      colAttr.setXYZ(i, c.r, c.g, c.b);
    }
    colAttr.needsUpdate = true;
    material.uniforms.uOpacity.value = palette.particleOpacity;
  }, [palette, geometry, colorIndices, material]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state, delta) => {
    if (reducedMotion) return;
    const dt = Math.min(delta, 0.05);
    material.uniforms.uTime.value = state.clock.elapsedTime;
    if (pointsRef.current) {
      pointsRef.current.rotation.y += dt * 0.025;
      pointsRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.12) * 0.04;
    }
  });

  return <points ref={pointsRef} geometry={geometry} material={material} />;
}

function ScientificNucleusAssembly({
  theme,
  reducedMotion,
}: {
  theme: Theme;
  reducedMotion: boolean;
}) {
  const palette = theme === "dark" ? DARK_PALETTE : LIGHT_PALETTE;
  const rootRef = useRef<THREE.Group | null>(null);
  const sphereRef = useRef<THREE.Mesh | null>(null);

  const coreMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: false,
        depthWrite: true,
        depthTest: true,
        uniforms: {
          uTime: { value: 0 },
          uShadow: { value: new THREE.Color(palette.coreShadow) },
          uBase: { value: new THREE.Color(palette.coreBase) },
          uViolet: { value: new THREE.Color(palette.coreViolet) },
          uHighlight: { value: new THREE.Color(palette.coreHighlight) },
          uRim: { value: new THREE.Color(palette.coreRim) },
        },
        vertexShader: CORE_VERTEX_SHADER,
        fragmentShader: CORE_FRAGMENT_SHADER,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    coreMaterial.uniforms.uShadow.value.set(palette.coreShadow);
    coreMaterial.uniforms.uBase.value.set(palette.coreBase);
    coreMaterial.uniforms.uViolet.value.set(palette.coreViolet);
    coreMaterial.uniforms.uHighlight.value.set(palette.coreHighlight);
    coreMaterial.uniforms.uRim.value.set(palette.coreRim);
  }, [palette, coreMaterial]);

  useEffect(() => {
    return () => {
      coreMaterial.dispose();
    };
  }, [coreMaterial]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    if (!reducedMotion) {
      coreMaterial.uniforms.uTime.value = t;
      if (sphereRef.current) {
        sphereRef.current.rotation.y += dt * 0.16;
        sphereRef.current.rotation.x = Math.sin(t * 0.22) * 0.08;
      }
      if (rootRef.current) {
        // Very subtle poise + gentle pointer parallax
        const targetX = state.pointer.y * 0.09;
        const targetY = state.pointer.x * 0.12;
        rootRef.current.rotation.x = THREE.MathUtils.lerp(
          rootRef.current.rotation.x,
          targetX,
          0.035
        );
        rootRef.current.rotation.y = THREE.MathUtils.lerp(
          rootRef.current.rotation.y,
          targetY,
          0.035
        );
        rootRef.current.position.y = Math.sin(t * 0.55) * 0.035;
      }
    }
  });

  return (
    <>
      {/* Restrained, realistic scientific lighting */}
      <ambientLight intensity={palette.ambientIntensity} color="#DCE6FA" />
      <directionalLight
        position={[4.8, 5.4, 5.0]}
        intensity={palette.keyIntensity}
        color="#F8FAFF"
      />
      <pointLight
        position={[-4.0, 2.0, 2.6]}
        intensity={palette.rimIntensity}
        distance={14}
        decay={2}
        color={palette.rimCyan}
      />
      <pointLight
        position={[3.8, -2.6, -2.2]}
        intensity={palette.rimIntensity * 0.85}
        distance={14}
        decay={2}
        color={palette.rimViolet}
      />

      <group ref={rootRef} scale={0.98}>
        {/* Compact refined central core (depth-tested so rings pass cleanly front & back) */}
        <mesh ref={sphereRef} material={coreMaterial}>
          <sphereGeometry args={[0.58, 64, 64]} />
        </mesh>

        {/* Subtle translucent polished outer optical coat for delicate reflections */}
        <mesh>
          <sphereGeometry args={[0.605, 48, 48]} />
          <meshPhysicalMaterial
            color={palette.shellTint}
            transparent
            opacity={palette.shellOpacity}
            roughness={0.26}
            metalness={0.14}
            clearcoat={0.55}
            clearcoatRoughness={0.22}
            depthWrite={false}
          />
        </mesh>

        {/* Faint precision equatorial reference hairline wrapped around core */}
        <mesh rotation={[Math.PI / 2.25, 0.2, 0.1]}>
          <torusGeometry args={[0.66, 0.0028, 6, 96]} />
          <meshBasicMaterial
            color={palette.coreRim}
            transparent
            opacity={palette.rimOpacity * 0.55}
            depthWrite={false}
          />
        </mesh>

        {/* Four refined elliptical orbital rings + small electron-like dots */}
        {ORBIT_SPECS.map((spec) => (
          <ScientificOrbitalRing
            key={spec.id}
            spec={spec}
            palette={palette}
            reducedMotion={reducedMotion}
          />
        ))}

        {/* Subtle surrounding micro-particle field for quiet scientific depth */}
        <AmbientMicroParticles palette={palette} reducedMotion={reducedMotion} />
      </group>
    </>
  );
}

export function OrbitalNucleusScene({
  theme,
  reducedMotion,
  onContextError,
}: {
  theme: Theme;
  reducedMotion: boolean;
  onContextError: () => void;
}) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0.35, 6.2], fov: 40, near: 0.1, far: 40 }}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      }}
      style={{ width: "100%", height: "100%", background: "transparent" }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          onContextError();
        });
      }}
    >
      <ScientificNucleusAssembly theme={theme} reducedMotion={reducedMotion} />
    </Canvas>
  );
}

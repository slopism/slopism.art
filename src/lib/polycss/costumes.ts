import type {
  PolyAmbientLight,
  PolyDirectionalLight,
  PolyPointLight,
  Polygon,
  Vec3,
} from "@layoutit/polycss";
import type { RoomTheme } from "@/components/gallery/GalleryRoomShell";
import {
  box,
  buildAcousticWedge,
  buildMiteredFrame,
  buildScaleVisitor,
  cylinder,
  quad,
  ring,
  rotatePolys,
  translatePolys,
} from "./geometry";

export type CostumeId = "gallery-frame" | "gallery-monolith" | "gallery-wall";

export interface CostumeOpening {
  /** World-space center of the upright live artwork surface (faces +X). */
  cx: number;
  cy: number;
  cz: number;
  /** Width along world Y (in world units; 1 unit = 50 CSS px). */
  width: number;
  /** Height along world Z (in world units). */
  height: number;
  /** Surface finish style in DiffusionScreen. */
  surface: "canvas" | "led" | "vocal";
  /** Optional subtle border radius in px (0 for canvas/alcove). */
  borderRadiusPx?: number;
}

export interface CostumeSignOverlay {
  text: string;
  cx: number;
  cy: number;
  cz: number;
  width: number;
  height: number;
  variant: "on-air";
}

export interface CostumeEmbeddedMark {
  cx: number;
  cy: number;
  cz: number;
  width: number;
  height: number;
  style: "embossed-gold" | "etched-slate" | "stamped-walnut";
}

export interface CostumeReplayHotspot {
  cx: number;
  cy: number;
  cz: number;
  width: number;
  height: number;
  ariaLabel: string;
}

export interface PolyCostumeSpec {
  id: CostumeId;
  mountLabel: string;
  orbitCue: string;
  roomTheme: RoomTheme;
  polygons: Polygon[];
  opening: CostumeOpening;
  signOverlay?: CostumeSignOverlay;
  /** Subtle maker's stamp embedded directly into the 3D physical object. */
  makerMark: CostumeEmbeddedMark;
  /** Clickable physical prop in the 3D scene that replays noise-to-signal convergence. */
  replayHotspot: CostumeReplayHotspot;
  /** Camera framing parameters. */
  camera: {
    rotX: number;
    rotY: number;
    target: Vec3;
    perspective: number;
    /** World span used to compute responsive zoom cleanly across viewports. */
    fitWidth: number;
    fitHeight: number;
    /** Clamp range around default camera angles. */
    minRotY: number;
    maxRotY: number;
    minRotX: number;
    maxRotX: number;
  };
  /** World-space directional light (converted to PolyCSS CSS space at mount). */
  directionalLight: {
    direction: Vec3;
    color: string;
    intensity: number;
  };
  pointLights: PolyPointLight[];
  ambientLight: PolyAmbientLight;
  showFloorShadow: boolean;
}

/**
 * Costume 1: Botto, 1800s Baroque Louis XV Gilded Salon Frame.
 * Multi-stepped mitered gold ogee molding, recessed cream linen sight liner,
 * sculpted 3D Baroque corner acanthus clusters + top crown cartouche, twin
 * hanging chains to an upper gallery picture rail, protruding brass picture
 * lamp above, and a leaning bare-wood rejected canvas behind lower-left.
 */
function buildBottoSalonFrame(): PolyCostumeSpec {
  const polygons: Polygon[] = [];
  const openW = 7.4;
  const openH = 5.2;
  const cy = 0;
  const cz = 0.05;

  // 1. Multi-stepped 45-degree mitered Baroque giltwood frame + cream linen liner
  polygons.push(
    ...buildMiteredFrame({
      innerW: openW,
      innerH: openH,
      cy,
      cz,
      backX: -0.38,
      sideColor: "#6d4e15",
      profile: [
        // Recessed inner rabbet shadow lip
        { innerOffset: 0.0, outerOffset: 0.06, innerX: 0.04, outerX: 0.22, color: "#9c8f78" },
        // Cream gallery linen liner
        { innerOffset: 0.06, outerOffset: 0.34, innerX: 0.22, outerX: 0.26, color: "#e6dac2" },
        // Inner bright gold sight bead
        { innerOffset: 0.34, outerOffset: 0.44, innerX: 0.26, outerX: 0.4, color: "#f6df90" },
        // Deep gilded scotia cove
        { innerOffset: 0.44, outerOffset: 0.8, innerX: 0.4, outerX: 0.74, color: "#cc9f3a" },
        // High Baroque torus ridge
        { innerOffset: 0.8, outerOffset: 1.02, innerX: 0.74, outerX: 0.84, color: "#f8e298" },
        // Outer ogee slope
        { innerOffset: 1.02, outerOffset: 1.24, innerX: 0.84, outerX: 0.5, color: "#ba8b26" },
        // Outer rim step
        { innerOffset: 1.24, outerOffset: 1.38, innerX: 0.5, outerX: 0.34, color: "#8c6518" },
      ],
    })
  );

  // Dark linen backing board behind the canvas opening
  polygons.push(
    ...box(
      [-0.38, cy - openW / 2 - 0.1, cz - openH / 2 - 0.1],
      [0.02, cy + openW / 2 + 0.1, cz + openH / 2 + 0.1],
      "#1b1510",
      { right: false }
    )
  );

  // 2. Sculpted 3D Baroque Corner Acanthus Ornaments (4 corners)
  const cornerY = openW / 2 + 1.02;
  const cornerZ = openH / 2 + 1.02;
  const cornerSigns: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  for (const [sy, sz] of cornerSigns) {
    const py = cy + sy * cornerY;
    const pz = cz + sz * cornerZ;

    // Stepped sculpted gold corner bolster
    polygons.push(
      ...box([0.42, py - 0.36, pz - 0.36], [0.88, py + 0.36, pz + 0.36], "#d9aa3c")
    );
    // Rotated 45-deg Baroque acanthus filigree leaf flare
    const diamond = box([-0.12, -0.25, -0.25], [0.12, 0.25, 0.25], "#f8e49c");
    polygons.push(
      ...translatePolys(rotatePolys(diamond, [45, 0, 0]), [0.9, py + sy * 0.1, pz + sz * 0.1])
    );
    // Inner corner scroll rosette cap
    polygons.push(
      ...box(
        [0.68, py - sy * 0.38 - 0.13, pz - sz * 0.38 - 0.13],
        [0.95, py - sy * 0.38 + 0.13, pz - sz * 0.38 + 0.13],
        "#f2d478"
      )
    );
  }

  // 3. Sculpted Baroque Top Crown Cartouche (breaks rectangular top silhouette)
  const topEdgeZ = cz + openH / 2 + 1.34;
  polygons.push(
    // Base crest pediment
    ...box([0.34, -1.35, topEdgeZ - 0.12], [0.84, 1.35, topEdgeZ + 0.32], "#d8a83b"),
    // Center arched shell relief
    ...box([0.46, -0.78, topEdgeZ + 0.24], [0.94, 0.78, topEdgeZ + 0.62], "#f4da84"),
    // Left & right scrolled crown flourishes
    ...translatePolys(
      rotatePolys(box([-0.18, -0.42, -0.18], [0.18, 0.42, 0.18], "#c99a32"), [22, 0, 0]),
      [0.66, -1.45, topEdgeZ + 0.18]
    ),
    ...translatePolys(
      rotatePolys(box([-0.18, -0.42, -0.18], [0.18, 0.42, 0.18], "#c99a32"), [-22, 0, 0]),
      [0.66, 1.45, topEdgeZ + 0.18]
    ),
    // Top diamond finial
    ...translatePolys(
      rotatePolys(box([-0.14, -0.22, -0.22], [0.14, 0.22, 0.22], "#fae7a6"), [45, 0, 0]),
      [0.78, 0, topEdgeZ + 0.72]
    )
  );

  // Subtle bottom rail center medallion
  const botEdgeZ = cz - openH / 2 - 1.34;
  polygons.push(
    ...box([0.42, -0.75, botEdgeZ - 0.22], [0.88, 0.75, botEdgeZ + 0.12], "#d9a93d"),
    ...translatePolys(
      rotatePolys(box([-0.12, -0.2, -0.2], [0.12, 0.2, 0.2], "#f6de8c"), [45, 0, 0]),
      [0.84, 0, botEdgeZ - 0.14]
    )
  );

  // 4. Twin Brass Hanging Chains + Subtle Upper Gallery Picture Rail
  const railZ = 5.32;
  polygons.push(
    // Subtle dark bronze gallery picture rail along top rear
    ...box([-0.5, -5.0, railZ], [-0.32, 5.0, railZ + 0.14], "#5c4821"),
    // Left & right taut brass hanging rods + rail hooks
    ...box([-0.34, -3.55, topEdgeZ - 0.15], [-0.26, -3.47, railZ + 0.04], "#cca545"),
    ...box([-0.34, 3.47, topEdgeZ - 0.15], [-0.26, 3.55, railZ + 0.04], "#cca545"),
    ...box([-0.28, -3.6, railZ - 0.04], [-0.18, -3.42, railZ + 0.18], "#dfba5a"),
    ...box([-0.28, 3.42, railZ - 0.04], [-0.18, 3.6, railZ + 0.18], "#dfba5a")
  );

  // 5. Protruding 3D Brass Museum Picture Lamp arching cleanly ABOVE the Baroque crown
  for (const armY of [-1.05, 1.05]) {
    polygons.push(
      // Wall mount bracket
      ...box([-0.42, armY - 0.11, 4.1], [-0.2, armY + 0.11, 4.65], "#9c792a"),
      // Vertical rise clearing top crown finial
      ...box([-0.22, armY - 0.055, 4.5], [-0.09, armY + 0.055, 5.24], "#c9a03d"),
      // Forward projecting arm
      ...box([-0.18, armY - 0.055, 5.12], [1.74, armY + 0.055, 5.24], "#ddb44c"),
      // Short drop elbow to shade
      ...box([1.64, armY - 0.055, 4.92], [1.76, armY + 0.055, 5.18], "#c9a03d")
    );
  }
  // Cylindrical horizontal brass lamp reflector hood (rotated 90deg around X so axis runs along Y)
  polygons.push(
    ...cylinder({
      radius: 0.21,
      radiusTop: 0.21,
      height: 3.3,
      radialSegments: 8,
      color: "#dfb54e",
      center: [1.76, 0, 4.88],
      rotation: [90, 0, 0],
    }),
    // Warm luminous bulb underside glow strip facing down (-Z) toward the painting
    quad(
      [1.58, 1.45, 4.66],
      [1.94, 1.45, 4.66],
      [1.94, -1.45, 4.66],
      [1.58, -1.45, 4.66],
      "#fff2bf"
    ),
    // Delicate brass pull-chain hanging cleanly to the right of the crown + brass acorn finial
    ...box([1.74, 1.62, 3.9], [1.79, 1.67, 4.72], "#d4aa42"),
    ...box([1.68, 1.56, 3.64], [1.85, 1.73, 3.92], "#f4da84")
  );

  // 6. Leaning Bare-Wood Rejected Canvas behind lower-left (Salon Jury story)
  const rejectedCanvas = [
    // Raw unprimed linen back
    ...box([-0.14, -1.25, -1.55], [0.02, 1.25, 1.55], "#dcd0b8"),
    // Exposed wooden stretcher frame bars (outer + cross brace)
    ...box([0.02, -1.25, -1.55], [0.16, -1.04, 1.55], "#966f42"),
    ...box([0.02, 1.04, -1.55], [0.16, 1.25, 1.55], "#966f42"),
    ...box([0.02, -1.04, -1.55], [0.16, 1.04, -1.34], "#8a6439"),
    ...box([0.02, -1.04, 1.34], [0.16, 1.04, 1.55], "#8a6439"),
    ...box([0.02, -1.04, -0.09], [0.14, 1.04, 0.09], "#7f5b33"),
  ];
  polygons.push(
    ...translatePolys(rotatePolys(rejectedCanvas, [0, -10, 12]), [-0.95, -4.65, -2.55])
  );

  return {
    id: "gallery-frame",
    mountLabel: "19th-century gilded salon frame rendered with PolyCSS",
    orbitCue: "Drag frame to orbit",
    roomTheme: "frame",
    polygons,
    opening: {
      cx: 0.08,
      cy,
      cz,
      width: openW,
      height: openH,
      surface: "canvas",
      borderRadiusPx: 0,
    },
    camera: {
      rotX: 85,
      rotY: -18,
      target: [0.1, -0.22, 0.52],
      perspective: 1850,
      fitWidth: 12.2,
      fitHeight: 10.7,
      minRotY: -46,
      maxRotY: 22,
      minRotX: 74,
      maxRotX: 94,
    },
    directionalLight: {
      direction: [0.85, -0.45, 0.95],
      color: "#fff2d4",
      intensity: 0.92,
    },
    pointLights: [
      { position: [2.2, 0, 4.1], color: "#ffe199", intensity: 0.95 },
      { position: [2.8, -3.5, 0.8], color: "#ffd88a", intensity: 0.35 },
    ],
    ambientLight: {
      color: "#c9b592",
      intensity: 0.56,
    },
    makerMark: {
      cx: 0.87,
      cy: 2.38,
      cz: -3.46,
      width: 1.5,
      height: 0.24,
      style: "embossed-gold",
    },
    replayHotspot: {
      cx: 1.88,
      cy: 1.65,
      cz: 4.1,
      width: 0.65,
      height: 1.25,
      ariaLabel: "Pull picture lamp chain to replay pigment convergence",
    },
    showFloorShadow: true,
  };
}

/**
 * Costume 2: Unsupervised, 1:50 MoMA Gund Lobby Cutaway Architectural Model.
 * Pale limestone far wall with deep flush floor-to-soffit aperture (zero bezel),
 * cutaway left museum wall + cantilevered mezzanine balcony + skylight soffit,
 * terrazzo floor slab with artwork color bounce, travertine gallery bench, and
 * three tiny dark backlit architectural visitor figures establishing 24-foot scale.
 */
function buildUnsupervisedLobbyMaquette(): PolyCostumeSpec {
  const polygons: Polygon[] = [];
  const openW = 6.9;
  const openH = 5.05;
  const cy = 0.45;
  const cz = 0.05;
  const floorZ = -2.48;
  const wallFrontX = 0.25;
  const wallBackX = -1.65;
  const leftEdgeY = -5.45;
  const rightEdgeY = 4.95;
  const topWallZ = 3.45;

  // 1. Cutaway Terrazzo Floor Slab + Dark Architectural Model-Board Base Edges
  polygons.push(
    ...box([wallBackX, leftEdgeY, -2.95], [3.65, rightEdgeY, floorZ], "#242731", {
      top: { color: "#dce2ec" },
    }),
    // Crisp architectural skirting shadow reveal along the limestone piers
    ...box([wallFrontX, leftEdgeY + 0.44, floorZ], [wallFrontX + 0.04, -3.0, floorZ + 0.1], "#b2bac8"),
    ...box([wallFrontX, 3.9, floorZ], [wallFrontX + 0.04, rightEdgeY, floorZ + 0.1], "#b2bac8")
  );

  // Subtle architectural stone tile joints & soft artwork color spill on the terrazzo floor
  polygons.push(
    // Subtle cyan/gold reflected artwork light pool in front of the monumental wall
    quad(
      [0.28, cy - openW / 2 - 0.15, floorZ + 0.02],
      [2.15, cy - openW / 2 + 0.35, floorZ + 0.02],
      [2.15, cy + openW / 2 - 0.35, floorZ + 0.02],
      [0.28, cy + openW / 2 + 0.15, floorZ + 0.02],
      "#6f8fa0"
    ),
    // Inner warm-gold reflection highlight strip
    quad(
      [0.35, cy - 1.6, floorZ + 0.03],
      [1.35, cy - 1.2, floorZ + 0.03],
      [1.35, cy + 1.4, floorZ + 0.03],
      [0.35, cy + 1.8, floorZ + 0.03],
      "#9d9678"
    )
  );

  // 2. Monumental Pale Limestone Far Museum Wall (deep flush architectural opening, ZERO bezel!)
  const openLeftY = cy - openW / 2;
  const openRightY = cy + openW / 2;
  const openTopZ = cz + openH / 2;

  polygons.push(
    // Left pale limestone pier
    ...box([wallBackX, leftEdgeY + 0.44, floorZ], [wallFrontX, openLeftY, topWallZ], "#dce0e8", {
      bottom: false,
      back: false,
    }),
    // Right pale limestone pier
    ...box([wallBackX, openRightY, floorZ], [wallFrontX, rightEdgeY, topWallZ], "#d6dce5", {
      bottom: false,
      front: { color: "#242731" }, // Dark section-cut model edge on far right
    }),
    // Monumental top limestone lintel / soffit above opening
    ...box([wallBackX, openLeftY, openTopZ], [wallFrontX, openRightY, topWallZ], "#d8dde6", {
      top: false,
    }),
    // Deep recessed architectural backing behind the flush opening
    ...box([wallBackX, openLeftY, floorZ], [-0.58, openRightY, openTopZ], "#232630", {
      right: false,
    }),
    // Subtle dark architectural wall-text label block on left limestone pier
    ...box([wallFrontX, -4.35, -1.05], [wallFrontX + 0.05, -3.55, -0.25], "#272b36"),
    ...box([wallFrontX + 0.01, -4.25, -0.45], [wallFrontX + 0.06, -3.72, -0.35], "#cfd5df")
  );

  // 3. Cutaway Left Architectural Wing Wall + Mezzanine Balcony Overhang + Skylight Soffit
  polygons.push(
    // Left cutaway gallery wing wall (dark architectural cut edge on outer -Y face)
    ...box([wallBackX, leftEdgeY, floorZ], [2.45, leftEdgeY + 0.44, topWallZ], "#d4dae3", {
      back: { color: "#252833" },
      bottom: false,
    }),
    // Cantilevered upper mezzanine balcony slab jutting out from left wall
    ...box([-0.25, leftEdgeY + 0.44, 1.38], [2.25, leftEdgeY + 1.55, 1.66], "#c7ceda", {
      back: false,
    }),
    // Slender architectural balcony steel handrail + posts
    ...box([0.1, leftEdgeY + 1.44, 2.26], [2.22, leftEdgeY + 1.52, 2.34], "#7e8798"),
    ...box([2.14, leftEdgeY + 0.44, 2.26], [2.22, leftEdgeY + 1.52, 2.34], "#7e8798"),
    ...box([0.35, leftEdgeY + 1.45, 1.66], [0.43, leftEdgeY + 1.51, 2.28], "#697182"),
    ...box([1.25, leftEdgeY + 1.45, 1.66], [1.33, leftEdgeY + 1.51, 2.28], "#697182"),
    ...box([2.14, leftEdgeY + 1.45, 1.66], [2.22, leftEdgeY + 1.51, 2.28], "#697182"),
    // Cantilevered museum ceiling overhang with skylight slot
    ...box([wallBackX, leftEdgeY, topWallZ], [1.35, rightEdgeY, topWallZ + 0.36], "#252833", {
      top: { color: "#cfd5df" },
      bottom: { color: "#e5e9f0" },
    }),
    // Skylight luminous baffle strip facing down (-Z) under the ceiling overhang
    quad(
      [0.35, 3.8, topWallZ - 0.02],
      [1.05, 3.8, topWallZ - 0.02],
      [1.05, -3.4, topWallZ - 0.02],
      [0.35, -3.4, topWallZ - 0.02],
      "#f2f6ff"
    )
  );

  // 4. Minimalist MoMA Pale-Oak / Travertine Museum Bench
  const benchY0 = -1.4;
  const benchY1 = 1.9;
  const benchX0 = 1.65;
  const benchX1 = 2.35;
  polygons.push(
    // Thick architectural bench seat slab
    ...box([benchX0, benchY0, floorZ + 0.42], [benchX1, benchY1, floorZ + 0.6], "#d7cdbc"),
    // Two recessed dark architectural steel plinth legs
    ...box([benchX0 + 0.1, benchY0 + 0.25, floorZ], [benchX1 - 0.1, benchY0 + 0.55, floorZ + 0.42], "#252833", {
      top: false,
      bottom: false,
    }),
    ...box([benchX0 + 0.1, benchY1 - 0.55, floorZ], [benchX1 - 0.1, benchY1 - 0.25, floorZ + 0.42], "#252833", {
      top: false,
      bottom: false,
    })
  );

  // 5. Three Tiny Dark Backlit Architectural Scale Visitors (instant 24-foot MoMA scale!)
  polygons.push(
    // Seated visitor on right half of gallery bench gazing up at the monumental artwork
    ...buildScaleVisitor({
      x: 2.02,
      y: 0.62,
      floorZ,
      height: 1.44,
      color: "#161924",
      headColor: "#252a3a",
      seated: true,
    }),
    // Two standing gallery visitors off to front-left (never obstructing clicks on the wall!)
    ...buildScaleVisitor({
      x: 2.75,
      y: -3.28,
      floorZ,
      height: 1.56,
      color: "#151822",
      headColor: "#252a3a",
    }),
    ...buildScaleVisitor({
      x: 2.38,
      y: -2.52,
      floorZ,
      height: 1.42,
      color: "#1a1d28",
      headColor: "#282e3f",
    })
  );

  return {
    id: "gallery-monolith",
    mountLabel: "1:50 museum lobby architectural model rendered with PolyCSS",
    orbitCue: "Drag lobby model to orbit",
    roomTheme: "monolith",
    polygons,
    opening: {
      cx: -0.46,
      cy,
      cz,
      width: openW,
      height: openH,
      surface: "led",
      borderRadiusPx: 0,
    },
    camera: {
      rotX: 82,
      rotY: -20,
      target: [0.55, -0.2, 0.2],
      perspective: 1850,
      fitWidth: 12.6,
      fitHeight: 10.2,
      minRotY: -48,
      maxRotY: 20,
      minRotX: 70,
      maxRotX: 90,
    },
    directionalLight: {
      direction: [0.75, -0.45, 1.05],
      color: "#edf3ff",
      intensity: 0.9,
    },
    pointLights: [
      { position: [0.8, 0.45, 0.2], color: "#7cc8dc", intensity: 0.52 },
      { position: [2.2, -2.5, 3.6], color: "#fff0d6", intensity: 0.32 },
    ],
    ambientLight: {
      color: "#bcc8da",
      intensity: 0.62,
    },
    makerMark: {
      cx: 3.69,
      cy: 3.65,
      cz: -2.72,
      width: 1.55,
      height: 0.34,
      style: "etched-slate",
    },
    replayHotspot: {
      cx: 0.31,
      cy: -3.95,
      cz: -0.65,
      width: 0.9,
      height: 0.9,
      ariaLabel: "Tap gallery wall label to replay convergence",
    },
    showFloorShadow: true,
  };
}

/**
 * Costume 3: Holly+, 3D Recording Studio Acoustic Vocal Booth.
 * Warm walnut architectural cutaway booth with charcoal-plum acoustic foam
 * wedge panels, deep walnut control-room glass sill (zero monitor bezel),
 * glowing red ON AIR studio lintel sign box, and a sculpted foreground 3D
 * silver condenser microphone + circular pop filter on a boom stand.
 */
function buildHollyVocalBooth(): PolyCostumeSpec {
  const polygons: Polygon[] = [];
  const openW = 6.8;
  const openH = 4.85;
  const cy = 0.52;
  const cz = 0.14;
  const floorZ = -2.48;
  const wallBackX = -1.4;
  const wallFrontX = 0.18;
  const leftEdgeY = -5.2;
  const rightEdgeY = 4.85;
  const topWallZ = 3.32;

  // 1. Cutaway Studio Floor Deck (Warm walnut trim + burgundy-charcoal studio carpet)
  polygons.push(
    ...box([wallBackX, leftEdgeY, -2.92], [3.55, rightEdgeY, floorZ], "#6b452c", {
      top: { color: "#3d2834" },
    }),
    // Warm walnut front floor trim lip
    ...box([3.42, leftEdgeY, -2.92], [3.58, rightEdgeY, floorZ + 0.04], "#845638")
  );

  // 2. Back Studio Wall + Warm Walnut Control-Room Window Mullions (ZERO dark bezel!)
  const openLeftY = cy - openW / 2;
  const openRightY = cy + openW / 2;
  const openBotZ = cz - openH / 2;
  const openTopZ = cz + openH / 2;

  polygons.push(
    // Left acoustic wall pier
    ...box([wallBackX, leftEdgeY + 0.52, floorZ], [wallFrontX, openLeftY - 0.16, topWallZ], "#4e3342", {
      bottom: false,
      back: false,
    }),
    // Right acoustic wall pier
    ...box([wallBackX, openRightY + 0.16, floorZ], [wallFrontX, rightEdgeY, topWallZ], "#4c3240", {
      bottom: false,
      front: { color: "#68432b" }, // Walnut exterior cut edge
    }),
    // Top acoustic lintel above control window
    ...box([wallBackX, openLeftY - 0.16, openTopZ + 0.16], [wallFrontX, openRightY + 0.16, topWallZ], "#442c39", {
      top: false,
    }),
    // Warm walnut window surround frame + protruding studio sill shelf
    ...box([-0.46, openLeftY - 0.16, openBotZ - 0.16], [0.28, openLeftY, openTopZ + 0.16], "#875939"),
    ...box([-0.46, openRightY, openBotZ - 0.16], [0.28, openRightY + 0.16, openTopZ + 0.16], "#875939"),
    ...box([-0.46, openLeftY, openTopZ], [0.28, openRightY, openTopZ + 0.16], "#92613f"),
    // Deep warm walnut studio windowsill ledge
    ...box([-0.46, openLeftY - 0.2, openBotZ - 0.18], [0.56, openRightY + 0.2, openBotZ], "#9d6844"),
    // Rear dark studio backing behind glass
    ...box([wallBackX, openLeftY, openBotZ], [-0.46, openRightY, openTopZ], "#181218", {
      right: false,
    })
  );

  // 3. Cutaway Left Acoustic Booth Wing + Walnut Ceiling Canopy
  polygons.push(
    // Left booth wing wall (walnut exterior, lit acoustic burgundy-plum interior)
    ...box([wallBackX, leftEdgeY, floorZ], [2.65, leftEdgeY + 0.52, topWallZ], "#68432b", {
      front: { color: "#4a303e" },
      bottom: false,
    }),
    // Walnut acoustic booth ceiling slab overhang
    ...box([wallBackX, leftEdgeY, topWallZ], [1.45, rightEdgeY, topWallZ + 0.36], "#754c31", {
      bottom: { color: "#36222d" },
    })
  );

  // 4. Real 3D Protruding Acoustic Foam Wedge Panels (instant vocal booth signature!)
  // 5 vertical wedges lining the left wing interior wall
  for (let i = 0; i < 5; i += 1) {
    const wx = -0.7 + i * 0.72;
    polygons.push(
      ...buildAcousticWedge({
        facing: "+Y",
        x: wx,
        y: leftEdgeY + 0.52,
        z0: -1.75,
        z1: 2.55,
        width: 0.64,
        depth: 0.36,
        colorA: "#8d5872",
        colorB: "#422635",
        capColor: "#663e52",
      })
    );
  }
  // 2 vertical acoustic foam wedges on the left rear pier beside the window
  for (let i = 0; i < 2; i += 1) {
    const wy = -4.25 + i * 0.66;
    polygons.push(
      ...buildAcousticWedge({
        facing: "+X",
        x: wallFrontX,
        y: wy,
        z0: -1.75,
        z1: 2.55,
        width: 0.6,
        depth: 0.34,
        colorA: "#8d5872",
        colorB: "#452837",
        capColor: "#663e52",
      })
    );
  }

  // 5. Glowing Crimson ON AIR Studio Sign Box Mounted Cleanly ABOVE the Walnut Ceiling Canopy
  const signBotZ = topWallZ + 0.36;
  const signTopZ = signBotZ + 0.84;
  polygons.push(
    // Brushed dark aluminum sign housing sitting flush on top of canopy
    ...box([0.62, -1.25, signBotZ], [1.44, 1.95, signTopZ], "#2c2f3c", {
      right: { color: "#e3323d" }, // Glowing crimson front lens
    }),
    // Thin outer studio bezel frame around the glowing face
    ...box([1.4, -1.28, signBotZ], [1.48, 1.98, signBotZ + 0.09], "#1d1f28"),
    ...box([1.4, -1.28, signTopZ - 0.09], [1.48, 1.98, signTopZ + 0.02], "#1d1f28")
  );

  // 6. Sculpted Foreground 3D Silver Condenser Studio Microphone + Circular Pop Filter
  // Positioned off to the front-left so it frames the scene unmistakably without overlapping the Holly+ wordmark
  const standX = 2.28;
  const standY = -3.62;
  polygons.push(
    // Weighted round cast-iron microphone stand base
    ...cylinder({
      radius: 0.58,
      radiusTop: 0.52,
      height: 0.14,
      radialSegments: 8,
      color: "#22242e",
      center: [standX, standY, floorZ + 0.07],
    }),
    // Vertical satin-chrome stand pole
    ...cylinder({
      radius: 0.055,
      height: 2.25,
      radialSegments: 6,
      color: "#b4bccb",
      center: [standX, standY, floorZ + 1.2],
    }),
    // Boom clutch collar
    ...cylinder({
      radius: 0.11,
      height: 0.2,
      radialSegments: 6,
      color: "#262936",
      center: [standX, standY, floorZ + 2.28],
    }),
    // Angled chrome boom arm reaching subtly right toward the vocal sweet spot
    ...translatePolys(
      rotatePolys(box([-0.045, -0.46, -0.045], [0.045, 0.46, 0.045], "#adb5c4"), [22, 0, -14]),
      [standX - 0.08, standY + 0.36, floorZ + 2.46]
    )
  );

  // Large-diaphragm silver studio condenser microphone + brass ring + shockmount cradle
  const micCenter: Vec3 = [2.14, -2.98, -0.02];
  polygons.push(
    // Satin silver condenser body
    ...cylinder({
      radius: 0.17,
      radiusTop: 0.17,
      height: 0.54,
      radialSegments: 8,
      color: "#dde3ed",
      center: [micCenter[0], micCenter[1], micCenter[2] - 0.12],
    }),
    // Warm brushed-brass capsule collar ring
    ...cylinder({
      radius: 0.185,
      radiusTop: 0.185,
      height: 0.08,
      radialSegments: 8,
      color: "#e2b846",
      center: [micCenter[0], micCenter[1], micCenter[2] + 0.17],
    }),
    // Metallic acoustic capsule head basket
    ...cylinder({
      radius: 0.175,
      radiusTop: 0.12,
      height: 0.32,
      radialSegments: 8,
      color: "#c0c8d6",
      center: [micCenter[0], micCenter[1], micCenter[2] + 0.36],
    }),
    // Dark circular shockmount suspension ring around body
    ...ring({
      axis: 2,
      radius: 0.25,
      halfThickness: 0.036,
      segments: 8,
      color: "#1f222b",
      center: [micCenter[0], micCenter[1], micCenter[2] - 0.08],
      doubleSided: true,
    }),
    // Sleek circular studio pop filter hoop hovering just in front of the condenser grille
    ...ring({
      axis: 0,
      radius: 0.34,
      halfThickness: 0.036,
      segments: 10,
      color: "#1e2029",
      center: [micCenter[0] + 0.42, micCenter[1] + 0.1, micCenter[2] + 0.3],
      rotation: [0, 0, -18],
      doubleSided: true,
    }),
    // Thin gooseneck pop-filter arm connecting hoop to stand
    ...box([micCenter[0] + 0.1, micCenter[1] - 0.32, micCenter[2] - 0.16], [micCenter[0] + 0.42, micCenter[1] - 0.27, micCenter[2] - 0.11], "#242731"),
    ...box([micCenter[0] + 0.37, micCenter[1] - 0.32, micCenter[2] - 0.16], [micCenter[0] + 0.42, micCenter[1] + 0.1, micCenter[2] - 0.11], "#242731")
  );

  // Subtle floor acoustic monitor wedge / lyric stompbox off on front-right floor
  polygons.push(
    ...box([1.85, 2.75, floorZ], [2.65, 3.85, floorZ + 0.26], "#282b38", {
      top: { color: "#3a3e50" },
    }),
    // Tiny glowing amber talkback indicator button on the floor stompbox
    ...box([2.18, 3.22, floorZ + 0.26], [2.34, 3.38, floorZ + 0.33], "#e2b846")
  );

  return {
    id: "gallery-wall",
    mountLabel: "3D recording studio vocal booth rendered with PolyCSS",
    orbitCue: "Drag vocal booth to orbit",
    roomTheme: "booth",
    polygons,
    opening: {
      cx: -0.32,
      cy,
      cz,
      width: openW,
      height: openH,
      surface: "vocal",
      borderRadiusPx: 2,
    },
    signOverlay: {
      text: "ON AIR",
      cx: 1.48,
      cy: 0.35,
      cz: signBotZ + 0.42,
      width: 2.8,
      height: 0.62,
      variant: "on-air",
    },
    camera: {
      rotX: 83,
      rotY: -19,
      target: [0.45, -0.2, 0.36],
      perspective: 1850,
      fitWidth: 12.2,
      fitHeight: 10.6,
      minRotY: -46,
      maxRotY: 22,
      minRotX: 72,
      maxRotX: 91,
    },
    directionalLight: {
      direction: [0.82, -0.45, 0.95],
      color: "#ffebd4",
      intensity: 0.95,
    },
    pointLights: [
      { position: [1.8, 0.35, 4.3], color: "#ff4852", intensity: 0.62 },
      { position: [1.4, -2.0, 2.7], color: "#ffda9c", intensity: 0.92 },
      { position: [3.2, -3.0, 1.1], color: "#ffe2b2", intensity: 0.55 },
    ],
    ambientLight: {
      color: "#c2a8b4",
      intensity: 0.64,
    },
    makerMark: {
      cx: 3.62,
      cy: 3.55,
      cz: -2.69,
      width: 1.55,
      height: 0.34,
      style: "stamped-walnut",
    },
    replayHotspot: {
      cx: 2.68,
      cy: 3.3,
      cz: -2.28,
      width: 1.1,
      height: 0.6,
      ariaLabel: "Press studio talkback switch to replay convergence",
    },
    showFloorShadow: true,
  };
}

const COSTUME_CACHE: Partial<Record<CostumeId, PolyCostumeSpec>> = {};

export function getPolyCostume(id: CostumeId): PolyCostumeSpec {
  const existing = COSTUME_CACHE[id];
  if (existing) return existing;

  const built =
    id === "gallery-frame"
      ? buildBottoSalonFrame()
      : id === "gallery-monolith"
        ? buildUnsupervisedLobbyMaquette()
        : buildHollyVocalBooth();

  COSTUME_CACHE[id] = built;
  return built;
}

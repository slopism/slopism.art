import type { Polygon } from "@layoutit/polycss";
import { box, buildMiteredFrame, cylinder } from "../geometry";
import type { CostumeInteractivePart, PolyCostumeSpec } from "../types";

export const id = "gallery-puppet";

const DRAWER_LABELS = ["01", "02", "03", "04", "05"];
const DRAWER_TAB_Y = [-2.35, -1.15, 0.05, 1.25, 2.35];

/**
 * Sentient Muppet Factory: Interactive Museum Print-Room Flat-File & Matted Archival Inkjet Print.
 * Five separate charcoal-steel flat-file drawers (01 to 05) slide out in real 3D when tapped,
 * revealing cotton rag print sheets and a yellow accession divider tab while loading that
 * drawer's archival plate into the 8-ply bone-matted print frame above.
 */
export function build(): PolyCostumeSpec {
  const polygons: Polygon[] = [];
  const openW = 5.8;
  const openH = 4.05;
  const cy = 0.0;
  const cz = 1.68;
  const cabTopZ = -1.05;
  const floorZ = -3.88;
  const cabLeftY = -4.25;
  const cabRightY = 4.25;
  const cabBackX = -2.25;
  const cabFrontX = 0.95;

  // Museum 8-ply bone-matted archival print frame + dark backing + steel support rails + optical loupe
  polygons.push(
    ...buildMiteredFrame({
      innerW: openW,
      innerH: openH,
      cy,
      cz,
      profile: [
        { innerOffset: 0.0, outerOffset: 0.05, innerX: -0.28, outerX: -0.22, color: "#d6d1c6" },
        { innerOffset: 0.05, outerOffset: 0.46, innerX: -0.22, outerX: -0.22, color: "#f3efe6" },
        { innerOffset: 0.46, outerOffset: 0.54, innerX: -0.22, outerX: 0.06, color: "#22252c" },
        { innerOffset: 0.54, outerOffset: 0.68, innerX: 0.06, outerX: 0.06, color: "#191c22" },
      ],
      backX: -0.58,
      sideColor: "#242832",
    }),
    ...box(
      [-0.56, cy - openW / 2 - 0.55, cz - openH / 2 - 0.55],
      [-0.3, cy + openW / 2 + 0.55, cz + openH / 2 + 0.55],
      "#23262e"
    ),
    // Blackened-steel gallery print support rail on top of flat-file
    ...box([-0.95, -3.25, cabTopZ], [0.22, 3.25, cabTopZ + 0.12], "#1c2028"),
    ...box([-1.15, -2.6, cabTopZ + 0.12], [-0.58, -2.36, cz - 0.85], "#262b35"),
    ...box([-1.15, 2.36, cabTopZ + 0.12], [-0.58, 2.6, cz - 0.85], "#262b35"),
    // Matte-black brass-ringed optical 8x loupe resting on right deck (replay hotspot)
    ...cylinder({
      radius: 0.32,
      radiusTop: 0.25,
      height: 0.46,
      radialSegments: 12,
      color: "#1b1e25",
      center: [0.46, 3.55, cabTopZ + 0.23],
    }),
    ...cylinder({
      radius: 0.34,
      height: 0.08,
      radialSegments: 12,
      color: "#d4a82a",
      center: [0.46, 3.55, cabTopZ + 0.04],
    }),
    // Five-drawer charcoal-steel archival flat-file cabinet shell + recessed black kick base
    ...box([cabBackX, cabLeftY, floorZ + 0.24], [cabFrontX - 0.04, cabRightY, cabTopZ], "#2d323c", {
      top: { color: "#d7dce4" },
      left: { color: "#252a33" },
      front: { color: "#151820" },
    }),
    // Outer top/bottom/side frame lips around the recessed drawer bay
    ...box([cabFrontX - 0.06, cabLeftY, cabTopZ - 0.12], [cabFrontX + 0.02, cabRightY, cabTopZ], "#323844"),
    ...box([cabFrontX - 0.06, cabLeftY, floorZ + 0.24], [cabFrontX + 0.02, cabRightY, floorZ + 0.34], "#262b35"),
    ...box([cabFrontX - 0.06, cabLeftY, floorZ + 0.24], [cabFrontX + 0.02, cabLeftY + 0.13, cabTopZ], "#2c313b"),
    ...box([cabFrontX - 0.06, cabRightY - 0.13, floorZ + 0.24], [cabFrontX + 0.02, cabRightY, cabTopZ], "#2c313b"),
    ...box(
      [cabBackX + 0.18, cabLeftY + 0.18, floorZ],
      [cabFrontX - 0.12, cabRightY - 0.18, floorZ + 0.24],
      "#15181e"
    )
  );

  // Build each of the 5 flat-file drawers as its own animated 3D PolyCSS mesh
  const drawerCount = 5;
  const drawersTop = cabTopZ - 0.12;
  const drawersBot = floorZ + 0.34;
  const slotH = (drawersTop - drawersBot) / drawerCount;
  const interactiveParts: CostumeInteractivePart[] = [];

  for (let i = 0; i < drawerCount; i += 1) {
    const z1 = drawersTop - i * slotH - 0.03;
    const z0 = z1 - slotH + 0.08;
    const zMid = (z0 + z1) / 2;
    const fx = cabFrontX;
    const tabY = DRAWER_TAB_Y[i] ?? 0;
    const label = DRAWER_LABELS[i] ?? String(i + 1).padStart(2, "0");

    const drawerPolygons: Polygon[] = [
      // Brushed-steel side rails + dark interior tray floor
      ...box([fx - 0.98, cabLeftY + 0.18, z0], [fx - 0.04, cabLeftY + 0.28, z1 - 0.06], "#8c94a3"),
      ...box([fx - 0.98, cabRightY - 0.28, z0], [fx - 0.04, cabRightY - 0.18, z1 - 0.06], "#8c94a3"),
      ...box([fx - 0.98, cabLeftY + 0.28, z0], [fx - 0.04, cabRightY - 0.28, z0 + 0.05], "#232730"),
      // Archival bone-white cotton rag print stack resting inside every drawer
      ...box(
        [fx - 0.94, cabLeftY + 0.34, z0 + 0.05],
        [fx - 0.08, cabRightY - 0.34, z1 - 0.12],
        "#f4f0e6"
      ),
      // Staggered signal-yellow archival divider tab peeking above the rag paper
      ...box([fx - 0.72, tabY - 0.65, z1 - 0.13], [fx - 0.12, tabY + 0.65, z1 - 0.04], "#f0c824"),
      // Steel drawer front face + twin brushed-chrome bar pulls + brass index card holder
      ...box(
        [fx - 0.06, cabLeftY + 0.15, z0],
        [fx + 0.06, cabRightY - 0.15, z1],
        "#424957",
        { front: { color: "#4b5363" } }
      ),
      ...box([fx + 0.06, -2.85, zMid - 0.05], [fx + 0.18, -1.75, zMid + 0.05], "#cfd6e0"),
      ...box([fx + 0.06, 1.75, zMid - 0.05], [fx + 0.18, 2.85, zMid + 0.05], "#cfd6e0"),
      ...box([fx + 0.05, -0.58, zMid - 0.12], [fx + 0.11, 0.58, zMid + 0.12], "#b8bcc6"),
      ...box([fx + 0.09, -0.48, zMid - 0.08], [fx + 0.13, 0.48, zMid + 0.08], "#ece8dd"),
    ];

    interactiveParts.push({
      id: `drawer-${i}`,
      plateIndex: i,
      label,
      ariaLabel: `Open flat-file drawer ${label}`,
      polygons: drawerPolygons,
      activeOffset: [0.84, 0, 0],
      hoverOffset: [0.18, 0, 0],
      hitFace: {
        cx: fx + 0.21,
        cy: 0,
        cz: zMid,
        width: cabRightY - cabLeftY - 0.3,
        height: slotH - 0.04,
      },
      badge: {
        cx: fx + 0.16,
        cy: 0,
        cz: zMid,
        width: 0.94,
        height: 0.18,
        text: label,
      },
    });
  }

  return {
    id,
    mountLabel: "interactive museum archival print flat-file cabinet and matted inkjet frame rendered with PolyCSS",
    orbitCue: "Drag to orbit · Tap any drawer (01 to 05)",
    roomPalette: {
      wall: [
        "radial-gradient(ellipse 48% 82% at 44% 0%, rgba(232, 212, 168, 0.14) 0%, rgba(130, 162, 194, 0.06) 42%, transparent 74%)",
        "radial-gradient(ellipse 64% 64% at 46% 54%, rgba(212, 168, 42, 0.08) 0%, rgba(72, 86, 108, 0.1) 48%, transparent 76%)",
        "linear-gradient(180deg, #0d0f15 0%, #090b10 70%, #07080c 100%)",
      ].join(", "),
      seams:
        "linear-gradient(90deg, transparent 0%, transparent calc(25% - 1px), rgba(242,238,228,0.026) 25%, transparent calc(25% + 1px), transparent calc(75% - 1px), rgba(242,238,228,0.026) 75%, transparent calc(75% + 1px))",
      baseboard:
        "linear-gradient(90deg, transparent 0%, rgba(242,238,228,0.04) 18%, rgba(212,168,42,0.12) 46%, rgba(160,186,210,0.08) 82%, transparent 100%)",
      floor: [
        "radial-gradient(ellipse 54% 48% at 44% 14%, rgba(212, 168, 42, 0.08) 0%, rgba(112, 134, 158, 0.07) 46%, transparent 78%)",
        "linear-gradient(180deg, #11131a 0%, #0c0e14 46%, #090a0f 100%)",
      ].join(", "),
    },
    polygons,
    interactiveParts,
    opening: {
      cx: -0.25,
      cy,
      cz,
      width: openW,
      height: openH,
      surface: "canvas",
      borderRadiusPx: 0,
    },
    camera: {
      rotX: 83,
      rotY: -18,
      target: [0.05, 0.0, -0.1],
      perspective: 1850,
      fitWidth: 11.4,
      fitHeight: 10.0,
      minRotY: -40,
      maxRotY: 20,
      minRotX: 72,
      maxRotX: 92,
    },
    directionalLight: {
      direction: [0.75, -0.42, 1.02],
      color: "#f6f7fc",
      intensity: 0.94,
    },
    pointLights: [
      { position: [2.0, 0.0, 1.8], color: "#fff7e8", intensity: 0.52 },
      { position: [2.4, -2.5, -1.6], color: "#cce2f7", intensity: 0.36 },
    ],
    ambientLight: {
      color: "#c5cbd6",
      intensity: 0.68,
    },
    makerMark: {
      cx: cabFrontX + 0.06,
      cy: 3.3,
      cz: floorZ + 0.14,
      width: 1.4,
      height: 0.2,
      color: "rgba(218, 224, 236, 0.45)",
    },
    replayHotspot: {
      cx: 0.52,
      cy: 3.55,
      cz: cabTopZ + 0.26,
      width: 0.9,
      height: 0.8,
      ariaLabel: "Tap the optical loupe to replay convergence",
    },
    showFloorShadow: true,
  };
}

import type { Polygon } from "@layoutit/polycss";
import {
  box,
  buildMiteredFrame,
  cylinder,
  quad,
  rotatePolys,
  translatePolys,
} from "../geometry";
import type { PolyCostumeSpec } from "../types";

export const id = "gallery-frame";

/**
 * Botto: 1800s Baroque Louis XV Gilded Salon Frame.
 * Multi-stepped mitered gold ogee molding, recessed cream linen sight liner,
 * sculpted 3D Baroque corner acanthus clusters + top crown cartouche, twin
 * hanging chains to an upper gallery picture rail, protruding brass picture
 * lamp above, and a leaning bare-wood rejected canvas behind lower-left.
 */
export function build(): PolyCostumeSpec {
  const polygons: Polygon[] = [];
  const openW = 7.4;
  const openH = 5.2;
  const cy = 0;
  const cz = 0.05;

  polygons.push(
    ...buildMiteredFrame({
      innerW: openW,
      innerH: openH,
      cy,
      cz,
      backX: -0.38,
      sideColor: "#6d4e15",
      profile: [
        { innerOffset: 0.0, outerOffset: 0.06, innerX: 0.04, outerX: 0.22, color: "#9c8f78" },
        { innerOffset: 0.06, outerOffset: 0.34, innerX: 0.22, outerX: 0.26, color: "#e6dac2" },
        { innerOffset: 0.34, outerOffset: 0.44, innerX: 0.26, outerX: 0.4, color: "#f6df90" },
        { innerOffset: 0.44, outerOffset: 0.8, innerX: 0.4, outerX: 0.74, color: "#cc9f3a" },
        { innerOffset: 0.8, outerOffset: 1.02, innerX: 0.74, outerX: 0.84, color: "#f8e298" },
        { innerOffset: 1.02, outerOffset: 1.24, innerX: 0.84, outerX: 0.5, color: "#ba8b26" },
        { innerOffset: 1.24, outerOffset: 1.38, innerX: 0.5, outerX: 0.34, color: "#8c6518" },
      ],
    })
  );

  polygons.push(
    ...box(
      [-0.38, cy - openW / 2 - 0.1, cz - openH / 2 - 0.1],
      [0.02, cy + openW / 2 + 0.1, cz + openH / 2 + 0.1],
      "#1b1510",
      { right: false }
    )
  );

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

    polygons.push(
      ...box([0.42, py - 0.36, pz - 0.36], [0.88, py + 0.36, pz + 0.36], "#d9aa3c")
    );
    const diamond = box([-0.12, -0.25, -0.25], [0.12, 0.25, 0.25], "#f8e49c");
    polygons.push(
      ...translatePolys(rotatePolys(diamond, [45, 0, 0]), [0.9, py + sy * 0.1, pz + sz * 0.1])
    );
    polygons.push(
      ...box(
        [0.68, py - sy * 0.38 - 0.13, pz - sz * 0.38 - 0.13],
        [0.95, py - sy * 0.38 + 0.13, pz - sz * 0.38 + 0.13],
        "#f2d478"
      )
    );
  }

  const topEdgeZ = cz + openH / 2 + 1.34;
  polygons.push(
    ...box([0.34, -1.35, topEdgeZ - 0.12], [0.84, 1.35, topEdgeZ + 0.32], "#d8a83b"),
    ...box([0.46, -0.78, topEdgeZ + 0.24], [0.94, 0.78, topEdgeZ + 0.62], "#f4da84"),
    ...translatePolys(
      rotatePolys(box([-0.18, -0.42, -0.18], [0.18, 0.42, 0.18], "#c99a32"), [22, 0, 0]),
      [0.66, -1.45, topEdgeZ + 0.18]
    ),
    ...translatePolys(
      rotatePolys(box([-0.18, -0.42, -0.18], [0.18, 0.42, 0.18], "#c99a32"), [-22, 0, 0]),
      [0.66, 1.45, topEdgeZ + 0.18]
    ),
    ...translatePolys(
      rotatePolys(box([-0.14, -0.22, -0.22], [0.14, 0.22, 0.22], "#fae7a6"), [45, 0, 0]),
      [0.78, 0, topEdgeZ + 0.72]
    )
  );

  const botEdgeZ = cz - openH / 2 - 1.34;
  polygons.push(
    ...box([0.42, -0.75, botEdgeZ - 0.22], [0.88, 0.75, botEdgeZ + 0.12], "#d9a93d"),
    ...translatePolys(
      rotatePolys(box([-0.12, -0.2, -0.2], [0.12, 0.2, 0.2], "#f6de8c"), [45, 0, 0]),
      [0.84, 0, botEdgeZ - 0.14]
    )
  );

  const railZ = 5.32;
  polygons.push(
    ...box([-0.5, -5.0, railZ], [-0.32, 5.0, railZ + 0.14], "#5c4821"),
    ...box([-0.34, -3.55, topEdgeZ - 0.15], [-0.26, -3.47, railZ + 0.04], "#cca545"),
    ...box([-0.34, 3.47, topEdgeZ - 0.15], [-0.26, 3.55, railZ + 0.04], "#cca545"),
    ...box([-0.28, -3.6, railZ - 0.04], [-0.18, -3.42, railZ + 0.18], "#dfba5a"),
    ...box([-0.28, 3.42, railZ - 0.04], [-0.18, 3.6, railZ + 0.18], "#dfba5a")
  );

  for (const armY of [-1.05, 1.05]) {
    polygons.push(
      ...box([-0.42, armY - 0.11, 4.1], [-0.2, armY + 0.11, 4.65], "#9c792a"),
      ...box([-0.22, armY - 0.055, 4.5], [-0.09, armY + 0.055, 5.24], "#c9a03d"),
      ...box([-0.18, armY - 0.055, 5.12], [1.74, armY + 0.055, 5.24], "#ddb44c"),
      ...box([1.64, armY - 0.055, 4.92], [1.76, armY + 0.055, 5.18], "#c9a03d")
    );
  }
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
    quad(
      [1.58, 1.45, 4.66],
      [1.94, 1.45, 4.66],
      [1.94, -1.45, 4.66],
      [1.58, -1.45, 4.66],
      "#fff2bf"
    ),
    ...box([1.74, 1.62, 3.9], [1.79, 1.67, 4.72], "#d4aa42"),
    ...box([1.68, 1.56, 3.64], [1.85, 1.73, 3.92], "#f4da84")
  );

  const rejectedCanvas = [
    ...box([-0.14, -1.25, -1.55], [0.02, 1.25, 1.55], "#dcd0b8"),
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
    id,
    mountLabel: "19th-century gilded salon frame rendered with PolyCSS",
    orbitCue: "Drag frame to orbit",
    roomPalette: {
      wall: [
        "radial-gradient(ellipse 42% 82% at 44% 0%, rgba(235, 200, 126, 0.2) 0%, rgba(212, 168, 42, 0.07) 38%, transparent 74%)",
        "radial-gradient(ellipse 68% 68% at 46% 52%, rgba(72, 60, 48, 0.14) 0%, transparent 72%)",
        "linear-gradient(180deg, #0d0c11 0%, #0a090e 72%, #08070b 100%)",
      ].join(", "),
      seams:
        "linear-gradient(90deg, transparent 0%, transparent calc(33% - 1px), rgba(255,244,218,0.028) 33%, transparent calc(33% + 1px), transparent calc(66% - 1px), rgba(255,244,218,0.028) 66%, transparent calc(66% + 1px))",
      baseboard:
        "linear-gradient(90deg, transparent 0%, rgba(255,244,218,0.04) 20%, rgba(212,168,42,0.1) 46%, rgba(255,244,218,0.04) 80%, transparent 100%)",
      floor: [
        "radial-gradient(ellipse 48% 42% at 44% 12%, rgba(212, 168, 42, 0.08) 0%, rgba(62, 54, 48, 0.07) 48%, transparent 78%)",
        "linear-gradient(180deg, #110f14 0%, #0c0b10 46%, #0a0a0f 100%)",
      ].join(", "),
    },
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
      color: "rgba(44, 28, 6, 0.56)",
      textShadow: "0 0.5px 0 rgba(255, 240, 180, 0.28)",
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

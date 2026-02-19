declare module "d3-force-3d" {
  interface SimulationNode {
    index?: number;
    x?: number;
    y?: number;
    z?: number;
    vx?: number;
    vy?: number;
    vz?: number;
    fx?: number | null;
    fy?: number | null;
    fz?: number | null;
    [key: string]: unknown;
  }

  interface SimulationLink<N extends SimulationNode = SimulationNode> {
    source: N | string | number;
    target: N | string | number;
    index?: number;
    [key: string]: unknown;
  }

  interface Force<N extends SimulationNode = SimulationNode> {
    (alpha: number): void;
  }

  interface Simulation<N extends SimulationNode = SimulationNode> {
    tick(iterations?: number): this;
    nodes(): N[];
    nodes(nodes: N[]): this;
    alpha(): number;
    alpha(alpha: number): this;
    alphaMin(): number;
    alphaMin(min: number): this;
    alphaDecay(): number;
    alphaDecay(decay: number): this;
    alphaTarget(): number;
    alphaTarget(target: number): this;
    velocityDecay(): number;
    velocityDecay(decay: number): this;
    force(name: string): Force<N> | undefined;
    force(name: string, force: Force<N> | null): this;
    stop(): this;
    restart(): this;
    on(typenames: string, listener: ((this: this) => void) | null): this;
  }

  interface LinkForce<N extends SimulationNode = SimulationNode> extends Force<N> {
    id(): (node: N, index: number, nodes: N[]) => string | number;
    id(id: (node: N, index: number, nodes: N[]) => string | number): this;
    strength(): number | ((link: SimulationLink<N>, index: number, links: SimulationLink<N>[]) => number);
    strength(strength: number | ((link: SimulationLink<N>, index: number, links: SimulationLink<N>[]) => number)): this;
    distance(): number | ((link: SimulationLink<N>, index: number, links: SimulationLink<N>[]) => number);
    distance(distance: number | ((link: SimulationLink<N>, index: number, links: SimulationLink<N>[]) => number)): this;
    links(): SimulationLink<N>[];
    links(links: SimulationLink<N>[]): this;
  }

  interface ManyBodyForce<N extends SimulationNode = SimulationNode> extends Force<N> {
    strength(): number | ((node: N, index: number, nodes: N[]) => number);
    strength(strength: number | ((node: N, index: number, nodes: N[]) => number)): this;
    distanceMin(): number;
    distanceMin(distance: number): this;
    distanceMax(): number;
    distanceMax(distance: number): this;
  }

  interface CenterForce<N extends SimulationNode = SimulationNode> extends Force<N> {
    x(): number;
    x(x: number): this;
    y(): number;
    y(y: number): this;
    z(): number;
    z(z: number): this;
    strength(): number;
    strength(strength: number): this;
  }

  export function forceSimulation<N extends SimulationNode = SimulationNode>(
    nodes?: N[],
    numDimensions?: number,
  ): Simulation<N>;

  export function forceLink<N extends SimulationNode = SimulationNode>(
    links?: SimulationLink<N>[],
  ): LinkForce<N>;

  export function forceManyBody<N extends SimulationNode = SimulationNode>(): ManyBodyForce<N>;

  export function forceCenter<N extends SimulationNode = SimulationNode>(
    x?: number,
    y?: number,
    z?: number,
  ): CenterForce<N>;

  export function forceX<N extends SimulationNode = SimulationNode>(
    x?: number | ((node: N) => number),
  ): Force<N>;

  export function forceY<N extends SimulationNode = SimulationNode>(
    y?: number | ((node: N) => number),
  ): Force<N>;

  export function forceZ<N extends SimulationNode = SimulationNode>(
    z?: number | ((node: N) => number),
  ): Force<N>;

  export function forceCollide<N extends SimulationNode = SimulationNode>(
    radius?: number | ((node: N) => number),
  ): Force<N>;

  export function forceRadial<N extends SimulationNode = SimulationNode>(
    radius?: number | ((node: N) => number),
    x?: number,
    y?: number,
    z?: number,
  ): Force<N>;
}

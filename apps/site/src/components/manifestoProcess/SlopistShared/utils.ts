import type { ManifestoProcessData } from "@/lib/manifesto-process";

const PHASE_LABELS: Record<string, string> = {
  research: "Research",
  drafts: "Drafts",
  finals: "Curated Finals",
  schema: "Schema Proposals",
  converted: "Normalized Voices",
  "blind-analysis": "Blind Analysis",
  synthesis: "Synthesis",
  ballots: "Section Ballots",
  assembly: "Assembly",
  final: "Final Surface",
};

const STAGE_LABELS = [
  "Research",
  "Draft Branches",
  "Curated Finals",
  "Schema Proposals",
  "Chosen Schema",
  "Converted",
  "Blind Analysis",
  "Synthesis",
  "Section Candidates",
  "Winning Sections",
  "Assembly",
  "Final Manifesto",
];

export type PhaseSnapshot = {
  key: string;
  label: string;
  produced: number;
  selected: number;
  discarded: number;
  survivalRate: number;
};

export type VoiceSnapshot = {
  voice: string;
  model: string;
  wins: number;
  sourced: number;
};

export function getPhaseSnapshots(data: ManifestoProcessData): PhaseSnapshot[] {
  return data.pyramid.levels.map((level) => ({
    key: level.key,
    label: PHASE_LABELS[level.key] ?? level.label,
    produced: level.produced,
    selected: level.selected,
    discarded: level.discarded,
    survivalRate: level.produced === 0 ? 0 : Math.round((level.selected / level.produced) * 100),
  }));
}

export function getStageLabel(stage: number): string {
  return STAGE_LABELS[stage] ?? `Stage ${stage}`;
}

export function getStageCounts(data: ManifestoProcessData): Array<{ stage: number; label: string; count: number }> {
  const counts = data.growthGraph.nodes.reduce<Record<number, number>>((acc, node) => {
    acc[node.stage] = (acc[node.stage] ?? 0) + 1;
    return acc;
  }, {});

  return Object.entries(counts)
    .map(([stage, count]) => ({
      stage: Number(stage),
      label: getStageLabel(Number(stage)),
      count,
    }))
    .sort((a, b) => a.stage - b.stage);
}

export function getEdgeKindCounts(data: ManifestoProcessData): Array<{ kind: string; count: number }> {
  const counts = data.growthGraph.edges.reduce<Record<string, number>>((acc, edge) => {
    acc[edge.kind] = (acc[edge.kind] ?? 0) + 1;
    return acc;
  }, {});

  return Object.entries(counts)
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count);
}

export function getVoiceSnapshots(data: ManifestoProcessData): VoiceSnapshot[] {
  const modelByVoice = Object.fromEntries(data.voices.map((voice) => [voice.id, voice.model]));

  return Object.entries(data.stats.winningSectionsByVoice)
    .map(([voice, wins]) => ({
      voice,
      model: modelByVoice[voice] ?? voice,
      wins,
      sourced: data.stats.sourceAppearancesByVoice[voice] ?? 0,
    }))
    .sort((a, b) => b.wins - a.wins || b.sourced - a.sourced);
}

export function getTieCount(data: ManifestoProcessData): number {
  return data.ballots.filter((ballot) => ballot.winner.decided_by === "curator").length;
}

export function truncateText(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

export function getPhaseTotals(data: ManifestoProcessData): {
  produced: number;
  selected: number;
  discarded: number;
} {
  return data.pyramid.totals;
}

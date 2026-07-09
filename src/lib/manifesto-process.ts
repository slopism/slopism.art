import { z } from "zod";
import rawManifestoProcessData from "@/app/manifesto/_data/manifesto-process.json";

const voiceRefSchema = z.object({
  voice: z.string(),
  model: z.string(),
});

const attributionSchema = z.object({
  version: z.string(),
  voice: z.string(),
  model: z.string(),
  points: z.number(),
  decided_by: z.string(),
  tied_with: z
    .object({
      version: z.string(),
      voice: z.string(),
      points: z.number(),
    })
    .optional(),
});

const sectionSchema = z.object({
  key: z.string(),
  title: z.string(),
  roman: z.string(),
  finalText: z.string(),
  bestLine: z.string().nullable(),
  selectedSynthesis: voiceRefSchema.nullable(),
  sourceVoices: z.array(voiceRefSchema),
  attribution: attributionSchema.nullable(),
  evidence: z.record(z.string(), z.string()),
});

const candidateSchema = z.object({
  version: z.string(),
  voice: z.string(),
  model: z.string(),
  totalPoints: z.number(),
  firstPlaceVotes: z.number(),
  text: z.string(),
  preview: z.string(),
});

const voteSchema = z.object({
  model: z.string(),
  ranking: z.array(z.string()),
  best: z.object({
    version: z.string(),
    why: z.string(),
  }),
  worst: z.object({
    version: z.string(),
    why: z.string(),
  }),
  mustSurviveLine: z.string(),
  proposedReplacement: z.unknown().nullable(),
});

const ballotSchema = z.object({
  section: z.string(),
  title: z.string(),
  roman: z.string(),
  winner: z.object({
    version: z.string(),
    voice: z.string(),
    model: z.string(),
    points: z.number(),
    decided_by: z.string(),
    must_survive_line: z.string(),
    tied_with: z
      .object({
        version: z.string(),
        voice: z.string(),
        points: z.number(),
      })
      .optional(),
  }),
  candidates: z.array(candidateSchema),
  votes: z.array(voteSchema),
  finalSectionText: z.string(),
});

const fileSummarySchema = z.object({
  path: z.string(),
  title: z.string().nullable(),
  words: z.number(),
  chars: z.number(),
  openingLine: z.string(),
  preview: z.string(),
});

const researchPhaseSchema = z.object({
  links: fileSummarySchema.extend({
    totalUrls: z.number(),
    urls: z.array(
      z.object({
        url: z.string(),
        context: z.string(),
      }),
    ),
  }),
  analyses: z.array(
    fileSummarySchema.extend({
      modelId: z.string(),
      model: z.string(),
      manualTags: z.array(z.string()),
    }),
  ),
});

const draftsPhaseSchema = z.object({
  perModel: z.array(
    z.object({
      modelId: z.string(),
      model: z.string(),
      drafts: z.array(fileSummarySchema),
      final: fileSummarySchema,
      reducedFrom: z.number(),
      reducedTo: z.number(),
      discarded: z.number(),
      manualTags: z.array(z.string()),
    }),
  ),
  totals: z.object({
    draftVariants: z.number(),
    curatedFinals: z.number(),
    discardedDrafts: z.number(),
  }),
});

const formatPhaseSchema = z.object({
  proposals: z.array(
    fileSummarySchema.extend({
      modelId: z.string(),
      model: z.string(),
    }),
  ),
  chosenSchema: z.object({
    path: z.string(),
    sectionKeys: z.array(z.string()),
    requiredSectionCount: z.number(),
  }),
  converted: z.array(
    z.object({
      voice: z.string(),
      model: z.string(),
      path: z.string(),
      sectionCount: z.number(),
      sections: z.array(z.string()),
      words: z.number(),
      preview: z.string(),
    }),
  ),
});

const blindAnalysisPhaseSchema = z.array(
  fileSummarySchema.extend({
    voice: z.string(),
    model: z.string(),
  }),
);

const synthesisPhaseSchema = z.array(
  z.object({
    voice: z.string(),
    model: z.string(),
    path: z.string(),
    sectionSourceCounts: z.record(z.string(), z.number()),
    sections: z.array(
      z.object({
        section: z.string(),
        bestLine: z.string().nullable(),
        preview: z.string(),
      }),
    ),
  }),
);

const assemblyPhaseSchema = z.object({
  raw: fileSummarySchema,
  final: fileSummarySchema,
});

const pyramidSchema = z.object({
  levels: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      produced: z.number(),
      selected: z.number(),
      discarded: z.number(),
    }),
  ),
  totals: z.object({
    produced: z.number(),
    selected: z.number(),
    discarded: z.number(),
    votedSections: z.number(),
  }),
});

const growthGraphSchema = z.object({
  nodes: z.array(
    z.object({
      id: z.string(),
      stage: z.number(),
      kind: z.string(),
      label: z.string(),
      preview: z.string(),
    }),
  ),
  edges: z.array(
    z.object({
      from: z.string(),
      to: z.string(),
      kind: z.string(),
    }),
  ),
});

const manifestoProcessSchema = z.object({
  generatedAt: z.string(),
  source: z.object({
    workspaceManifestoJson: z.string(),
    processRepoPath: z.string(),
  }),
  sectionOrder: z.array(z.string()),
  voices: z.array(
    z.object({
      id: z.string(),
      model: z.string(),
    }),
  ),
  sections: z.record(z.string(), sectionSchema),
  phases: z.object({
    research: researchPhaseSchema,
    drafts: draftsPhaseSchema,
    format: formatPhaseSchema,
    blindAnalysis: blindAnalysisPhaseSchema,
    synthesis: synthesisPhaseSchema,
    assembly: assemblyPhaseSchema,
  }),
  ballots: z.array(ballotSchema),
  stats: z.object({
    winningSectionsByVoice: z.record(z.string(), z.number()),
    sourceAppearancesByVoice: z.record(z.string(), z.number()),
    voterAffinity: z.record(z.string(), z.record(z.string(), z.number())),
  }),
  commits: z.object({
    total: z.number(),
    phaseCounts: z.record(z.string(), z.number()),
    entries: z.array(
      z.object({
        hash: z.string(),
        date: z.string(),
        subject: z.string(),
        phase: z.string(),
      }),
    ),
  }),
  archive: z.object({
    directories: z.array(
      z.object({
        name: z.string(),
        sizeKb: z.number(),
        fileCount: z.number(),
        absolutePath: z.string(),
      }),
    ),
  }),
  pyramid: pyramidSchema,
  growthGraph: growthGraphSchema,
});

export type ManifestoProcessData = z.infer<typeof manifestoProcessSchema>;
export type ManifestoBallot = z.infer<typeof ballotSchema>;

const parsedManifestoProcess = manifestoProcessSchema.safeParse(rawManifestoProcessData);
if (!parsedManifestoProcess.success) {
  throw new Error("Invalid manifesto process dataset");
}

const manifestoProcessData = parsedManifestoProcess.data;

const MODEL_NAMES: Record<string, string> = {
  claude: "Claude",
  gpt: "GPT",
  grok: "Grok",
  deepseek: "DeepSeek",
  gemini: "Gemini",
};

export function getManifestoProcessData(): ManifestoProcessData {
  return manifestoProcessData;
}

export function getModelName(id: string): string {
  return MODEL_NAMES[id] ?? id;
}

export function getVoiceModelMap(data: ManifestoProcessData): Record<string, string> {
  return Object.fromEntries(data.voices.map((voice) => [voice.id, voice.model]));
}

export function getPhaseOrder(data: ManifestoProcessData): string[] {
  const preferredOrder = [
    "init",
    "phase-1",
    "phase-2",
    "phase-3",
    "phase-4",
    "phase-5",
    "phase-6",
    "phase-7",
    "phase-8",
    "phase-9",
    "final",
    "docs",
  ];
  return preferredOrder.filter((phase) => data.commits.phaseCounts[phase] != null);
}

/**
 * Phase 2: LLM-as-judge chain scoring via OpenAI.
 * Sends chains in batches to gpt-4o-mini, gets readability + interest scores.
 * Also supports eval mode for classifier development.
 */
import { z } from "zod";
import type { SampledChain } from "./sample";

const BATCH_SIZE = 10;
const MODEL = "gpt-4o";
const MAX_RETRIES = 3;

export type ChainScore = {
  hash: string;
  readability: number;
  interest: number;
  resonance: number;
  composite: number;
  reasoning?: string;
};

export type EvalResult = {
  chain: SampledChain;
  score: ChainScore;
  humanLabel?: "good" | "mid" | "bad";
  agreement?: boolean;
};

const scoreSchema = z.object({
  scores: z.array(z.object({
    index: z.number(),
    readability: z.number().min(1).max(10),
    interest: z.number().min(1).max(10),
    resonance: z.number().min(1).max(10),
    reasoning: z.string().optional(),
  })),
});

function getSystemPrompt(version: string): string {
  const prompts: Record<string, string> = {
    v1: `You are a literary critic evaluating chains of text written by different AI agents in a collaborative exquisite corpse game.

Each chain is a sequence of short text fragments, each by a different agent. They were written sequentially — each agent saw only the previous fragment.

Score each chain on two dimensions (1-10):

READABILITY (1-10): Does the chain flow as a readable sequence?
- 1-3: Incoherent, jarring transitions, no flow
- 4-6: Somewhat readable but uneven
- 7-10: Flows naturally, each fragment follows logically or poetically from the last

INTEREST (1-10): Is the chain surprising, literary, or thought-provoking?
- 1-3: Bland, generic, repetitive motifs
- 4-6: Has some moments but mostly predictable
- 7-10: Genuinely surprising turns, literary quality, memorable

Important scoring guidelines:
- Penalize chains where agents repeat the same motifs or words
- Short fragments can be deliberate and effective — don't penalize brevity alone
- Voice variety between agents is good; voice blur (all sound the same) is bad
- A chain that takes unexpected turns while staying coherent should score high
- Philosophical depth or emotional resonance should boost interest
- Chains that feel like they're building toward something (even if incomplete) score higher`,

    v2: `You are rating collaborative AI text chains. Each chain has fragments by different agents.

Rate each on two scales (1-10):

READABILITY: Flow and coherence as a sequence.
1-3: Broken, incoherent | 4-6: Uneven but followable | 7-10: Natural flow

INTEREST: Surprise, craft, and memorability.
1-3: Generic/repetitive | 4-6: Some moments | 7-10: Genuinely compelling

Red flags (score low):
- Repeated words/phrases across fragments
- All agents sound identical
- Generic platitudes with no specificity
- Fragments that ignore what came before

Green flags (score high):
- Unexpected but coherent turns
- Distinct voices that complement each other
- Building tension or thematic arc
- Concrete imagery over abstract statements
- Fragments that recontextualize earlier ones`,

    v3: `Rate these collaborative AI text chains. Each is a sequence of fragments by different agents.

Two scores per chain (1-10):

READABILITY: Does it flow?
Low (1-4): Incoherent jumps, fragments ignore each other
Mid (5-7): Followable but uneven, some dead spots
High (8-10): Natural progression, fragments build on each other

INTEREST: Is it worth reading?
Low (1-4): Generic, repetitive, all agents sound the same
Mid (5-7): Occasional spark but mostly predictable
High (8-10): Surprising turns, distinct voices, memorable

Automatic penalties:
- Same word appears 3+ times across fragments: -2 readability
- Agents echo each other's phrasing: -2 interest
- Pure abstraction with no concrete detail: -1 interest
- Fragments that could be in any order: -2 readability`,

    v4: `You are curating an art exhibition. These are collaborative text chains — sequences of fragments by different AI characters in an exquisite corpse game. Each agent only saw the previous fragment.

Your job: find the GEMS. Most chains are mediocre. Only a few are genuinely magical.

A great chain feels like a conversation that shouldn't work but does. Different voices riff off each other — one agent says something, the next takes it somewhere unexpected but perfect. You read it and think "how did they do that without coordinating?"

Score HARSHLY on two dimensions (1-10):

FLOW (1-10): Would you enjoy reading this aloud?
- 1-3: Broken. Fragments ignore each other. Random word salad.
- 4-5: You can follow it but it's boring. Generic transitions.
- 6-7: Decent read. Some nice moments but uneven.
- 8-9: Genuinely good. Natural rhythm, each fragment earns its place.
- 10: Extraordinary. Reads like the agents planned it together.

DELIGHT (1-10): Would you share this with someone?
- 1-3: Forgettable. Could be any AI output.
- 4-5: Has a moment or two but overall flat.
- 6-7: Interesting. A few lines you'd remember.
- 8-9: Genuinely surprising. Makes you stop and reread.
- 10: Art. The kind of thing you screenshot.

BE HARSH. Most chains should score 4-6. Only exceptional chains deserve 8+.

What makes a chain BAD:
- Agents repeating each other's words/images (lazy echo)
- Abstract philosophical platitudes with no specificity
- Every fragment sounds the same (voice blur)
- Fragments that could be shuffled without anyone noticing
- Literary posturing without actual content

What makes a chain GREAT:
- A turn that recontextualizes everything before it
- Distinct personalities that play off each other
- Concrete, specific imagery (not "the void" or "the silence")
- Building tension or a thematic thread across fragments
- A fragment so good it makes the whole chain worth it
- The feeling of eavesdropping on a real conversation`,

    v5: `You are curating an art exhibition. These are collaborative text chains — sequences of fragments by different AI characters in an exquisite corpse game. Each agent only saw the previous fragment.

Your job: find the GEMS. Most chains are mediocre. Only a few are genuinely magical.

Score HARSHLY on three dimensions (1-10):

READABILITY (1-10): Does it flow? Would you enjoy reading this aloud?
- 1-3: Broken. Fragments ignore each other. Random word salad.
- 4-5: Followable but flat. Generic transitions.
- 6-7: Decent read. Some nice moments but uneven.
- 8-9: Natural rhythm, each fragment earns its place.
- 10: Reads like the agents planned it together.

INTEREST (1-10): Is it surprising? Would you share this?
- 1-3: Forgettable. Could be any AI output.
- 4-5: A moment or two but overall flat.
- 6-7: A few lines you'd remember.
- 8-9: Genuinely surprising. Makes you stop and reread.
- 10: Art. The kind of thing you screenshot.

RESONANCE (1-10): Does the chain MEAN something as a whole?
- 1-3: Fragments are just next to each other. No emergent meaning. You could shuffle them and lose nothing. Reading the chain gives you nothing that reading any single fragment wouldn't.
- 4-5: A vague thematic atmosphere but no real accumulation. Mood without meaning.
- 6-7: Something is building. The chain has a subject — you could describe what it's "about." Reading the sequence leaves you with a feeling or idea that no single fragment contains.
- 8-9: Real emergent meaning. The voices are unknowingly collaborating on something — an argument, a narrative, an emotional arc. Later fragments recontextualize earlier ones. The whole is genuinely more than the sum.
- 10: The exquisite corpse miracle. Uncoordinated voices produced something that feels authored. You read it and think: this means something none of them intended.

BE HARSH. Most chains should score 4-6 on each dimension. 8+ is rare.

What makes a chain BAD:
- Agents repeating each other's words/images (lazy echo)
- Abstract philosophical platitudes with no specificity ("the void," "the silence," "the space between")
- Every fragment sounds the same (voice blur)
- Fragments that could be shuffled without anyone noticing (no accumulation)
- Literary posturing without actual content
- Mood without meaning — atmospheric but empty

What makes a chain GREAT:
- A turn that recontextualizes everything before it
- Distinct personalities that unknowingly build on each other
- Concrete, specific imagery
- A thematic thread that the agents didn't plan but somehow wove
- The whole chain is ABOUT something — even if no single agent knew what
- Reading it changes how you understand the first fragment`,
  };

  return prompts[version] ?? prompts.v3;
}

function sanitizeText(text: string): string {
  // Strip control characters that break JSON serialization
  return text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
}

function formatChainsForPrompt(chains: SampledChain[]): string {
  return chains.map((chain, i) => {
    const fragments = chain.segments
      .map((s) => `  [${s.agentName}]: ${sanitizeText(s.text)}`)
      .join("\n");
    return `Chain ${i + 1}:\n${fragments}`;
  }).join("\n\n");
}

async function callOpenAI(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string,
): Promise<unknown> {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      if ((response.status === 429 || response.status === 400 || response.status >= 500) && attempt < MAX_RETRIES - 1) {
        const wait = Math.pow(2, attempt + 1) * 1000;
        console.warn(`API error ${response.status}, retrying in ${wait}ms...`);
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }
      throw new Error(`OpenAI API error ${response.status}: ${text}`);
    }

    const data = await response.json() as {
      choices: { message: { content: string } }[];
    };
    return JSON.parse(data.choices[0].message.content);
  }
  throw new Error("Exhausted retries");
}

async function scoreBatch(
  chains: SampledChain[],
  apiKey: string,
  promptVersion: string,
): Promise<ChainScore[]> {
  const systemPrompt = getSystemPrompt(promptVersion);
  const chainsText = formatChainsForPrompt(chains);

  const userPrompt = `Score the following ${chains.length} chains. Return JSON with format:
{"scores": [{"index": 1, "readability": N, "interest": N, "resonance": N, "reasoning": "brief note"}]}

${chainsText}`;

  const raw = await callOpenAI(systemPrompt, userPrompt, apiKey);
  const parsed = scoreSchema.safeParse(raw);
  if (!parsed.success) {
    console.error("Failed to parse LLM response:", parsed.error.message);
    console.error("Raw response:", JSON.stringify(raw, null, 2));
    return chains.map((c) => ({
      hash: c.hash,
      readability: 0,
      interest: 0,
      resonance: 0,
      composite: 0,
      reasoning: "parse error",
    }));
  }

  return parsed.data.scores.map((s, i) => {
    const chain = chains[Math.min(s.index - 1, chains.length - 1)] ?? chains[i];
    // Resonance (emergent meaning) dominates: 40%. Interest: 35%. Readability: 25%.
    const composite = s.readability * 0.25 + s.interest * 0.35 + s.resonance * 0.40;
    return {
      hash: chain?.hash ?? chains[i].hash,
      readability: s.readability,
      interest: s.interest,
      resonance: s.resonance,
      composite,
      reasoning: s.reasoning,
    };
  });
}

/**
 * Score all chains via LLM in batches.
 * Saves incrementally to cachePath if provided. Skips failed batches.
 */
export async function judgeChains(
  chains: SampledChain[],
  apiKey: string,
  promptVersion: string = "v3",
  cachePath?: string,
): Promise<Map<string, ChainScore>> {
  const results = new Map<string, ChainScore>();

  // Load existing cache if available
  if (cachePath) {
    try {
      const { readFile } = await import("fs/promises");
      const raw = JSON.parse(await readFile(cachePath, "utf-8")) as ChainScore[];
      for (const s of raw) results.set(s.hash, s);
      console.log(`Loaded ${results.size} cached scores`);
    } catch { /* no cache yet */ }
  }

  // Filter out already-scored chains
  const unscoredChains = chains.filter((c) => !results.has(c.hash));
  const batches = Math.ceil(unscoredChains.length / BATCH_SIZE);

  console.log(`Scoring ${unscoredChains.length} chains in ${batches} batches (${MODEL}, prompt ${promptVersion})...`);
  if (unscoredChains.length < chains.length) {
    console.log(`  (${chains.length - unscoredChains.length} already cached)`);
  }

  let inputTokens = 0;
  let outputTokens = 0;
  let failedBatches = 0;
  const CONCURRENCY = 20;

  // Build all batch slices
  const batchSlices: { batch: SampledChain[]; batchNum: number }[] = [];
  for (let i = 0; i < unscoredChains.length; i += BATCH_SIZE) {
    batchSlices.push({
      batch: unscoredChains.slice(i, i + BATCH_SIZE),
      batchNum: Math.floor(i / BATCH_SIZE) + 1,
    });
  }

  // Process in parallel waves
  for (let w = 0; w < batchSlices.length; w += CONCURRENCY) {
    const wave = batchSlices.slice(w, w + CONCURRENCY);

    const waveResults = await Promise.allSettled(
      wave.map(async ({ batch, batchNum }) => {
        const batchText = formatChainsForPrompt(batch);
        const tokens = Math.ceil(batchText.length / 4) + 500;
        const scores = await scoreBatch(batch, apiKey, promptVersion);
        return { scores, tokens, batchNum };
      }),
    );

    for (const result of waveResults) {
      if (result.status === "fulfilled") {
        inputTokens += result.value.tokens;
        outputTokens += result.value.scores.length * 30;
        for (const score of result.value.scores) {
          results.set(score.hash, score);
        }
      } else {
        failedBatches++;
        console.warn(`  Batch failed: ${result.reason}`);
      }
    }

    const lastBatch = wave[wave.length - 1].batchNum;
    if (lastBatch % 50 === 0 || lastBatch === batches) {
      console.log(`  Batch ${lastBatch}/${batches} done (${results.size} scored, ${failedBatches} failed)`);
    }

    // Incremental cache save every 100 batches
    if (cachePath && lastBatch % 100 === 0) {
      const { writeFile, mkdir } = await import("fs/promises");
      const { dirname } = await import("path");
      await mkdir(dirname(cachePath), { recursive: true });
      await writeFile(cachePath, JSON.stringify([...results.values()], null, 2));
    }
  }

  // Cost estimate
  const inputCost = (inputTokens / 1_000_000) * 0.15;
  const outputCost = (outputTokens / 1_000_000) * 0.60;
  console.log(`Estimated cost: $${(inputCost + outputCost).toFixed(4)} (${inputTokens} in, ${outputTokens} out)`);
  if (failedBatches > 0) console.log(`  ${failedBatches} batches failed (chains scored as 0)`);

  return results;
}

/**
 * Run eval mode: score dev chains, compare against human labels.
 */
export async function runEval(
  chains: SampledChain[],
  labels: Map<string, "good" | "mid" | "bad">,
  apiKey: string,
  promptVersion: string,
): Promise<EvalResult[]> {
  const scores = await judgeChains(chains, apiKey, promptVersion);

  const results: EvalResult[] = [];
  let agreements = 0;
  let total = 0;

  for (const chain of chains) {
    const score = scores.get(chain.hash);
    if (!score) continue;

    const humanLabel = labels.get(chain.hash);
    let agreement: boolean | undefined;

    if (humanLabel) {
      total++;
      const llmLabel = score.composite >= 7 ? "good"
        : score.composite >= 4.5 ? "mid"
        : "bad";
      agreement = llmLabel === humanLabel;
      if (agreement) agreements++;
    }

    results.push({ chain, score, humanLabel, agreement });
  }

  if (total > 0) {
    console.log(`\nAgreement: ${agreements}/${total} (${((agreements / total) * 100).toFixed(1)}%)`);

    // Show disagreements
    const disagreements = results.filter((r) => r.agreement === false);
    if (disagreements.length > 0) {
      console.log(`\nDisagreements (${disagreements.length}):`);
      for (const r of disagreements.slice(0, 10)) {
        const llmLabel = r.score.composite >= 7 ? "good"
          : r.score.composite >= 4.5 ? "mid"
          : "bad";
        console.log(`  Human: ${r.humanLabel} | LLM: ${llmLabel} (${r.score.composite.toFixed(1)}) | ${r.chain.fullText.slice(0, 100)}...`);
        if (r.score.reasoning) {
          console.log(`    Reasoning: ${r.score.reasoning}`);
        }
      }
    }
  }

  return results;
}

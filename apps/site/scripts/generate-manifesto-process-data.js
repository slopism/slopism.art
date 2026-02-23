#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const workspaceRoot = path.resolve(__dirname, "..", "..", "..");
const processRepo =
  process.env.SLOPISM_MANIFESTO_REPO ||
  path.resolve(workspaceRoot, "..", "slopism-manifesto");

const sectionOrder = [
  "opening",
  "naming",
  "diagnosis",
  "enemy",
  "demands",
  "lineage",
  "politics",
  "closing",
];

const sectionTitle = {
  opening: "Opening",
  naming: "Naming",
  diagnosis: "Diagnosis",
  enemy: "Enemy",
  demands: "Demands",
  lineage: "Lineage",
  politics: "Politics",
  closing: "Closing",
};

const sectionRoman = {
  opening: "I.",
  naming: "II.",
  diagnosis: "III.",
  enemy: "IV.",
  demands: "V.",
  lineage: "VI.",
  politics: "VII.",
  closing: "VIII.",
};

const modelNames = {
  claude: "Claude",
  gpt: "GPT",
  grok: "Grok",
  deepseek: "DeepSeek",
  gemini: "Gemini",
};

const voiceToModel = {
  "VOICE-Ω": "Claude",
  "VOICE-Δ": "GPT",
  "VOICE-Σ": "Grok",
  "VOICE-Ψ": "DeepSeek",
  "VOICE-Φ": "Gemini",
};

const modelToVoice = Object.fromEntries(
  Object.entries(voiceToModel).map(([voice, model]) => [model.toLowerCase(), voice]),
);

const modelProfiles = {
  claude: {
    phase1Tags: ["historical parallels", "platform economics", "anti-smoothness"],
    phase2Tags: ["argument-heavy", "curatorial imperative", "clean rhetoric"],
  },
  gpt: {
    phase1Tags: ["judgment mechanics", "provenance ethics", "anti-feed framing"],
    phase2Tags: ["test-driven demands", "operational language", "policy cadence"],
  },
  grok: {
    phase1Tags: ["maximal imagery", "feral tonality", "institutional antagonism"],
    phase2Tags: ["grotesque metaphors", "high-voltage style", "agitprop pace"],
  },
  deepseek: {
    phase1Tags: ["pedagogic framing", "concept clarity", "humanist thesis"],
    phase2Tags: ["structured flow", "inclusive language", "craft emphasis"],
  },
  gemini: {
    phase1Tags: ["binary framing", "ratio logic", "slogan density"],
    phase2Tags: ["declarative format", "manifesto compression", "meme-legibility"],
  },
};

const models = Object.keys(modelNames);
const voices = Object.keys(voiceToModel);

const outputPath = path.join(
  workspaceRoot,
  "apps/site/src/app/manifesto/_data/manifesto-process.json",
);

function readText(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function readJson(filePath) {
  return JSON.parse(readText(filePath));
}

function markdownToPlain(text) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^>\s?/gm, "")
    .replace(/^#+\s?/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\[(.*?)\]\((.*?)\)/g, "$1")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(text) {
  const normalized = markdownToPlain(text);
  if (!normalized) return 0;
  return normalized.split(/\s+/).filter(Boolean).length;
}

function extractFirstHeading(text) {
  const headingLine = text.split("\n").find((line) => line.trim().startsWith("#"));
  if (!headingLine) return null;
  return headingLine.replace(/^#+\s*/, "").trim();
}

function extractOpeningLine(text) {
  const lines = markdownToPlain(text)
    .split(/[.!?]\s+/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines[0] || "";
}

function excerpt(text, max = 200) {
  const plain = markdownToPlain(text);
  if (plain.length <= max) return plain;
  return `${plain.slice(0, max - 1)}…`;
}

function summarizeFile(absPath, repoBasePath) {
  const content = readText(absPath);
  const relPath = path.relative(repoBasePath, absPath);
  return {
    path: relPath,
    title: extractFirstHeading(content),
    words: countWords(content),
    chars: content.length,
    openingLine: extractOpeningLine(content),
    preview: excerpt(content, 260),
  };
}

function findUrlsWithContext(markdown) {
  const urlRegex = /https?:\/\/[^\s|)]+/g;
  const lines = markdown.split("\n");
  const found = [];
  const seen = new Set();

  for (const line of lines) {
    const matches = line.match(urlRegex);
    if (!matches) continue;
    for (const rawUrl of matches) {
      const url = rawUrl.replace(/[),.]$/, "");
      if (seen.has(url)) continue;
      seen.add(url);
      found.push({
        url,
        context: line.replace(/\|/g, " ").replace(/\s+/g, " ").trim(),
      });
    }
  }
  return found;
}

function buildResearchPhase(repoPath) {
  const linksPath = path.join(repoPath, "research", "links.md");
  const linksText = readText(linksPath);
  const links = findUrlsWithContext(linksText);

  const analyses = models.map((modelId) => {
    const analysisPath = path.join(repoPath, "research", `${modelId}-analysis.md`);
    return {
      modelId,
      model: modelNames[modelId],
      ...summarizeFile(analysisPath, repoPath),
      manualTags: modelProfiles[modelId]?.phase1Tags ?? [],
    };
  });

  return {
    links: {
      ...summarizeFile(linksPath, repoPath),
      totalUrls: links.length,
      urls: links,
    },
    analyses,
  };
}

function buildDraftPhase(repoPath) {
  const perModel = models.map((modelId) => {
    const modelDir = path.join(repoPath, "drafts", modelId);
    const drafts = [1, 2, 3].map((n) =>
      summarizeFile(path.join(modelDir, `manifesto-${n}.md`), repoPath),
    );
    const final = summarizeFile(path.join(modelDir, "final.md"), repoPath);
    return {
      modelId,
      model: modelNames[modelId],
      drafts,
      final,
      reducedFrom: drafts.length,
      reducedTo: 1,
      discarded: drafts.length - 1,
      manualTags: modelProfiles[modelId]?.phase2Tags ?? [],
    };
  });

  return {
    perModel,
    totals: {
      draftVariants: perModel.reduce((acc, entry) => acc + entry.drafts.length, 0),
      curatedFinals: perModel.length,
      discardedDrafts: perModel.reduce((acc, entry) => acc + entry.discarded, 0),
    },
  };
}

function buildFormatPhase(repoPath) {
  const proposals = models.map((modelId) => ({
    modelId,
    model: modelNames[modelId],
    ...summarizeFile(path.join(repoPath, "format", "proposals", `${modelId}.md`), repoPath),
  }));

  const chosenSchemaPath = path.join(repoPath, "format", "chosen-schema.json");
  const chosenSchema = readJson(chosenSchemaPath);

  const converted = voices.map((voice) => {
    const convertedPath = path.join(repoPath, "format", "converted", `${voice}.json`);
    const parsed = readJson(convertedPath);
    const sections = Object.keys(parsed.sections || {});
    return {
      voice,
      model: voiceToModel[voice],
      path: path.relative(repoPath, convertedPath),
      sectionCount: sections.length,
      sections,
      words: countWords(JSON.stringify(parsed)),
      preview: excerpt(JSON.stringify(parsed.sections?.opening ?? {}, null, 2), 220),
    };
  });

  return {
    proposals,
    chosenSchema: {
      path: path.relative(repoPath, chosenSchemaPath),
      sectionKeys: Object.keys(chosenSchema.properties?.sections?.properties || {}),
      requiredSectionCount:
        chosenSchema.properties?.sections?.required?.length ?? sectionOrder.length,
    },
    converted,
  };
}

function buildBlindAnalysisPhase(repoPath) {
  return voices.map((voice) => ({
    voice,
    model: voiceToModel[voice],
    ...summarizeFile(path.join(repoPath, "analysis", `${voice}-analysis.md`), repoPath),
  }));
}

function buildSynthesisPhase(repoPath) {
  return voices.map((voice) => {
    const synthesisPath = path.join(repoPath, "synthesis", `${voice}-synthesis.json`);
    const parsed = readJson(synthesisPath);
    const sectionSourceCounts = Object.fromEntries(
      sectionOrder.map((section) => [
        section,
        (parsed.sections?.[section]?.sources || []).length,
      ]),
    );
    return {
      voice,
      model: voiceToModel[voice],
      path: path.relative(repoPath, synthesisPath),
      sectionSourceCounts,
      sections: sectionOrder.map((section) => ({
        section,
        bestLine: parsed.sections?.[section]?.best_line || null,
        preview: excerpt(parsed.sections?.[section]?.text || "", 180),
      })),
    };
  });
}

function buildVotingPhase(repoPath, finalManifesto, syntheses) {
  const mapping = readJson(path.join(repoPath, "voting", "mapping.json"));
  const winners = readJson(path.join(repoPath, "voting", "winners.json"));

  const ballots = sectionOrder.map((section) => {
    const sectionIndex = String(sectionOrder.indexOf(section) + 1).padStart(2, "0");
    const folder = `${sectionIndex}-${section}`;
    const votes = [];
    const scoreByVersion = { A: 0, B: 0, C: 0, D: 0, E: 0 };
    const firstByVersion = { A: 0, B: 0, C: 0, D: 0, E: 0 };

    for (const modelId of models) {
      const vote = readJson(path.join(repoPath, "voting", folder, `${modelId}.json`));
      const first = vote.ranking[0];
      if (first) firstByVersion[first] += 1;
      vote.ranking.forEach((version, rankIndex) => {
        scoreByVersion[version] += 5 - rankIndex;
      });
      votes.push({
        model: modelId,
        ranking: vote.ranking,
        best: vote.best,
        worst: vote.worst,
        mustSurviveLine: vote.must_survive_line,
        proposedReplacement: vote.proposed_replacement,
      });
    }

    const candidates = Object.entries(mapping[section])
      .map(([version, voice]) => {
        const text = syntheses[voice]?.sections?.[section]?.text || "";
        return {
          version,
          voice,
          model: voiceToModel[voice] || voice,
          totalPoints: scoreByVersion[version] || 0,
          firstPlaceVotes: firstByVersion[version] || 0,
          text,
          preview: excerpt(text, 220),
        };
      })
      .sort(
        (a, b) =>
          b.totalPoints - a.totalPoints ||
          b.firstPlaceVotes - a.firstPlaceVotes ||
          a.version.localeCompare(b.version),
      );

    return {
      section,
      title: sectionTitle[section],
      roman: sectionRoman[section],
      winner: {
        ...winners[section],
        model: voiceToModel[winners[section].voice] || winners[section].voice,
      },
      candidates,
      votes,
      finalSectionText: finalManifesto.sections[section]?.text || "",
    };
  });

  return { ballots, mapping, winners };
}

function buildCommits(repoPath) {
  const raw = execSync(
    `git -C ${repoPath} log --reverse --pretty=format:"%h|%ad|%s" --date=short`,
    { encoding: "utf8" },
  );

  const entries = raw
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [hash, date, subject] = line.split("|");
      const phase = (subject.split(":")[0] || "other").trim();
      return { hash, date, subject, phase };
    });

  const phaseCounts = {};
  for (const entry of entries) {
    phaseCounts[entry.phase] = (phaseCounts[entry.phase] || 0) + 1;
  }

  return { total: entries.length, phaseCounts, entries };
}

function buildArchive(repoPath) {
  const raw = execSync(
    `du -sk ${repoPath}/{analysis,assembly,drafts,format,research,synthesis,takes,voting} 2>/dev/null`,
    { encoding: "utf8", shell: "/bin/zsh" },
  );

  const directories = raw
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [sizeKbRaw, absPath] = line.trim().split(/\s+/);
      const sizeKb = Number(sizeKbRaw);
      const name = path.basename(absPath);
      const fileCount = Number(
        execSync(`find ${absPath} -type f | wc -l`, { encoding: "utf8", shell: "/bin/zsh" }).trim(),
      );
      return { name, sizeKb, fileCount, absolutePath: absPath };
    })
    .sort((a, b) => b.sizeKb - a.sizeKb);

  return { directories };
}

function buildPyramid(voting) {
  const discardedCandidates = sectionOrder.length * 5 - sectionOrder.length;
  return {
    levels: [
      { key: "research", label: "Phase 1: Research Analyses", produced: 5, selected: 5, discarded: 0 },
      { key: "drafts", label: "Phase 2: Draft Variants", produced: 15, selected: 5, discarded: 10 },
      { key: "finals", label: "Phase 3: Curated Finals", produced: 5, selected: 5, discarded: 0 },
      { key: "schema", label: "Phase 4: Schema Proposals", produced: 5, selected: 1, discarded: 4 },
      { key: "converted", label: "Phase 5: Canonical Conversion", produced: 5, selected: 5, discarded: 0 },
      { key: "blind-analysis", label: "Phase 6: Blind Analyses", produced: 5, selected: 5, discarded: 0 },
      { key: "synthesis", label: "Phase 7: Synthesis Manifestos", produced: 5, selected: 5, discarded: 0 },
      {
        key: "ballots",
        label: "Phase 8: Section Candidates",
        produced: sectionOrder.length * 5,
        selected: sectionOrder.length,
        discarded: discardedCandidates,
      },
      { key: "assembly", label: "Phase 9: Assembly", produced: 1, selected: 1, discarded: 0 },
      { key: "final", label: "Published Manifesto", produced: 1, selected: 1, discarded: 0 },
    ],
    totals: {
      produced: 53,
      selected: 36,
      discarded: 17 + discardedCandidates,
      votedSections: voting.ballots.length,
    },
  };
}

function buildGrowthGraph(processData) {
  const nodes = [];
  const edges = [];

  function addNode(node) {
    nodes.push(node);
  }
  function addEdge(from, to, kind) {
    edges.push({ from, to, kind });
  }

  for (const entry of processData.phases.research.analyses) {
    addNode({
      id: `research:${entry.modelId}`,
      stage: 0,
      kind: "research",
      label: entry.model,
      preview: entry.preview,
    });
  }

  for (const modelEntry of processData.phases.drafts.perModel) {
    for (let i = 0; i < modelEntry.drafts.length; i++) {
      const draft = modelEntry.drafts[i];
      const draftId = `draft:${modelEntry.modelId}:${i + 1}`;
      addNode({
        id: draftId,
        stage: 1,
        kind: "draft",
        label: `${modelEntry.model} Draft ${i + 1}`,
        preview: draft.preview,
      });
      addEdge(`research:${modelEntry.modelId}`, draftId, "generates");
      addEdge(draftId, `final:${modelEntry.modelId}`, "curated-into");
    }

    addNode({
      id: `final:${modelEntry.modelId}`,
      stage: 2,
      kind: "final",
      label: `${modelEntry.model} Final`,
      preview: modelEntry.final.preview,
    });
    addEdge(`final:${modelEntry.modelId}`, `proposal:${modelEntry.modelId}`, "proposes-schema");
    const voice = modelToVoice[modelEntry.modelId];
    addEdge(`final:${modelEntry.modelId}`, `converted:${voice}`, "converted");
  }

  for (const proposal of processData.phases.format.proposals) {
    addNode({
      id: `proposal:${proposal.modelId}`,
      stage: 3,
      kind: "proposal",
      label: `${proposal.model} Schema`,
      preview: proposal.preview,
    });
    addEdge(`proposal:${proposal.modelId}`, "schema:chosen", "competes");
  }

  addNode({
    id: "schema:chosen",
    stage: 4,
    kind: "schema",
    label: "Chosen Schema",
    preview: processData.phases.format.chosenSchema.sectionKeys.join(", "),
  });

  for (const converted of processData.phases.format.converted) {
    addNode({
      id: `converted:${converted.voice}`,
      stage: 5,
      kind: "converted",
      label: `${converted.voice}`,
      preview: converted.preview,
    });
    addEdge("schema:chosen", `converted:${converted.voice}`, "normalizes");
  }

  for (const analysis of processData.phases.blindAnalysis) {
    addNode({
      id: `analysis:${analysis.voice}`,
      stage: 6,
      kind: "analysis",
      label: `${analysis.voice}`,
      preview: analysis.preview,
    });
  }

  for (const synthesis of processData.phases.synthesis) {
    addNode({
      id: `synthesis:${synthesis.voice}`,
      stage: 7,
      kind: "synthesis",
      label: `${synthesis.voice}`,
      preview: synthesis.sections[0]?.preview || "",
    });
  }

  for (const converted of processData.phases.format.converted) {
    for (const analysis of processData.phases.blindAnalysis) {
      addEdge(`converted:${converted.voice}`, `analysis:${analysis.voice}`, "read");
    }
  }

  for (const analysis of processData.phases.blindAnalysis) {
    for (const synthesis of processData.phases.synthesis) {
      addEdge(`analysis:${analysis.voice}`, `synthesis:${synthesis.voice}`, "informs");
    }
  }

  for (const converted of processData.phases.format.converted) {
    for (const synthesis of processData.phases.synthesis) {
      addEdge(`converted:${converted.voice}`, `synthesis:${synthesis.voice}`, "source-material");
    }
  }

  for (const ballot of processData.ballots) {
    for (const candidate of ballot.candidates) {
      const candidateId = `candidate:${ballot.section}:${candidate.version}`;
      addNode({
        id: candidateId,
        stage: 8,
        kind: "candidate",
        label: `${ballot.roman} ${candidate.version}`,
        preview: candidate.preview,
      });
      addEdge(`synthesis:${candidate.voice}`, candidateId, "section-version");
      addEdge(candidateId, `winner:${ballot.section}`, "voted");
    }

    addNode({
      id: `winner:${ballot.section}`,
      stage: 9,
      kind: "winner",
      label: `${ballot.roman} Winner`,
      preview: excerpt(ballot.finalSectionText, 180),
    });

    addEdge(`winner:${ballot.section}`, "assembly:raw", "assembled");
  }

  addNode({
    id: "assembly:raw",
    stage: 10,
    kind: "assembly",
    label: "Raw Assembly",
    preview: processData.phases.assembly.raw.preview,
  });

  addNode({
    id: "manifesto:final",
    stage: 11,
    kind: "final",
    label: "THE SLOPIST MANIFESTO",
    preview: processData.phases.assembly.final.preview,
  });

  addEdge("assembly:raw", "manifesto:final", "polished");

  return { nodes, edges };
}

function main() {
  if (!fs.existsSync(processRepo)) {
    throw new Error(`Manifesto process repo not found: ${processRepo}`);
  }

  const finalManifesto = readJson(path.join(workspaceRoot, "MANIFESTO.json"));
  const syntheses = Object.fromEntries(
    voices.map((voice) => [
      voice,
      readJson(path.join(processRepo, "synthesis", `${voice}-synthesis.json`)),
    ]),
  );

  const phases = {
    research: buildResearchPhase(processRepo),
    drafts: buildDraftPhase(processRepo),
    format: buildFormatPhase(processRepo),
    blindAnalysis: buildBlindAnalysisPhase(processRepo),
    synthesis: buildSynthesisPhase(processRepo),
    assembly: {
      raw: summarizeFile(path.join(processRepo, "assembly", "raw-assembly.md"), processRepo),
      final: summarizeFile(path.join(workspaceRoot, "MANIFESTO.md"), workspaceRoot),
    },
  };

  const voting = buildVotingPhase(processRepo, finalManifesto, syntheses);

  const data = {
    generatedAt: new Date().toISOString(),
    source: {
      workspaceManifestoJson: "MANIFESTO.json",
      processRepoPath: processRepo,
    },
    sectionOrder,
    voices: voices.map((voice) => ({ id: voice, model: voiceToModel[voice] })),
    sections: Object.fromEntries(
      sectionOrder.map((section) => [
        section,
        {
          key: section,
          title: sectionTitle[section],
          roman: sectionRoman[section],
          finalText: finalManifesto.sections[section]?.text || "",
          bestLine: finalManifesto.sections[section]?.best_line || null,
          selectedSynthesis: finalManifesto.sections[section]?.selected_synthesis || null,
          sourceVoices: finalManifesto.sections[section]?.source_voices || [],
          attribution: finalManifesto.sections[section]?.attribution || null,
          evidence: finalManifesto.sections[section]?.evidence || {},
        },
      ]),
    ),
    phases,
    ballots: voting.ballots,
    stats: {
      winningSectionsByVoice: Object.fromEntries(voices.map((voice) => [voice, 0])),
      sourceAppearancesByVoice: Object.fromEntries(voices.map((voice) => [voice, 0])),
      voterAffinity: Object.fromEntries(models.map((model) => [model, {}])),
    },
    commits: buildCommits(processRepo),
    archive: buildArchive(processRepo),
    pyramid: buildPyramid(voting),
  };

  for (const section of sectionOrder) {
    const winnerVoice = voting.winners[section].voice;
    data.stats.winningSectionsByVoice[winnerVoice] += 1;
    for (const source of data.sections[section].sourceVoices) {
      data.stats.sourceAppearancesByVoice[source.voice] += 1;
    }
  }

  for (const model of models) {
    data.stats.voterAffinity[model] = Object.fromEntries(voices.map((voice) => [voice, 0]));
  }

  for (const ballot of data.ballots) {
    const map = voting.mapping[ballot.section];
    for (const vote of ballot.votes) {
      vote.ranking.forEach((version, index) => {
        const voice = map[version];
        data.stats.voterAffinity[vote.model][voice] += 5 - index;
      });
    }
  }

  data.growthGraph = buildGrowthGraph(data);

  fs.writeFileSync(outputPath, JSON.stringify(data), "utf8");
  console.log(`wrote ${outputPath}`);
}

main();

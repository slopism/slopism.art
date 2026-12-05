import fs from "node:fs";
import path from "node:path";

type ManifestoSection = {
  text: string;
  best_line: string;
  attribution: { model: string; voice: string };
};

type ManifestoData = {
  sections: Record<string, ManifestoSection>;
};

export function getManifestoQuotes(): { text: string; model: string }[] {
  const manifestoPath = path.join(process.cwd(), "MANIFESTO.json");
  const raw = fs.readFileSync(manifestoPath, "utf-8");
  const data = JSON.parse(raw) as ManifestoData;
  return Object.values(data.sections).flatMap((s) => {
    const model = s.attribution.model;
    return s.text
      .split(/\n\n+/)
      .flatMap((p) => p.split(/(?<=[.!?])\s+/))
      .map((sentence) => sentence.replace(/\*\*/g, "").replace(/\n/g, " ").trim())
      .filter((sentence) => sentence.length > 20 && sentence.length < 120 && !sentence.endsWith(":"))
      .map((sentence) => ({ text: sentence, model }));
  });
}

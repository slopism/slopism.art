type SectionAttribution = {
  model: string;
  voice: string;
};

export type ManifestoSectionData = {
  text: string;
  best_line?: string;
  selected_synthesis?: SectionAttribution;
  source_voices?: SectionAttribution[];
  attribution?: { model: string };
  evidence?: unknown;
};

export type DemandBlock = {
  title: string;
  body: string;
};

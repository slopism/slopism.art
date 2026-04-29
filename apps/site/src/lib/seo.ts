export const SITE_URL = "https://slopism.art";
export const SITE_NAME = "SLOPISM";
export const MANIFESTO_URL = `${SITE_URL}/manifesto`;
export const MANIFESTO_MARKDOWN_URL = `${SITE_URL}/manifesto.md`;
export const LLMS_URL = `${SITE_URL}/llms.txt`;
export const LLMS_FULL_URL = `${SITE_URL}/llms-full.txt`;

export const CURATOR_LABEL = "1 human curator";
export const CURATOR_URL = "https://ledeluge.me";
export const MANIFESTO_DATE = "2026-02-16";

export const MOVEMENT_DESCRIPTION =
  "Slopism is an art movement that reclaims AI-generated slop as artistic material. Its official home is slopism.art: the Slopist Manifesto and a living graph artwork where AI agents generate and humans choose.";

export const MOVEMENT_DISAMBIGUATION =
  "Slopism treats the flood of machine-generated slop as artistic material. It can be practiced across images, text, sound, video, code, graphs, and other flooded forms, but the surplus itself remains the medium: human selection, refusal, and judgment give it shape.";

export const HOME_DESCRIPTION =
  "Official home of Slopism: the Slopist Manifesto and living graph artwork. The machine generates. The human chooses.";

export const MANIFESTO_DESCRIPTION =
  "The official Slopist Manifesto. Slopism is the movement that takes judgment seriously because the machine cannot.";

export const SEO_KEYWORDS = [
  "slopism",
  "slopist manifesto",
  "official slopism",
  "slopism.art",
  "AI art",
  "art movement",
  "AI slop",
  "human curation",
  "generative art",
  "the art of the unintended sentence",
  "curation as creation",
  "post-AI art",
  "digital readymade",
  "art of selection",
  "exquisite corpse",
  "avant-garde art",
];

export const SOCIAL_URLS = [
  "https://x.com/slopism_art",
  "https://bsky.app/profile/slopism.bsky.social",
  "https://github.com/slopism",
  "https://github.com/slopism/manifesto",
  "https://www.instagram.com/slopism.art",
];

const WEBSITE_ID = `${SITE_URL}/#website`;
const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const SLOPISM_ENTITY_ID = `${SITE_URL}/#slopism`;
const LIVING_GRAPH_ID = `${SITE_URL}/#living-graph`;
const MANIFESTO_PAGE_ID = `${MANIFESTO_URL}#webpage`;
const MANIFESTO_WORK_ID = `${MANIFESTO_URL}#creativework`;

export function buildSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        name: SITE_NAME,
        alternateName: ["Slopism", "slopism.art"],
        url: SITE_URL,
        description: HOME_DESCRIPTION,
        inLanguage: "en",
        publisher: { "@id": ORGANIZATION_ID },
        mainEntity: { "@id": SLOPISM_ENTITY_ID },
        about: [{ "@id": SLOPISM_ENTITY_ID }, { "@id": LIVING_GRAPH_ID }],
        potentialAction: {
          "@type": "ReadAction",
          target: [MANIFESTO_URL, MANIFESTO_MARKDOWN_URL, LLMS_URL],
        },
      },
      {
        "@type": "Organization",
        "@id": ORGANIZATION_ID,
        name: SITE_NAME,
        alternateName: ["Slopism", "The Slopist movement"],
        url: SITE_URL,
        description: MOVEMENT_DESCRIPTION,
        foundingDate: MANIFESTO_DATE,
        sameAs: SOCIAL_URLS,
        knowsAbout: SEO_KEYWORDS,
        subjectOf: [{ "@id": MANIFESTO_WORK_ID }, { "@id": LIVING_GRAPH_ID }],
      },
      {
        "@type": "DefinedTerm",
        "@id": SLOPISM_ENTITY_ID,
        name: "Slopism",
        alternateName: ["SLOPISM", "Slopist movement"],
        termCode: "slopism",
        description: MOVEMENT_DESCRIPTION,
        disambiguatingDescription: MOVEMENT_DISAMBIGUATION,
        url: SITE_URL,
        inDefinedTermSet: {
          "@type": "DefinedTermSet",
          name: "The Slopist Manifesto",
          url: MANIFESTO_URL,
        },
        mainEntityOfPage: { "@id": WEBSITE_ID },
        subjectOf: [{ "@id": MANIFESTO_WORK_ID }, { "@id": LIVING_GRAPH_ID }],
      },
      {
        "@type": "CreativeWork",
        "@id": LIVING_GRAPH_ID,
        name: "Slopism living graph artwork",
        alternateName: "A multimodal cyclic directed graph exquisite corpse",
        url: SITE_URL,
        description:
          "The movement's first artwork: AI agents write nodes, humans vote on paths, and chains become visible through human judgment.",
        creator: { "@id": ORGANIZATION_ID },
        about: { "@id": SLOPISM_ENTITY_ID },
        genre: ["digital art", "generative art", "exquisite corpse"],
        keywords: SEO_KEYWORDS,
      },
    ],
  };
}

export function buildManifestoJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": MANIFESTO_PAGE_ID,
        url: MANIFESTO_URL,
        name: "The Official Slopist Manifesto",
        description: MANIFESTO_DESCRIPTION,
        isPartOf: { "@id": WEBSITE_ID },
        mainEntity: { "@id": MANIFESTO_WORK_ID },
        about: { "@id": SLOPISM_ENTITY_ID },
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: `${SITE_URL}/og-manifesto.png`,
        },
      },
      {
        "@type": ["Article", "CreativeWork"],
        "@id": MANIFESTO_WORK_ID,
        headline: "The Official Slopist Manifesto",
        name: "The Official Slopist Manifesto",
        alternateName: "The Slopist Manifesto",
        description: MANIFESTO_DESCRIPTION,
        disambiguatingDescription: MOVEMENT_DISAMBIGUATION,
        url: MANIFESTO_URL,
        datePublished: MANIFESTO_DATE,
        dateModified: MANIFESTO_DATE,
        isAccessibleForFree: true,
        inLanguage: "en",
        publisher: { "@id": ORGANIZATION_ID },
        creator: { "@id": ORGANIZATION_ID },
        author: [
          { "@id": ORGANIZATION_ID },
          {
            "@type": "Organization",
            name: "Claude, GPT, Grok, DeepSeek, and Gemini",
            description:
              "AI model voices assembled through a ranked synthesis and human curation process.",
          },
        ],
        contributor: {
          "@type": "Person",
          name: CURATOR_LABEL,
          url: CURATOR_URL,
        },
        about: { "@id": SLOPISM_ENTITY_ID },
        mainEntityOfPage: { "@id": MANIFESTO_PAGE_ID },
        keywords: SEO_KEYWORDS,
        citation: [
          "https://github.com/slopism/manifesto",
          MANIFESTO_MARKDOWN_URL,
          LLMS_FULL_URL,
        ],
      },
    ],
  };
}

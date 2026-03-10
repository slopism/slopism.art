import { permanentRedirect } from "next/navigation";

type PageSearchParams = Record<string, string | string[] | undefined>;

type LeVinNouveauPageProps = {
  searchParams?: PageSearchParams | Promise<PageSearchParams>;
};

async function resolveSearchParams(
  searchParams?: PageSearchParams | Promise<PageSearchParams>,
): Promise<PageSearchParams> {
  if (!searchParams) return {};
  if (typeof (searchParams as Promise<PageSearchParams>).then === "function") {
    return await searchParams;
  }
  return searchParams;
}

function buildQueryString(searchParams: PageSearchParams): string {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(key, item);
      }
      continue;
    }
    params.set(key, value);
  }

  const query = params.toString();
  return query ? `/?${query}` : "/";
}

export default async function LeVinNouveauPage(
  { searchParams }: LeVinNouveauPageProps,
) {
  const resolvedSearchParams = await resolveSearchParams(searchParams);
  permanentRedirect(buildQueryString(resolvedSearchParams));
}

const REFERAL_PARAM_KEY = "referal";
const REFERAL_PARAM_VALUE = "slopism.art";

export function withReferal(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set(REFERAL_PARAM_KEY, REFERAL_PARAM_VALUE);
    return parsed.toString();
  } catch {
    return url;
  }
}

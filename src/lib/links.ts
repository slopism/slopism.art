import { APP_URL } from "./constants";

const REFERAL_PARAM_KEY = "referal";
const REFERAL_PARAM_VALUE = "slopism.art";
const APP_HOSTNAME = new URL(APP_URL).hostname.replace(/^www\./, "");
const INTERNAL_HOSTS = new Set([APP_HOSTNAME, "localhost", "127.0.0.1"]);

export function withReferal(url: string): string {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.replace(/^www\./, "");
    if (INTERNAL_HOSTS.has(hostname)) {
      return parsed.toString();
    }
    parsed.searchParams.set(REFERAL_PARAM_KEY, REFERAL_PARAM_VALUE);
    return parsed.toString();
  } catch {
    return url;
  }
}

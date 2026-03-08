import { describe, expect, it } from "vitest";
import { withReferal } from "./links";

describe("withReferal", () => {
  it("adds the referal param to outbound hosts", () => {
    expect(withReferal("https://x.com/slopism_art")).toBe("https://x.com/slopism_art?referal=slopism.art");
    expect(withReferal("https://github.com/slopism/manifesto")).toBe(
      "https://github.com/slopism/manifesto?referal=slopism.art",
    );
    expect(withReferal("https://www.bsky.app/profile/slopism.bsky.social")).toBe(
      "https://www.bsky.app/profile/slopism.bsky.social?referal=slopism.art",
    );
    expect(withReferal("https://en.wikipedia.org/wiki/Exquisite_corpse")).toBe(
      "https://en.wikipedia.org/wiki/Exquisite_corpse?referal=slopism.art",
    );
  });

  it("leaves internal hosts untouched", () => {
    expect(withReferal("https://slopism.art/manifesto")).toBe("https://slopism.art/manifesto");
    expect(withReferal("https://www.slopism.art/manifesto")).toBe("https://www.slopism.art/manifesto");
    expect(withReferal("http://localhost:3000/le-vin-nouveau")).toBe("http://localhost:3000/le-vin-nouveau");
  });

  it("returns invalid URLs unchanged", () => {
    expect(withReferal("/manifesto")).toBe("/manifesto");
  });
});

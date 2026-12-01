import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { rankRecommendations } from "../src/movieDiscovery.js";
import { SAMPLE_MOVIES } from "../src/sampleCatalog.js";

/**
 * Failing-test scenario demonstration:
 * Simulates a regression introduced in a pull request where the recommendation
 * ranking comparator is accidentally inverted (ascending instead of descending).
 *
 * Run with: npm run test:fail-demo
 */
function buggyRankRecommendations(movies, preferences) {
  return rankRecommendations(movies, preferences).reverse();
}

describe("CI failing-test scenario: inverted recommendation ranking", () => {
  it("blocks a PR that ranks low-rated movies above top Sci-Fi matches", () => {
    const ranked = buggyRankRecommendations(SAMPLE_MOVIES, {
      preferredGenres: ["Sci-Fi"],
      referenceYear: 2026
    });

    assert.equal(
      ranked[0].id,
      "m2",
      "Expected 'Dune: Part Two' (m2) to be ranked #1 for Sci-Fi preference"
    );
  });
});

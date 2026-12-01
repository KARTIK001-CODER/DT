import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  filterMovies,
  Watchlist,
  rankRecommendations
} from "../src/movieDiscovery.js";
import { SAMPLE_MOVIES } from "../src/sampleCatalog.js";

describe("filterMovies", () => {
  it("filters by genre case-insensitively and minimum rating", () => {
    const results = filterMovies(SAMPLE_MOVIES, {
      genre: "sci-fi",
      minRating: 8.2
    });

    assert.deepEqual(
      results.map((m) => m.id),
      ["m2"]
    );
  });

  it("filters by release year range and title query", () => {
    const results = filterMovies(SAMPLE_MOVIES, {
      minYear: 2020,
      maxYear: 2024,
      query: "past"
    });

    assert.deepEqual(
      results.map((m) => m.title),
      ["Past Lives"]
    );
  });

  it("returns all movies when no filters are provided", () => {
    const results = filterMovies(SAMPLE_MOVIES);
    assert.equal(results.length, SAMPLE_MOVIES.length);
  });
});

describe("Watchlist", () => {
  it("adds valid movies once and prevents duplicates", () => {
    const watchlist = new Watchlist();

    assert.equal(watchlist.add("m1", SAMPLE_MOVIES), true);
    assert.equal(watchlist.add("m1", SAMPLE_MOVIES), false);
    assert.deepEqual(
      watchlist.getMovies(SAMPLE_MOVIES).map((m) => m.id),
      ["m1"]
    );
  });

  it("throws when adding an unknown movie id", () => {
    const watchlist = new Watchlist();
    assert.throws(
      () => watchlist.add("unknown-id", SAMPLE_MOVIES),
      /not found in catalog/
    );
  });

  it("removes existing movies from the watchlist", () => {
    const watchlist = new Watchlist(["m1", "m2"]);

    assert.equal(watchlist.remove("m1"), true);
    assert.equal(watchlist.remove("m1"), false);
    assert.deepEqual(
      watchlist.getMovies(SAMPLE_MOVIES).map((m) => m.id),
      ["m2"]
    );
  });
});

describe("rankRecommendations", () => {
  it("ranks movies matching preferred genres and high ratings first", () => {
    const ranked = rankRecommendations(SAMPLE_MOVIES, {
      preferredGenres: ["Sci-Fi"],
      referenceYear: 2026
    });

    assert.equal(ranked[0].id, "m2");
    assert.equal(ranked[1].id, "m1");
    assert.equal(ranked[ranked.length - 1].id, "m5");
  });

  it("excludes movies already in the user's watchlist", () => {
    const watchlist = new Watchlist(["m2"]);
    const ranked = rankRecommendations(SAMPLE_MOVIES, {
      preferredGenres: ["Sci-Fi"],
      excludeIds: watchlist.movieIds,
      referenceYear: 2026
    });

    assert.equal(ranked.some((m) => m.id === "m2"), false);
    assert.equal(ranked[0].id, "m1");
  });
});

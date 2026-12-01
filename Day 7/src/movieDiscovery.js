/**
 * Filter a list of movies by genre, minimum rating, release year range, and title query.
 * @param {Array<Object>} movies
 * @param {Object} [filters]
 * @param {string} [filters.genre]
 * @param {number} [filters.minRating]
 * @param {number} [filters.minYear]
 * @param {number} [filters.maxYear]
 * @param {string} [filters.query]
 * @returns {Array<Object>}
 */
export function filterMovies(movies, filters = {}) {
  const { genre, minRating, minYear, maxYear, query } = filters;
  const normalizedGenre = genre?.trim().toLowerCase();
  const normalizedQuery = query?.trim().toLowerCase();

  return movies.filter((movie) => {
    if (normalizedGenre) {
      const hasGenre = movie.genres.some(
        (g) => g.toLowerCase() === normalizedGenre
      );
      if (!hasGenre) return false;
    }

    if (typeof minRating === "number" && movie.rating < minRating) {
      return false;
    }

    if (typeof minYear === "number" && movie.year < minYear) {
      return false;
    }

    if (typeof maxYear === "number" && movie.year > maxYear) {
      return false;
    }

    if (normalizedQuery && !movie.title.toLowerCase().includes(normalizedQuery)) {
      return false;
    }

    return true;
  });
}

/**
 * Manage a user's movie watchlist without duplicate entries.
 */
export class Watchlist {
  constructor(initialIds = []) {
    this.movieIds = new Set(initialIds);
  }

  /**
   * Add a movie to the watchlist if it exists in the catalog.
   * @param {string} movieId
   * @param {Array<Object>} catalog
   * @returns {boolean} true if added, false if already present
   */
  add(movieId, catalog) {
    const exists = catalog.some((movie) => movie.id === movieId);
    if (!exists) {
      throw new Error(`Movie "${movieId}" not found in catalog`);
    }
    if (this.movieIds.has(movieId)) {
      return false;
    }
    this.movieIds.add(movieId);
    return true;
  }

  /**
   * Remove a movie from the watchlist.
   * @param {string} movieId
   * @returns {boolean} true if removed, false if not in watchlist
   */
  remove(movieId) {
    return this.movieIds.delete(movieId);
  }

  /**
   * Return full movie objects for all movies currently in the watchlist.
   * @param {Array<Object>} catalog
   * @returns {Array<Object>}
   */
  getMovies(catalog) {
    return catalog.filter((movie) => this.movieIds.has(movie.id));
  }
}

/**
 * Score and rank movies for recommendation based on user genre preferences,
 * movie rating, and release recency.
 * @param {Array<Object>} movies
 * @param {Object} [preferences]
 * @param {Array<string>} [preferences.preferredGenres]
 * @param {Set<string>|Array<string>} [preferences.excludeIds]
 * @param {number} [preferences.referenceYear]
 * @returns {Array<Object>}
 */
export function rankRecommendations(movies, preferences = {}) {
  const {
    preferredGenres = [],
    excludeIds = [],
    referenceYear = 2026
  } = preferences;

  const preferredSet = new Set(
    preferredGenres.map((genre) => genre.trim().toLowerCase())
  );
  const excludedSet = excludeIds instanceof Set ? excludeIds : new Set(excludeIds);

  return movies
    .filter((movie) => !excludedSet.has(movie.id))
    .map((movie) => {
      const genreMatches = movie.genres.filter((genre) =>
        preferredSet.has(genre.toLowerCase())
      ).length;

      const genreScore = genreMatches * 2.5;
      const ratingScore = movie.rating * 1.5;
      const age = Math.max(0, referenceYear - movie.year);
      const recencyBonus = Math.max(0, 2 - age * 0.1);
      const score = Number((genreScore + ratingScore + recencyBonus).toFixed(2));

      return { ...movie, score };
    })
    .sort((a, b) => b.score - a.score || b.rating - a.rating);
}

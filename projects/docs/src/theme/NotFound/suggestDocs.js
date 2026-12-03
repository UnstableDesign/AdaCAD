/**
 * Pick published docs that a mistyped URL was probably aiming for.
 * Matching is based on the path only, because the 404 page does not have doc titles.
 */

function normalizePath(pathname) {
  if (!pathname) {
    return '';
  }
  let path = pathname.split('?')[0].split('#')[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    // Keep the raw path when it is not valid encoding.
  }
  path = path.toLowerCase();
  if (path.length > 1 && path.endsWith('/')) {
    path = path.slice(0, -1);
  }
  return path;
}

function segmentsOf(path) {
  return normalizePath(path).split('/').filter(Boolean);
}

function normalizeSlug(slug) {
  return slug.toLowerCase().replace(/[_-]/g, '');
}

function sharedPrefixLength(left, right) {
  const limit = Math.min(left.length, right.length);
  let count = 0;
  for (let index = 0; index < limit; index++) {
    if (left[index] !== right[index]) {
      break;
    }
    count++;
  }
  return count;
}

// dataweave vs dataweaving: most of the shorter name matches, and only a few letters differ.
function isNearSlug(left, right) {
  const stem = sharedPrefixLength(left, right);
  const shorter = Math.min(left.length, right.length);
  const longer = Math.max(left.length, right.length);
  return shorter >= 6 && stem >= Math.ceil(shorter * 0.8) && longer - stem <= 4 && shorter - stem <= 2;
}

function levenshtein(left, right) {
  const previous = Array.from({length: right.length + 1}, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex++) {
    let diagonal = previous[0];
    previous[0] = leftIndex;
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex++) {
      const nextDiagonal = previous[rightIndex];
      const cost = left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1;
      previous[rightIndex] = Math.min(
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + 1,
        diagonal + cost,
      );
      diagonal = nextDiagonal;
    }
  }
  return previous[right.length];
}

function humanize(segment) {
  return segment.replace(/[_-]/g, ' ');
}

export function labelForDoc(doc) {
  const segments = segmentsOf(doc.path);
  const last = segments[segments.length - 1] ?? doc.id;
  const parent = segments.length > 1 ? segments[segments.length - 2] : '';
  if (!parent || parent === 'docs') {
    return humanize(last);
  }
  return `${humanize(parent)} / ${humanize(last)}`;
}

export function listLatestDocs(allDocsData) {
  const docs = [];
  const seen = new Set();
  Object.values(allDocsData ?? {}).forEach((plugin) => {
    const version = plugin.versions.find((item) => item.isLast) ?? plugin.versions[0];
    if (!version) {
      return;
    }
    const drafts = new Set(version.draftIds ?? []);
    version.docs.forEach((doc) => {
      if (doc.unlisted || drafts.has(doc.id) || seen.has(doc.path)) {
        return;
      }
      seen.add(doc.path);
      docs.push(doc);
    });
  });
  return docs;
}

function scoreDoc(requested, requestedWithDocs, reqSegments, reqSlugNorm, doc) {
  const docPath = normalizePath(doc.path);
  const docSegments = segmentsOf(doc.path);
  const docSlug = docSegments[docSegments.length - 1];
  if (!docSlug) {
    return 0;
  }
  const docSlugNorm = normalizeSlug(docSlug);
  const prefix = sharedPrefixLength(reqSegments, docSegments);

  if (requestedWithDocs && docPath === requestedWithDocs) {
    return 1000;
  }
  if (docSlugNorm === reqSlugNorm && docSlugNorm.length > 0) {
    return 500 + prefix * 10;
  }
  // The requested name contains the doc name, as with make_drawdown -> drawdown.
  // The reverse match (a long API name that merely contains the slug) is too noisy.
  const extraCharacters = reqSlugNorm.length - docSlugNorm.length;
  if (
    docSlugNorm.length >= 4 &&
    extraCharacters > 0 &&
    extraCharacters <= 8 &&
    reqSlugNorm.includes(docSlugNorm)
  ) {
    return 300 + prefix * 10 - extraCharacters;
  }
  if (isNearSlug(reqSlugNorm, docSlugNorm)) {
    return 200 + prefix * 10 - Math.abs(extraCharacters);
  }
  if (reqSlugNorm.length >= 4 && docSlugNorm.length >= 4) {
    const distance = levenshtein(reqSlugNorm, docSlugNorm);
    const limit = reqSlugNorm.length <= 6 ? 1 : 2;
    if (distance > 0 && distance <= limit) {
      return 100 + prefix * 10 - distance;
    }
  }
  return 0;
}

export function suggestDocs(pathname, docs) {
  const requested = normalizePath(pathname);
  if (!requested || requested === '/404.html' || requested === '/404') {
    return [];
  }

  const requestedWithDocs = requested.startsWith('/docs')
    ? null
    : normalizePath(`/docs${requested.startsWith('/') ? requested : `/${requested}`}`);
  const reqSegments = segmentsOf(requested);
  const reqSlug = reqSegments[reqSegments.length - 1];
  if (!reqSlug) {
    return [];
  }
  const reqSlugNorm = normalizeSlug(reqSlug);

  const ranked = docs
    .map((doc) => ({
      doc,
      score: scoreDoc(requested, requestedWithDocs, reqSegments, reqSlugNorm, doc),
    }))
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || left.doc.path.localeCompare(right.doc.path));

  if (ranked.length === 0) {
    return [];
  }
  const bestScore = ranked[0].score;
  const closeEnough = ranked.filter((item) => item.score >= bestScore - 15);
  return closeEnough.slice(0, 3).map((item) => item.doc);
}

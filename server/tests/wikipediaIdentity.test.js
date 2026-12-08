const test = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
const wikipedia = require("../services/wikipediaService");

const originalGet = axios.get;

const location = { address: "East Nada, Guruvayur, Thrissur, Kerala" };

const mockWiki = (candidateTitle, candidateSnippet) => async (_url, { params } = {}) => {
  if (params?.list === "search") {
    return { data: { query: { search: [{ title: candidateTitle, snippet: candidateSnippet }] } } };
  }
  if (params?.prop === "coordinates") {
    return { data: { query: { pages: {} } } };
  }
  if (params?.prop === "extracts|info") {
    return {
      data: {
        query: {
          pages: {
            1: {
              title: candidateTitle,
              extract: "A reliable historical extract containing more than one hundred characters about this specific temple and its documented history.",
              fullurl: `https://en.wikipedia.org/wiki/${encodeURIComponent(candidateTitle)}`,
            },
          },
        },
      },
    };
  }
  if (params?.prop === "pageimages") return { data: { query: { pages: {} } } };
  throw new Error(`Unexpected Wikipedia request: ${JSON.stringify(params)}`);
};

test.afterEach(() => {
  axios.get = originalGet;
  wikipedia.clearWikiCache();
});

test("rejects a different temple that only shares the requested district", async () => {
  axios.get = mockWiki(
    "Vilwadrinatha Temple",
    "A major temple in Thrissur district with a different local identity.",
  );

  const result = await wikipedia.getTempleWikiData("Guruvayur Sree Krishna Temple", location);

  assert.equal(result, null);
});

test("accepts a temple article with meaningful name overlap", async () => {
  axios.get = mockWiki(
    "Guruvayur Temple",
    "A temple in Guruvayur, Thrissur, Kerala associated with Krishna worship.",
  );

  const result = await wikipedia.getTempleWikiData("Guruvayur Sree Krishna Temple", location);

  assert.equal(result.title, "Guruvayur Temple");
});

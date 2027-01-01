const { selectPlaces } = require("../services/discoveryClassification");
const { photoProxyUrl } = require("../services/placePhotoService");
const { discoverWithin150Km } = require("../services/nearbyDiscovery");

const GOOGLE_API_KEY = process.env.GOOGLE_PLACES_KEY || process.env.GOOGLE_API_KEY;
const getRecommendations = async (req, res) => {
  try {
    const { lat, lng } = req.query;

    if (!lat || !lng) {
      return res.status(400).json({
        error: "Latitude and longitude required",
      });
    }
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return res.status(400).json({ error: "Valid latitude and longitude required" });
    }

    if (!GOOGLE_API_KEY) {
      return res.status(500).json({
        error: "Recommendations unavailable",
      });
    }

    const discovery = await discoverWithin150Km({ lat: latitude, lng: longitude }, GOOGLE_API_KEY);
    if (discovery.failedQueries === discovery.queryCount) return res.status(503).json({error:"Place lookup unavailable."});
    const category = typeof req.query.category==="string" ? req.query.category : "";
    const places = selectPlaces(discovery.places, category, { lat: latitude, lng: longitude }, 12, 150);

    console.log(
      "Places received:",
      places.length
    );

    const recommendations = places
      .map(({ place, distanceKm }) => {
        const placeLat =
          place.geometry?.location?.lat ?? null;

        const placeLng =
          place.geometry?.location?.lng ?? null;

        return {
          id: place.place_id,
          name: place.name,
          location:
            place.vicinity ||
            place.formatted_address ||
            "Address unavailable",

          photo:
            place.photos?.[0]?.photo_reference
              ? photoProxyUrl(place.photos[0].photo_reference, 800)
              : null,

          rating: Number.isFinite(place.rating) ? place.rating : null,

          reviews: Number.isFinite(place.user_ratings_total) ? place.user_ratings_total : null,

          lat: placeLat,
          lng: placeLng,

          distance: distanceKm,
          category: "Attraction",
        };
      });

    return res.status(200).json({
      recommendations,
      coverage: { radiusKm: 150, queryCount: discovery.queryCount,
        failedQueries: discovery.failedQueries, moreProviderResults: discovery.hasMore },
    });
  } catch (error) {
    console.error(
      "[RECOMMENDATIONS ERROR]",
      error.name
    );

    return res.status(500).json({
      error: "Failed to fetch recommendations",
    });
  }
};

module.exports = {
  getRecommendations,
};

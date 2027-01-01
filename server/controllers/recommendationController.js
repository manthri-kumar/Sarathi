const axios = require("axios");
const { selectPlaces } = require("../services/discoveryClassification");
const { photoProxyUrl } = require("../services/placePhotoService");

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

    const radius = 50000;

    const url =
      `https://maps.googleapis.com/maps/api/place/nearbysearch/json` +
      `?location=${lat},${lng}` +
      `&radius=${radius}` +
      `&type=tourist_attraction` +
      `&key=${GOOGLE_API_KEY}`;

    const response = await axios.get(url, { timeout: 8000 });

    console.log(
      "Google Places Status:",
      response.data.status
    );

    if (!["OK","ZERO_RESULTS"].includes(response.data.status)) return res.status(503).json({error:"Place lookup unavailable."});
    const category = typeof req.query.category==="string" ? req.query.category : "";
    const places = selectPlaces(response.data.results, category, { lat: latitude, lng: longitude }, 12, 50);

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

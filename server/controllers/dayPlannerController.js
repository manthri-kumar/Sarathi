const { pricingForPlan } = require("../services/budget/BudgetIntelligenceService");
const { city, integer } = require("../services/pricing/PricingRequest");
const axios = require("axios");
const { photoProxyUrl } = require("../services/placePhotoService");
const { geocodeCity } = require("../services/PlacesService");

exports.generateDayPlan = async (req, res) => {
  try {
    const { lat, lng, interest } = req.body;
    let resolved = null;
    if (lat == null && lng == null && typeof req.body.city === "string" &&
        /^[\p{L}\p{M}\s.'-]{2,100}$/u.test(req.body.city.trim())) {
      resolved = await geocodeCity(req.body.city.trim());
      if (!resolved) return res.status(503).json({success:false,message:"We could not verify that city with the map provider. Try again later."});
    }
    const locationLat = resolved?.lat ?? lat;
    const locationLng = resolved?.lng ?? lng;

    if (locationLat == null || locationLng == null || !["number","string"].includes(typeof locationLat) || !["number","string"].includes(typeof locationLng)) {
      return res.status(400).json({
        success: false,
        message: "Location not provided"
      });
    }
    const latitude = Number(locationLat);
    const longitude = Number(locationLng);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return res.status(400).json({ success: false, message: "Valid coordinates required" });
    }

    const keywordMap = {
      nature: "park",
      temple: "temple",
      food: "restaurant",
      history: "museum",
      shopping: "shopping mall",
      adventure: "tourist attraction"
    };

    const keyword =
      keywordMap[interest] ||
      "tourist attraction";

    const key = process.env.GOOGLE_PLACES_KEY || process.env.GOOGLE_API_KEY;
    if (!key) return res.status(503).json({message:"Nearby places are unavailable. Try the Trip Planner with a city instead."});
    const placesRes = await axios.get(
      "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
      {
        params: {
          location: `${latitude},${longitude}`,
          radius: 15000,
          keyword,
          key
        },
        timeout: 10000
      }
    );

    const places =
      (placesRes.data.results || [])
        .filter(p => Number.isFinite(p.geometry?.location?.lat) && Number.isFinite(p.geometry?.location?.lng))
        .slice(0, 12)
        .map((p) => {

          let image = null;

          if (
            p.photos &&
            p.photos.length > 0
          ) {
            image = photoProxyUrl(p.photos[0].photo_reference, 1200);
          }

          return {
            name: p.name,
            placeId: p.place_id || null,
            rating: Number.isFinite(p.rating) ? p.rating : null,
            address: p.vicinity || "",
            image,
            lat:
              p.geometry.location.lat,
            lng:
              p.geometry.location.lng
          };
        });

    if (places.length < 4) {
      return res.status(400).json({
        success: false,
        message:
          "Not enough nearby places found"
      });
    }

    const town = city(req.body.city);
    const pricing = await pricingForPlan({dayPlan:true, origin:town,destination:town,
      days:1, hotelType:"none", transport:req.body.transport, travellers:integer(req.body.travellers,50),
      startDate:req.body.date,endDate:req.body.date,placeIds:places.slice(0,4).map(p=>p.placeId).filter(Boolean)},
      {dayPlan:true});
    res.json({
      success: true, pricing,

      schedule: {
        morning: places[0],
        afternoon: places[1],
        evening: places[2],
        night: places[3]
      },

      stats: {
        placesCovered: 4,
        estimatedTravelCost: null,
        estimatedTravelCostStatus: "unavailable"
      }
    });

  } catch (err) {

    console.error(
      "Day Planner Error:",
      err.name
    );

    res.status(500).json({
      success: false,
      message:
        "Failed to generate day plan"
    });

  }
};

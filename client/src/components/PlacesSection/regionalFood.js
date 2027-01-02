import catalog from "./destinationCatalog.json";

const regions = [
  { city: /^(hyderabad|secunderabad|హైదరాబాద్|हैदराबाद)(?:,|$)/i, dishes: [
    ["biryani", "dishBiryani"], ["irani-chai", "dishChai"],
  ] },
  { city: /^(visakhapatnam|vizag|విశాఖపట్నం|विशाखापत्तनम)(?:,|$)/i, dishes: [
    ["pesarattu", "dishPesarattu"],
  ] },
];

export function regionalFood(city) {
  const region = regions.find(entry => entry.city.test(city.trim()));
  if (!region) return [];
  return region.dishes.flatMap(([id, descriptionKey]) => {
    const place = catalog.find(entry => entry.id === id);
    return place ? [{ ...place, descriptionKey }] : [];
  });
}

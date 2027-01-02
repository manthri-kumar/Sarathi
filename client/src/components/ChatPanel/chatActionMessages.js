const actions = {
  chatBudgetTrip: ["Plan a Budget Trip", "बजट में यात्रा बनाएँ", "బడ్జెట్ యాత్రను ప్లాన్ చేయండి"],
  chatItinerary: ["Generate an Itinerary", "यात्रा कार्यक्रम बनाएँ", "యాత్ర ప్రణాళిక రూపొందించండి"],
  chatPlacesNearMe: ["Places Near Me", "मेरे आसपास की जगहें", "నా దగ్గర ప్రదేశాలు"],
  chatExploreTemples: ["Explore Temples", "मंदिर खोजें", "ఆలయాలను కనుగొనండి"],
  chatFindHotels: ["Find Hotels", "होटल खोजें", "హోటళ్లు వెతకండి"],
  chatLocalFood: ["Discover Local Food", "स्थानीय भोजन खोजें", "స్థానిక ఆహారం కనుగొనండి"],
  chatTempleHistory: ["Temple history", "मंदिर का इतिहास", "ఆలయ చరిత్ర"],
  chatDarshanTimings: ["Darshan timings", "दर्शन का समय", "దర్శన సమయాలు"],
  chatTempleReach: ["How to reach", "कैसे पहुँचें", "ఎలా చేరుకోవాలి"],
  chatNearbyTemples: ["Nearby temples", "आसपास के मंदिर", "సమీప ఆలయాలు"],
  chatFollowUps: ["Suggested follow-ups", "अगले सवाल", "తదుపరి ప్రశ్నలు"],
};

export function chatActionMessages(language) {
  const column = { en: 0, hi: 1, te: 2 }[language] ?? 0;
  return Object.fromEntries(Object.entries(actions).map(([key, value]) => [key, value[column]]));
}

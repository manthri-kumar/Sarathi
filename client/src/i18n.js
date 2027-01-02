import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { uiMessages } from "./uiMessages";
import { discoveryMessages } from "./discoveryMessages";
import { chatActionMessages } from "./components/ChatPanel/chatActionMessages";

i18n.on("languageChanged", (language) => {
  document.documentElement.lang = language;
});

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {

      en: {
  translation: {
    ...uiMessages("en"),
    ...discoveryMessages("en"),
    ...chatActionMessages("en"),
    hello: "Hello",
    youAreIn: "You're in",
    detectingLocation: "Detecting your location...",
    popularPlaces: "Most Popular Places",
    travelGuide: "Your personal travel guide",
    unexplored: "unexplored",
    viewAll: "View all",
    previousPlaces: "Previous places",
    nextPlaces: "Next places",
    changeLocation: "Change location",
    profileMenu: "Profile menu",
    profileAvatar: "Profile picture",
    kmFromYou: "km from you",
    nearby150: "Attractions found within 150 km · ranked by relevance, reviews and distance",
    nearbyPartial: "Some nearby searches failed. Showing verified places found so far.",
    nearbyLimited: "The map provider has more results. This is a selection, not every attraction.",
    nearbyEmpty: "No verified attractions were found within 150 km. Try another city in Explore.",
    reviewCount: "reviews",
    savePlace: "Save place",
    savedPlace: "Saved",
    photoUnavailable: "Photo unavailable",
    templeDetailsUnavailable: "Temple details are unavailable right now. Please try again later.",
    templeDetailsTitle: "Temple guide unavailable",
    templeNotFound: "This temple could not be found.",
    backToTemples: "Back to Temples",
    chooseCity: "Choose a city to start exploring.",
    cityForDiscovery: "City for discovery",
    exploringCity: "Exploring",
    locationUnavailable: "Location needs a secure browser and permission. Choose a city below.",
    locating: "Locating…",
    locationInvalid: "The location coordinates were invalid. Choose a city below.",
    locationUnnamed: "Location found, but its city could not be verified. Enter a city below.",
    locationProviderUnavailable: "Location found, but the map provider could not name it. Enter a city below.",
    locationDenied: "Location permission was denied or timed out. Choose a city below.",
    popularIndia: "Popular places across India",
    curatedOfficial: "Curated from official tourism guides. This is not a popularity ranking.",
    officialGuide: "Official guide",
    mapLink: "Map",
    heritageCategory: "Heritage",
    spiritualCategory: "Spiritual",
    coastCategory: "Coast",
    hillsCategory: "Hills",
    wildlifeCategory: "Wildlife",
    planMyTrip: "Itinerary",
    temples: "Temples",
    useGps: "Use GPS",
    compareOptions: "Compare options",
    askAnything: "Ask anything",
    buildDay: "Build day",

    dashboard: "Dashboard",
    explore: "Explore",
    itinerary: "Itinerary",
    myTrips: "My Trips",
    saved: "Saved",
    profile: "Profile",
    logout: "Logout",

    addLocation: "Add Your Current Location",
    localSuggestions: "Get local suggestions",

    budgetTrip: "Plan a Trip in Budget",
    findDeals: "Find best deals",

    chatSarathi: "Chat with Sarathi",
    aiAssistant: "AI Assistant",

    planDay: "Plan Your Day",
    buildItinerary: "Build itinerary",

    nextAdventure: "Your Next Adventure Awaits",
    discover: "Discover the unexplored",
    recommendations: "AI-powered recommendations just for you.",
    explorePlaces: "Explore Places",

    dayPlanner: "Plan Your Day",
    generate: "Generate My Day",
    summary: "Day Summary",
    placesCovered: "Places Covered",
    estimatedCost: "Estimated Cost",
    todayPlan: "Today's Plan",

    searchDestinations: "Search destinations...",

    india: "India",
    morning: "Morning",
    afternoon: "Afternoon",
    evening: "Evening",
    night: "Night",

    navigate: "Navigate",
    language: "Language",

    welcome: "Welcome to Sarathi",
    currentLocation: "Current Location",

    enableLocation: "Enable Location to Explore",
showingResults: "Showing results near you",
places: "Places",
food: "Food",
hotels: "Hotels",
topRestaurants: "Top Restaurants",
bestHotels: "Best Hotels",
    loading: "Loading...",
    exploreHeading: "Explore",
    exploreDescription: "Discover verified attractions, culture, nature and dining nearby.",
    sortPlaces: "Sort",
    sortRecommended: "Recommended",
    sortNearest: "Nearest",
    sortHighest: "Highest rated",
    sortReviewed: "Most reviewed",
    loadMorePlaces: "Load more places",
    discoveryHiddenUnavailable: "Hidden-gem classification is not available from the current provider.",
    profileLoading: "Loading your profile…",
    accountSettings: "Account Settings", userProfile: "User Profile", travelPreferences: "Travel Preferences", exploringIndia: "Exploring India's heritage & nature", editProfile: "Edit Profile", signOut: "Sign Out", savedJourneys: "Saved journeys", favouritePlaces: "Favourite places", locationPersonalisation: "Used to personalise discovery", userId: "User ID", homeLocation: "Home Location", copied: "Copied", copy: "Copy", travelProfileInterests: "Travel Profile & Interests", travelStyle: "Travel style", personalisedRecommendations: "Personalised AI recommendations", aiPreferences: "Sarathi AI Preferences", countReturnVisits: "Count return visits from this browser", dailyTotalsOnly: "Only daily totals are kept", dataPrivacy: "Data & Privacy", accountDataProtected: "Your account details and saved trips are protected and scoped to your account.", signOutDevice: "Sign out of this device"
    ,uiVerified: "Verified", uiProfileReadOnly: "Only saved account data is shown", currentLanguage: "English",
    savedFilters: "Saved trip filters", savedAll: "All saved", savedDrafts: "Drafts", savedReady: "Ready trips", savedRecent: "Recently saved", savedName: "Name", uiTravelProfile: "Travel profile",
    itineraryStartingLocation: "Starting location", itineraryWhereFrom: "Where from?", itineraryDestination: "Destination", itineraryFindSuggestions: "Find suggestions", itineraryGenerate: "Generate AI itinerary", itinerarySearchResults: "Verified destination results for your search", itineraryCatalogIdeas: "Verified destination ideas from Sarathi's catalog", itineraryAdded: "Added", itineraryAdd: "Add to itinerary"
  }
},



    te: {
  translation: {
    ...uiMessages("te"),
    ...discoveryMessages("te"),
    ...chatActionMessages("te"),
    hello: "హలో",
    youAreIn: "మీరు ఉన్న ప్రదేశం",
    detectingLocation: "మీ స్థానం గుర్తిస్తోంది...",
    popularPlaces: "ప్రసిద్ధ ప్రదేశాలు",
    travelGuide: "మీ వ్యక్తిగత ప్రయాణ మార్గదర్శి",
    unexplored: "అన్వేషించని ప్రదేశాలు",
    viewAll: "అన్నీ చూడండి",
    previousPlaces: "మునుపటి ప్రదేశాలు",
    nextPlaces: "తదుపరి ప్రదేశాలు",
    changeLocation: "స్థానాన్ని మార్చండి",
    profileMenu: "ప్రొఫైల్ మెను",
    profileAvatar: "ప్రొఫైల్ చిత్రం",
    kmFromYou: "కి.మీ. దూరంలో",
    nearby150: "150 కి.మీ. పరిధిలో కనుగొన్న ఆకర్షణలు · ప్రాధాన్యత, సమీక్షలు మరియు దూరం ఆధారంగా",
    nearbyPartial: "కొన్ని సమీప శోధనలు విఫలమయ్యాయి. ఇప్పటివరకు లభించిన ధృవీకరించిన ప్రదేశాలను చూపిస్తున్నాము.",
    nearbyLimited: "మ్యాప్ ప్రదాత వద్ద మరిన్ని ఫలితాలు ఉన్నాయి. ఇవి అన్ని ఆకర్షణలు కావు.",
    nearbyEmpty: "150 కి.మీ. పరిధిలో ధృవీకరించిన ఆకర్షణలు కనిపించలేదు. Exploreలో మరో నగరాన్ని ప్రయత్నించండి.",
    reviewCount: "సమీక్షలు",
    savePlace: "ప్రదేశాన్ని సేవ్ చేయండి",
    savedPlace: "సేవ్ అయింది",
    photoUnavailable: "ఫోటో అందుబాటులో లేదు",
    templeDetailsUnavailable: "ఆలయ వివరాలు ప్రస్తుతం అందుబాటులో లేవు. దయచేసి తర్వాత మళ్లీ ప్రయత్నించండి.",
    templeDetailsTitle: "ఆలయ మార్గదర్శి అందుబాటులో లేదు",
    templeNotFound: "ఈ ఆలయం కనుగొనబడలేదు.",
    backToTemples: "ఆలయాలకు తిరిగి వెళ్ళండి",
    chooseCity: "అన్వేషించడానికి ఒక నగరాన్ని ఎంచుకోండి.",
    cityForDiscovery: "అన్వేషణ కోసం నగరం",
    exploringCity: "అన్వేషిస్తున్న నగరం",
    locationUnavailable: "సురక్షిత బ్రౌజర్ మరియు అనుమతి అవసరం. క్రింద నగరాన్ని ఎంచుకోండి.",
    locating: "స్థానాన్ని గుర్తిస్తున్నాం…",
    locationInvalid: "స్థాన అక్షాంశ రేఖాంశాలు చెల్లవు. క్రింద నగరాన్ని ఎంచుకోండి.",
    locationUnnamed: "స్థానం లభించింది, కానీ నగరాన్ని ధృవీకరించలేకపోయాం. క్రింద నగరాన్ని నమోదు చేయండి.",
    locationProviderUnavailable: "స్థానం లభించింది, కానీ మ్యాప్ సేవ నగరాన్ని గుర్తించలేకపోయింది. క్రింద నగరాన్ని నమోదు చేయండి.",
    locationDenied: "స్థాన అనుమతి నిరాకరించబడింది లేదా సమయం ముగిసింది. క్రింద నగరాన్ని ఎంచుకోండి.",
    popularIndia: "భారతదేశంలోని ప్రసిద్ధ ప్రదేశాలు",
    curatedOfficial: "అధికారిక పర్యాటక మార్గదర్శకాల నుంచి ఎంపిక. ఇది ప్రజాదరణ ర్యాంకింగ్ కాదు.",
    officialGuide: "అధికారిక మార్గదర్శకం",
    mapLink: "మ్యాప్",
    heritageCategory: "వారసత్వం",
    spiritualCategory: "ఆధ్యాత్మికం",
    coastCategory: "తీర ప్రాంతం",
    hillsCategory: "కొండలు",
    wildlifeCategory: "వన్యప్రాణులు",
    planMyTrip: "ప్రయాణ ప్రణాళిక",
    temples: "దేవాలయాలు",
    useGps: "GPS ఉపయోగించండి",
    compareOptions: "ఎంపికలు పోల్చండి",
    askAnything: "ఏదైనా అడగండి",
    buildDay: "రోజు ప్రణాళిక",

    dashboard: "డాష్‌బోర్డ్",
    explore: "అన్వేషించండి",
    itinerary: "ప్రయాణ ప్రణాళిక",
    myTrips: "నా ప్రయాణాలు",
    saved: "సేవ్ చేసినవి",
    profile: "ప్రొఫైల్",
    logout: "లాగ్ అవుట్",

    addLocation: "మీ ప్రస్తుత స్థానాన్ని జోడించండి",
    localSuggestions: "స్థానిక సూచనలు పొందండి",

    budgetTrip: "బడ్జెట్‌లో ట్రిప్ ప్లాన్ చేయండి",
    findDeals: "ఉత్తమ ఆఫర్లు కనుగొనండి",

    chatSarathi: "సారథితో చాట్ చేయండి",
    aiAssistant: "ఏఐ సహాయకుడు",

    planDay: "మీ రోజును ప్లాన్ చేయండి",
    buildItinerary: "ప్రయాణ ప్రణాళిక రూపొందించండి",

    nextAdventure: "మీ తదుపరి సాహసం ఎదురుచూస్తోంది",
    discover: "తెలియని ప్రదేశాలను కనుగొనండి",
    recommendations: "మీ కోసం AI సూచనలు",
    explorePlaces: "ప్రదేశాలను అన్వేషించండి",

    dayPlanner: "మీ రోజును ప్లాన్ చేయండి",
    generate: "నా రోజును రూపొందించు",
    summary: "రోజు సారాంశం",
    placesCovered: "సందర్శించిన ప్రదేశాలు",
    estimatedCost: "అంచనా ఖర్చు",
    todayPlan: "ఈరోజు ప్రణాళిక",

    searchDestinations: "ప్రదేశాలను వెతకండి...",

    india: "భారతదేశం",
    morning: "ఉదయం",
    afternoon: "మధ్యాహ్నం",
    evening: "సాయంత్రం",
    night: "రాత్రి",

    navigate: "మార్గనిర్దేశం",
    language: "భాష",

    welcome: "సారథికి స్వాగతం",
    currentLocation: "ప్రస్తుత స్థానం",
    loading: "లోడ్ అవుతోంది...",
    exploreHeading: "అన్వేషించండి",
    exploreDescription: "ధృవీకరించిన ఆకర్షణలు, సంస్కృతి, ప్రకృతి మరియు సమీప భోజన ప్రదేశాలను కనుగొనండి.",
    sortPlaces: "క్రమబద్ధీకరణ",
    sortRecommended: "సిఫార్సు",
    sortNearest: "దగ్గరలో ఉన్నవి",
    sortHighest: "అత్యధిక రేటింగ్",
    sortReviewed: "ఎక్కువ సమీక్షలు",
    loadMorePlaces: "మరిన్ని ప్రదేశాలు",
    discoveryHiddenUnavailable: "ప్రస్తుత ప్రదాత నుండి Hidden-gem వర్గీకరణ అందుబాటులో లేదు.",
    profileLoading: "మీ ప్రొఫైల్ లోడ్ అవుతోంది…",
    accountSettings: "ఖాతా సెట్టింగ్‌లు", userProfile: "వినియోగదారు ప్రొఫైల్", travelPreferences: "ప్రయాణ ప్రాధాన్యతలు", exploringIndia: "భారత వారసత్వం మరియు ప్రకృతిని అన్వేషిస్తున్నారు", editProfile: "ప్రొఫైల్ సవరించండి", signOut: "సైన్ అవుట్", savedJourneys: "సేవ్ చేసిన ప్రయాణాలు", favouritePlaces: "ఇష్టమైన ప్రదేశాలు", locationPersonalisation: "ఆవిష్కరణను వ్యక్తిగతీకరించడానికి ఉపయోగించబడుతుంది", userId: "వినియోగదారు ID", homeLocation: "ఇంటి స్థానం", copied: "కాపీ చేయబడింది", copy: "కాపీ", travelProfileInterests: "ప్రయాణ ప్రొఫైల్ మరియు ఆసక్తులు", travelStyle: "ప్రయాణ శైలి", personalisedRecommendations: "వ్యక్తిగతీకరించిన AI సిఫార్సులు", aiPreferences: "సారథి AI ప్రాధాన్యతలు", countReturnVisits: "ఈ బ్రౌజర్‌లో తిరిగి సందర్శనలను లెక్కించండి", dailyTotalsOnly: "రోజువారీ మొత్తాలు మాత్రమే భద్రపరచబడతాయి", dataPrivacy: "డేటా మరియు గోప్యత", accountDataProtected: "మీ ఖాతా వివరాలు మరియు సేవ్ చేసిన ప్రయాణాలు మీ ఖాతాకు మాత్రమే పరిమితం చేయబడ్డాయి.", signOutDevice: "ఈ పరికరం నుండి సైన్ అవుట్",
    uiVerified: "ధృవీకరించబడింది", uiProfileReadOnly: "సేవ్ చేసిన ఖాతా డేటా మాత్రమే చూపబడుతుంది", currentLanguage: "ఇంగ్లీష్",
    savedFilters: "సేవ్ చేసిన ప్రయాణాల ఫిల్టర్లు", savedAll: "అన్నీ", savedDrafts: "డ్రాఫ్ట్‌లు", savedReady: "సిద్ధమైన ప్రయాణాలు", savedRecent: "ఇటీవల సేవ్ చేసినవి", savedName: "పేరు", uiTravelProfile: "ప్రయాణ ప్రొఫైల్",
    itineraryStartingLocation: "ప్రారంభ స్థానం", itineraryWhereFrom: "ఎక్కడి నుంచి?", itineraryDestination: "గమ్యం", itineraryFindSuggestions: "సూచనలు కనుగొనండి", itineraryGenerate: "AI ప్రయాణ ప్రణాళిక రూపొందించండి", itinerarySearchResults: "మీ శోధనకు ధృవీకరించిన గమ్యాలు", itineraryCatalogIdeas: "సారథి కేటలాగ్‌లోని ధృవీకరించిన గమ్య ఆలోచనలు", itineraryAdded: "జోడించబడింది", itineraryAdd: "ప్రణాళికకు జోడించండి",
    enableLocation:
  "అన్వేషించడానికి స్థానాన్ని ప్రారంభించండి",

showingResults:
  "మీ సమీపంలోని ఫలితాలు",

places: "ప్రదేశాలు",

food: "ఆహారం",

hotels: "హోటళ్ళు",

topRestaurants:
  "ఉత్తమ రెస్టారెంట్లు",

bestHotels:
  "ఉత్తమ హోటళ్ళు",

  }
},

      hi: {
  translation: {
    ...uiMessages("hi"),
    ...discoveryMessages("hi"),
    ...chatActionMessages("hi"),
    hello: "नमस्ते",
    youAreIn: "आप यहाँ हैं",
    detectingLocation: "आपकी लोकेशन पता की जा रही है...",
    popularPlaces: "लोकप्रिय स्थान",
    travelGuide: "आपका निजी यात्रा मार्गदर्शक",
    unexplored: "अनदेखी जगहें",
    viewAll: "सभी देखें",
    previousPlaces: "पिछले स्थान",
    nextPlaces: "अगले स्थान",
    changeLocation: "स्थान बदलें",
    profileMenu: "प्रोफ़ाइल मेनू",
    profileAvatar: "प्रोफ़ाइल चित्र",
    kmFromYou: "कि.मी. दूर",
    nearby150: "150 कि.मी. के भीतर मिले आकर्षण · प्रासंगिकता, समीक्षाओं और दूरी के अनुसार",
    nearbyPartial: "कुछ नज़दीकी खोज विफल रहीं। अभी मिले सत्यापित स्थान दिखाए जा रहे हैं।",
    nearbyLimited: "मानचित्र प्रदाता के पास और परिणाम हैं। यह सभी आकर्षणों की सूची नहीं है।",
    nearbyEmpty: "150 कि.मी. के भीतर कोई सत्यापित आकर्षण नहीं मिला। Explore में दूसरा शहर आज़माएँ।",
    reviewCount: "समीक्षाएँ",
    savePlace: "स्थान सहेजें",
    savedPlace: "सहेजा गया",
    photoUnavailable: "फ़ोटो उपलब्ध नहीं है",
    templeDetailsUnavailable: "मंदिर का विवरण अभी उपलब्ध नहीं है। कृपया बाद में फिर प्रयास करें।",
    templeDetailsTitle: "मंदिर गाइड उपलब्ध नहीं है",
    templeNotFound: "यह मंदिर नहीं मिला।",
    backToTemples: "मंदिरों पर वापस जाएँ",
    chooseCity: "खोज शुरू करने के लिए शहर चुनें।",
    cityForDiscovery: "खोज के लिए शहर",
    exploringCity: "खोज रहे हैं",
    locationUnavailable: "स्थान के लिए सुरक्षित ब्राउज़र और अनुमति चाहिए। नीचे शहर चुनें।",
    locating: "स्थान पता कर रहे हैं…",
    locationInvalid: "स्थान के निर्देशांक अमान्य हैं। नीचे शहर चुनें।",
    locationUnnamed: "स्थान मिला, लेकिन शहर की पुष्टि नहीं हो सकी। नीचे शहर दर्ज करें।",
    locationProviderUnavailable: "स्थान मिला, लेकिन मानचित्र सेवा शहर का नाम नहीं बता सकी। नीचे शहर दर्ज करें।",
    locationDenied: "स्थान अनुमति नहीं मिली या समय समाप्त हुआ। नीचे शहर चुनें।",
    popularIndia: "भारत में लोकप्रिय स्थान",
    curatedOfficial: "आधिकारिक पर्यटन गाइड से चुने गए। यह लोकप्रियता की रैंकिंग नहीं है।",
    officialGuide: "आधिकारिक गाइड",
    mapLink: "मानचित्र",
    heritageCategory: "विरासत",
    spiritualCategory: "आध्यात्मिक",
    coastCategory: "तट",
    hillsCategory: "पहाड़",
    wildlifeCategory: "वन्यजीव",
    planMyTrip: "यात्रा योजना",
    temples: "मंदिर",
    useGps: "GPS उपयोग करें",
    compareOptions: "विकल्पों की तुलना करें",
    askAnything: "कुछ भी पूछें",
    buildDay: "दिन की योजना",

    dashboard: "डैशबोर्ड",
    explore: "खोजें",
    itinerary: "यात्रा योजना",
    myTrips: "मेरी यात्राएँ",
    saved: "सहेजे गए",
    profile: "प्रोफ़ाइल",
    logout: "लॉगआउट",

    addLocation: "अपना वर्तमान स्थान जोड़ें",
    localSuggestions: "स्थानीय सुझाव प्राप्त करें",

    budgetTrip: "बजट में यात्रा की योजना बनाएं",
    findDeals: "सर्वश्रेष्ठ ऑफर खोजें",

    chatSarathi: "सारथी से चैट करें",
    aiAssistant: "एआई सहायक",

    planDay: "अपने दिन की योजना बनाएं",
    buildItinerary: "यात्रा योजना बनाएं",

    nextAdventure: "आपका अगला साहसिक इंतजार कर रहा है",
    discover: "अनदेखी जगहों की खोज करें",
    recommendations: "आपके लिए AI सुझाव",
    explorePlaces: "स्थान खोजें",

    dayPlanner: "अपने दिन की योजना बनाएं",
    generate: "मेरा दिन बनाएं",
    summary: "दिन का सारांश",
    placesCovered: "देखी गई जगहें",
    estimatedCost: "अनुमानित लागत",
    todayPlan: "आज की योजना",

    searchDestinations: "स्थानों को खोजें...",

    india: "भारत",
    morning: "सुबह",
    afternoon: "दोपहर",
    evening: "शाम",
    night: "रात",

    navigate: "नेविगेट करें",
    language: "भाषा",

    welcome: "सारथी में आपका स्वागत है",
    currentLocation: "वर्तमान स्थान",
    loading: "लोड हो रहा है...",
    exploreHeading: "अन्वेषण करें",
    exploreDescription: "सत्यापित आकर्षण, संस्कृति, प्रकृति और आसपास के भोजन स्थल खोजें।",
    sortPlaces: "क्रमबद्ध करें",
    sortRecommended: "अनुशंसित",
    sortNearest: "सबसे पास",
    sortHighest: "सर्वोच्च रेटिंग",
    sortReviewed: "सबसे अधिक समीक्षित",
    loadMorePlaces: "और स्थान लोड करें",
    discoveryHiddenUnavailable: "वर्तमान प्रदाता से Hidden-gem वर्गीकरण उपलब्ध नहीं है।",
    profileLoading: "आपकी प्रोफ़ाइल लोड हो रही है…",
    accountSettings: "खाता सेटिंग्स", userProfile: "उपयोगकर्ता प्रोफ़ाइल", travelPreferences: "यात्रा प्राथमिकताएँ", exploringIndia: "भारत की विरासत और प्रकृति की खोज", editProfile: "प्रोफ़ाइल संपादित करें", signOut: "साइन आउट", savedJourneys: "सहेजी गई यात्राएँ", favouritePlaces: "पसंदीदा स्थान", locationPersonalisation: "खोज को व्यक्तिगत बनाने के लिए उपयोग", userId: "उपयोगकर्ता आईडी", homeLocation: "घर का स्थान", copied: "कॉपी किया गया", copy: "कॉपी", travelProfileInterests: "यात्रा प्रोफ़ाइल और रुचियाँ", travelStyle: "यात्रा शैली", personalisedRecommendations: "व्यक्तिगत AI सुझाव", aiPreferences: "सारथी AI प्राथमिकताएँ", countReturnVisits: "इस ब्राउज़र से वापसी यात्राएँ गिनें", dailyTotalsOnly: "केवल दैनिक कुल सुरक्षित रखे जाते हैं", dataPrivacy: "डेटा और गोपनीयता", accountDataProtected: "आपके खाते का विवरण और सहेजी गई यात्राएँ केवल आपके खाते तक सीमित हैं।", signOutDevice: "इस डिवाइस से साइन आउट",
    uiVerified: "सत्यापित", uiProfileReadOnly: "केवल सहेजे गए खाते का डेटा दिखाया गया है", currentLanguage: "अंग्रेज़ी",
    savedFilters: "सहेजी गई यात्राओं के फ़िल्टर", savedAll: "सभी", savedDrafts: "ड्राफ्ट", savedReady: "तैयार यात्राएँ", savedRecent: "हाल ही में सहेजे", savedName: "नाम", uiTravelProfile: "यात्रा प्रोफ़ाइल",
    itineraryStartingLocation: "प्रस्थान स्थान", itineraryWhereFrom: "कहाँ से?", itineraryDestination: "गंतव्य", itineraryFindSuggestions: "सुझाव खोजें", itineraryGenerate: "AI यात्रा कार्यक्रम बनाएँ", itinerarySearchResults: "आपकी खोज के सत्यापित गंतव्य", itineraryCatalogIdeas: "सारथी कैटलॉग के सत्यापित गंतव्य विचार", itineraryAdded: "जोड़ा गया", itineraryAdd: "यात्रा में जोड़ें",

    enableLocation:
  "खोजने के लिए लोकेशन सक्षम करें",

showingResults:
  "आपके आसपास के परिणाम",

places: "स्थान",

food: "भोजन",

hotels: "होटल",

topRestaurants:
  "सर्वश्रेष्ठ रेस्टोरेंट",

bestHotels:
  "सर्वश्रेष्ठ होटल",

  }
}

    },

    fallbackLng: "en",
    supportedLngs: ["en", "te", "hi"],

    interpolation: {
      escapeValue: false
    }
  });

export default i18n;

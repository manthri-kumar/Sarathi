const messages = {
  discoveryTitle: ["Discover Places", "ప్రదేశాలను కనుగొనండి", "नई जगहें खोजें"],
  discoveryPhotoLicense: ["Photo license · resized", "ఫోటో లైసెన్స్ · పరిమాణం మార్చబడింది", "फ़ोटो लाइसेंस · आकार बदला गया"],
  "placesInIndia": ["Places in India","భారతదేశంలోని ప్రదేశాలు","भारत में घूमने की जगहें"],
  "placesInIndiaIntro": ["Discover iconic destinations across the country.","దేశవ్యాప్తంగా ప్రసిద్ధ గమ్యస్థానాలను కనుగొనండి.","देश के प्रमुख पर्यटन स्थलों को खोजें।"],
  "discoveryRestaurants": ["Restaurants","రెస్టారెంట్లు","रेस्तराँ"],
  "discoveryType": ["Type of place","ప్రదేశం రకం","जगह का प्रकार"],
  "discoveryAll": ["All attractions","అన్ని సందర్శనీయ ప్రదేశాలు","सभी आकर्षण"],
  "discoveryFind": ["Find places","ప్రదేశాలను వెతకండి","जगहें खोजें"],
  "discoveryShowLess": ["Show fewer places","తక్కువ ప్రదేశాలను చూపించండి","कम जगहें दिखाएँ"],
  "discoveryEmpty": ["No matching places were found. Try another city.","సరిపోలే ప్రదేశాలు కనిపించలేదు. మరో నగరాన్ని ప్రయత్నించండి.","कोई मेल खाती जगह नहीं मिली। कोई और शहर आज़माएँ।"],
  "discoveryFailure": ["The place provider is unavailable. Please try again.","ప్రదేశాల సమాచారం ప్రస్తుతం అందుబాటులో లేదు. దయచేసి మళ్లీ ప్రయత్నించండి.","जगहों की जानकारी अभी उपलब्ध नहीं है। फिर से कोशिश करें।"],
  "discoveryCityUnknown": ["City not found. Check the name and try again.","నగరం కనబడలేదు. పేరు సరిచూసి మళ్లీ ప్రయత్నించండి.","शहर नहीं मिला। नाम जाँचकर फिर कोशिश करें।"],
  "discoveryFoodEmpty": ["Verified regional dishes are unavailable for this city.","ఈ నగరానికి ధృవీకరించిన ప్రాంతీయ వంటకాలు అందుబాటులో లేవు.","इस शहर के लिए सत्यापित स्थानीय व्यंजन उपलब्ध नहीं हैं।"],
  "discoverySaveFailed": ["Could not save this destination. Try again.","ఈ గమ్యస్థానాన్ని సేవ్ చేయలేకపోయాం. మళ్లీ ప్రయత్నించండి.","इस गंतव्य को सहेज नहीं सके। फिर से कोशिश करें।"],
  "discoveryAddressMissing": ["Address unavailable","చిరునామా అందుబాటులో లేదు","पता उपलब्ध नहीं है"],
  "discoveryDistance": ["{{distance}} km away","{{distance}} కి.మీ. దూరం","{{distance}} कि.मी. दूर"],
  "discoveryClosed": ["Closed now","ప్రస్తుతం మూసి ఉంది","अभी बंद है"],
  "discoveryNoHotelPrice": ["Live room price unavailable","ప్రస్తుత గది ధర అందుబాటులో లేదు","कमरे की मौजूदा कीमत उपलब्ध नहीं है"],
  "dishBiryani": ["Slow-cooked spiced rice, a Hyderabadi specialty.","మసాలాలతో నెమ్మదిగా వండే అన్నం, హైదరాబాద్ ప్రత్యేకత.","मसालों के साथ धीमी आँच पर पका चावल, हैदराबाद की खासियत।"],
  "dishChai": ["Rich milk tea served in Hyderabad’s cafés.","హైదరాబాద్ కేఫ్‌లలో అందించే చిక్కటి పాల టీ.","हैदराबाद के कैफ़े में परोसी जाने वाली गाढ़ी दूध वाली चाय।"],
  "dishPesarattu": ["A vegetarian Andhra dosa made from green gram.","పెసలతో చేసే ఆంధ్ర శాకాహార దోశ.","साबुत मूँग से बना आंध्र का शाकाहारी डोसा।"],
  "discoveryInterest.beach": ["Beach","సముద్ర తీరం","समुद्र तट"],
  "discoveryInterest.mountains": ["Mountains","పర్వతాలు","पहाड़"],
  "discoveryInterest.nature": ["Nature","ప్రకృతి","प्रकृति"],
  "discoveryInterest.adventure": ["Adventure","సాహసం","रोमांच"],
  "discoveryInterest.heritage": ["Heritage","వారసత్వం","विरासत"],
  "discoveryInterest.spiritual": ["Spiritual","ఆధ్యాత్మికం","आध्यात्मिक"],
  "discoveryInterest.family": ["Family","కుటుంబం","परिवार"],
};

export function discoveryMessages(language) {
  const column = { en: 0, te: 1, hi: 2 }[language];
  return Object.fromEntries(Object.entries(messages).map(([key, values]) => [key, values[column]]));
}

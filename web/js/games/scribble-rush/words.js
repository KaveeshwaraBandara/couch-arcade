// The words to draw, in English and Sinhala, each list split by how hard the word is to draw.
// The drawer is offered one of each and picks; harder words score more for everyone.
//
// "a|b" gives other answers that count as right (a different spelling, or what people also call
// it); the first is the one shown. Keep words things you can draw: objects, animals, places,
// people at work, and a few actions. Nothing rude, scary or about religion or politics.
// The Sinhala list is a first draft that still needs a native speaker's review.

export const WORDS = {
  en: {
    easy: [
      "cat", "dog", "fish", "bird", "sun", "moon", "star", "tree", "house", "car", "boat", "ball",
      "apple", "banana", "hat", "shoe", "cup", "key", "book", "clock", "cake", "egg", "eye", "hand",
      "nose", "bed", "chair", "door", "kite", "flower", "rain", "cloud", "snake", "frog", "duck",
      "pig", "cow", "horse", "lion", "bee", "spider", "snail", "train", "bus", "bicycle|bike",
      "rocket", "phone|mobile phone", "lamp", "candle", "tooth", "bone", "pizza", "ice cream",
      "cookie|biscuit", "umbrella", "ladder", "ring", "crown", "heart", "rainbow", "mountain",
      "island", "tent", "fire", "smile", "ghost", "robot", "guitar", "drum", "sock", "glasses|spectacles",
      "mouse", "owl", "whale", "crab", "turtle", "coconut", "mango", "kettle", "spoon", "fork",
      "bottle", "box", "gift|present", "balloon", "sword", "flag", "bridge", "window", "leaf",
      "snowman", "butterfly", "chicken|hen", "bread", "carrot", "football|soccer ball", "computer|laptop",
    ],
    medium: [
      "elephant", "giraffe", "peacock", "octopus", "penguin", "dragon", "lighthouse", "waterfall",
      "volcano", "castle", "windmill", "helicopter", "submarine", "tractor", "tuk-tuk|tuktuk|three wheeler",
      "skateboard", "parachute", "scarecrow", "sandcastle", "campfire", "hammock", "treasure chest|treasure",
      "pirate", "mermaid", "astronaut", "wizard", "cricket bat", "swimming|swimmer", "fishing", "sleeping",
      "dancing|dance", "juggling", "toothbrush", "headphones", "microphone|mic", "camera", "telescope",
      "magnet", "compass", "anchor", "backpack|school bag", "suitcase", "envelope|letter", "calendar",
      "television|tv", "fridge|refrigerator", "hot air balloon", "roller coaster", "ferris wheel",
      "traffic light|traffic lights", "fire engine|fire truck", "ambulance", "aeroplane|airplane|plane",
      "igloo", "pyramid", "cactus", "palm tree|coconut tree", "mushroom", "pineapple", "watermelon",
      "sandwich", "birthday cake", "popcorn", "burger|hamburger", "spaceship", "shark", "dinosaur",
      "crocodile", "monkey", "zebra", "unicorn", "bathtub|bath", "stairs|staircase", "swing", "tea|cup of tea",
    ],
    hard: [
      "jellyfish", "chameleon", "kangaroo", "flamingo", "hedgehog", "eclipse", "earthquake", "tornado",
      "fireworks", "bubble bath", "sunburn", "hiccups", "sleepwalking", "traffic jam", "power cut",
      "haircut", "high five", "tug of war", "hide and seek", "musical chairs", "treasure map",
      "message in a bottle", "time machine", "magic carpet", "haunted house", "black hole",
      "solar system", "food fight", "snowball fight", "upside down", "tightrope", "quicksand",
      "shipwreck", "constellation", "thunderstorm", "selfie", "video call", "wifi|wi-fi", "alarm clock",
      "yawn|yawning", "sneeze|sneezing", "scuba diver|diver", "lifeguard", "referee", "magician",
      "detective", "chef|cook", "dentist", "librarian", "photographer", "beekeeper", "lawn mower",
      "vending machine", "seesaw", "trampoline", "snorkel", "waterslide|water slide", "piggy bank",
    ],
  },
  si: {
    easy: [
      "බළලා|පූසා", "බල්ලා", "මාළුවා|මාළු", "කුරුල්ලා", "ඉර|හිරු", "හඳ", "තරුව|තරු", "ගස", "ගෙදර|නිවස",
      "බෝට්ටුව", "බෝලය|පන්දුව", "ඇපල්", "කෙසෙල්", "තොප්පිය", "සපත්තුව", "කෝප්පය", "යතුර", "පොත",
      "ඔරලෝසුව", "කේක්", "බිත්තරය|බිත්තර", "ඇස", "අත", "නාසය", "ඇඳ", "පුටුව", "දොර", "සරුංගලය",
      "මල", "වැස්ස", "වලාකුළ", "සර්පයා|නයා", "ගෙම්බා", "තාරාවා", "ඌරා", "එළදෙන|හරකා", "අශ්වයා",
      "සිංහයා", "මී මැස්සා", "මකුළුවා", "ගොළුබෙල්ලා", "දුම්රිය|කෝච්චිය", "බස් එක|බසය",
      "බයිසිකලය|පාපැදිය", "රොකට්ටුව", "දුරකථනය|ෆෝන් එක", "ලාම්පුව", "ඉටිපන්දම", "දත", "ඇටය",
      "අයිස්ක්‍රීම්", "කුඩය", "ඉණිමඟ", "මුද්ද", "ඔටුන්න", "හදවත", "දේදුන්න", "කන්ද", "දූපත",
      "ගින්න", "හොල්මන", "රොබෝ", "ගිටාරය", "බෙරය", "ඇස් කණ්ණාඩි|කණ්ණාඩි", "මීයා", "බකමූණා",
      "තල්මසා", "කකුළුවා", "ඉබ්බා", "පොල් ගෙඩිය|පොල්", "අඹ", "කේතලය", "හැන්ද", "ගෑරුප්පුව",
      "බෝතලය", "පෙට්ටිය", "තෑග්ග", "බැලූනය", "කඩුව", "කොඩිය", "පාලම", "ජනේලය", "කොළය", "කුකුළා|කිකිළිය",
      "පාන්", "කැරට්", "පරිගණකය|ලැප්ටොප්",
    ],
    medium: [
      "අලියා|අලි", "ජිරාෆ්", "මොනරා", "සමනලයා", "බූවල්ලා", "පෙන්ගුයින්", "මකරා", "ප්‍රදීපාගාරය",
      "දිය ඇල්ල", "ගිනි කන්ද", "මාලිගාව", "හෙලිකොප්ටරය", "සබ්මැරීනය", "ට්‍රැක්ටරය", "ත්‍රීවීලරය|ත්‍රී වීල් එක",
      "පැරෂුටය", "හිම මිනිසා", "පඹයා", "වැලි මාලිගාව", "නිධානය", "මුහුදු කොල්ලකරුවා", "මත්ස්‍ය කන්‍යාව",
      "ගගනගාමියා", "මායාකාරයා", "ක්‍රිකට් පිත්ත", "පිහිනීම", "මාළු බෑම", "නිදාගැනීම", "නැටීම",
      "දත් බුරුසුව", "හෙඩ්ෆෝන්", "මයික්‍රෆෝනය", "කැමරාව", "දුරේක්ෂය", "චුම්බකය", "මාලිමාව", "නැංගුරම",
      "පාසල් බෑගය|බෑගය", "ලියුම් කවරය", "දින දර්ශනය", "රූපවාහිනිය|ටීවී", "ශීතකරණය|ෆ්‍රිජ් එක",
      "ගිනි නිවන රථය", "ගිලන් රථය", "ගුවන් යානය|ප්ලේන් එක", "පිරමීඩය", "කැක්ටස්", "පොල් ගස",
      "හතු", "අන්නාසි", "කොමඩු", "සැන්ඩ්විච්", "උපන්දින කේක්", "පොප්කෝන්", "අභ්‍යවකාශ යානය",
      "මෝරා", "ඩයිනෝසරයා", "කිඹුලා", "වඳුරා", "සීබ්‍රා", "ඔංචිල්ල", "කිරිබත්", "ආප්ප", "රබාන", "කොත්තු",
    ],
    hard: [
      "ජෙලි මාළුවා", "කැන්ගරුවා", "සූර්යග්‍රහණය|ග්‍රහණය", "භූමිකම්පාව", "සුළි සුළඟ", "ගිනිකෙළි",
      "රථවාහන තදබදය|ට්‍රැෆික්", "විදුලිය විසන්ධි වීම|කරන්ට් යාම", "කොණ්ඩය කැපීම", "කඹ ඇදීම",
      "හැංගි මුත්තන්", "නිධන් සිතියම", "කාල යන්ත්‍රය", "හොල්මන් ගෙදර", "සෞරග්‍රහ මණ්ඩලය",
      "යටිකුරු", "බිඳුණු නැව", "ගිගුරුම් සහිත වැස්ස", "සෙල්ෆි", "වීඩියෝ ඇමතුම", "එලාම් ඔරලෝසුව",
      "ඈනුම", "කිවිසුම", "කිමිදුම්කරු", "ජීවිතාරක්ෂකයා", "විනිසුරු", "මැජික්කාරයා", "රහස් පරීක්ෂකයා",
      "කෝකියා", "දන්ත වෛද්‍යවරයා", "පුස්තකාලයාධිපති", "ඡායාරූප ශිල්පියා", "ඔලිඳ කෙළිය",
      "පොල් ගස් නැගීම", "කොට්ට පොර",
    ],
  },
};

export const LEVELS = ["easy", "medium", "hard"];

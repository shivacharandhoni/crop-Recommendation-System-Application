import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bot, Check, CircleHelp, Languages, MessageCircle, Mic, MicOff, Pause, Pencil, Play, Plus, Send, Square, Trash2, Volume2, X } from "lucide-react";
import { useAIChat } from "@/hooks/useAIChat";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { supabase } from "@/integrations/supabase/client";
import { useFarmerSettings } from "@/hooks/useFarmerSettings";
import { useAuth } from "@/contexts/AuthContext";
import { createConversation, deleteConversation, deleteMyConversations, listMyConversations, loadConversationMessages, renameConversation, saveChatMessage, type ChatConversation } from "@/lib/chatHistory";

type ChatMessage = { id: string; role: "user" | "assistant"; content: string; is_context?: boolean; is_voice?: boolean };
type ChatLanguage = { code: string; locale: string; native: string; label: string };

// Gemini's documented text-language list. Text generation can use all of these;
// recognition and spoken playback still depend on the individual browser/device.
const GEMINI_LANGUAGE_CODES = `af sq am ar hy as az eu be bn bs bg ca ceb zh co hr cs da dv nl en eo et fil fi fr fy gl ka de el gu ht ha haw he hi hmn hu is ig id ga it ja jv kn kk km ko kri ku ky lo la lv lt lb mk mg ms ml mt mi mr mni-Mtei mn my ne no ny or ps fa pl pt pa ro ru sm gd sr st sn sd si sk sl so es su sw sv tg ta te th tr uk ur ug uz vi cy xh yi yo zu`;
const displayLanguageName = (locale: string, code: string) => {
  try { return new Intl.DisplayNames([locale], { type: "language" }).of(code) ?? code; } catch { return code; }
};
const CHAT_LANGUAGES: ChatLanguage[] = GEMINI_LANGUAGE_CODES.split(" ").map((code) => {
  const label = displayLanguageName("en", code);
  const native = displayLanguageName(code, code);
  return { code, locale: code, native, label };
});

const CHAT_COPY: Record<string, Record<string, string>> = {
  en: { assistant: "Crop Assistant", ask: "Ask about crops, soil, disease, weather, or farming schemes.", placeholder: "Type or speak your farming question…", send: "Send", open: "Open farmer assistant", close: "Close assistant", mic: "Start speaking", stopMic: "Stop listening", play: "Listen to this reply", stop: "Stop speaking", auto: "Speak replies automatically", unsupportedMic: "Voice input is unavailable in this browser. You can type your question.", micError: "Microphone or speech recognition is unavailable. Check browser permission and try typing.", noVoice: "No installed speech voice matches this language. The reply is still available as text.", needInternet: "The AI assistant needs an internet connection. Saved chat history is still available on this device.", configError: "The assistant is not connected. Configure its Supabase URL, publishable key, and deployed chat function.", online: "Assistant online", offline: "Offline · saved chat only", clear: "Clear saved chat", clearConfirm: "Clear chat history saved on this device?", language: "Chat and speech language", listening: "Listening… speak now", saved: "Recent chat is saved on this device." },
  hi: { assistant: "फसल सहायक", ask: "फसल, मिट्टी, रोग, मौसम या कृषि योजनाओं के बारे में पूछें।", placeholder: "अपना सवाल लिखें या बोलें…", send: "भेजें", open: "किसान सहायक खोलें", close: "सहायक बंद करें", mic: "बोलना शुरू करें", stopMic: "सुनना रोकें", play: "यह जवाब सुनें", stop: "बोलना रोकें", auto: "जवाब अपने आप सुनें", unsupportedMic: "इस ब्राउज़र में आवाज़ से सवाल उपलब्ध नहीं है। आप लिख सकते हैं।", micError: "माइक या वॉइस पहचान उपलब्ध नहीं। अनुमति जाँचें या सवाल लिखें।", noVoice: "इस भाषा की आवाज़ डिवाइस पर नहीं है। जवाब पाठ में उपलब्ध है।", needInternet: "AI सहायक के लिए इंटरनेट चाहिए। पुरानी चैट इस डिवाइस पर उपलब्ध है।", online: "सहायक ऑनलाइन", offline: "ऑफ़लाइन · केवल सहेजी चैट", clear: "सहेजी चैट मिटाएँ", clearConfirm: "इस डिवाइस की चैट मिटाएँ?", language: "चैट और आवाज़ की भाषा", listening: "सुन रहा है… अब बोलें", saved: "हाल की चैट इसी डिवाइस पर सहेजी जाती है।" },
  te: { assistant: "పంట సహాయకుడు", ask: "పంటలు, నేల, వ్యాధులు, వాతావరణం లేదా పథకాల గురించి అడగండి.", placeholder: "మీ వ్యవసాయ ప్రశ్న టైప్ చేయండి లేదా మాట్లాడండి…", send: "పంపండి", open: "రైతు సహాయకుడిని తెరవండి", close: "సహాయకుడిని మూసివేయండి", mic: "మాట్లాడటం ప్రారంభించండి", stopMic: "వినడం ఆపండి", play: "ఈ సమాధానం వినండి", stop: "మాట్లాడటం ఆపండి", auto: "సమాధానాలను ఆటోమేటిక్‌గా వినండి", unsupportedMic: "ఈ బ్రౌజర్‌లో వాయిస్ ఇన్‌పుట్ లేదు. ప్రశ్న టైప్ చేయండి.", micError: "మైక్ లేదా వాయిస్ గుర్తింపు అందుబాటులో లేదు. అనుమతి చూడండి లేదా టైప్ చేయండి.", noVoice: "ఈ భాషకు ఇన్‌స్టాల్ చేసిన వాయిస్ లేదు. సమాధానం టెక్స్ట్‌లో ఉంది.", needInternet: "AI సహాయకుడికి ఇంటర్నెట్ అవసరం. పాత చాట్ ఈ పరికరంలో ఉంటుంది.", online: "సహాయకుడు ఆన్‌లైన్", offline: "ఆఫ్‌లైన్ · సేవ్ చేసిన చాట్ మాత్రమే", clear: "సేవ్ చేసిన చాట్ తొలగించండి", clearConfirm: "ఈ పరికరంలో సేవ్ చేసిన చాట్ తొలగించాలా?", language: "చాట్ మరియు వాయిస్ భాష", listening: "వింటోంది… మాట్లాడండి", saved: "ఇటీవలి చాట్ ఈ పరికరంలో సేవ్ అవుతుంది." },
  ta: { assistant: "பயிர் உதவியாளர்", ask: "பயிர், மண், நோய், வானிலை அல்லது விவசாயத் திட்டங்கள் பற்றி கேளுங்கள்.", placeholder: "கேள்வியைத் தட்டச்சு செய்யவும் அல்லது பேசவும்…", send: "அனுப்பு", open: "விவசாய உதவியாளரைத் திற", close: "உதவியாளரை மூடு", mic: "பேசத் தொடங்கு", stopMic: "கேட்பதை நிறுத்து", play: "பதிலைக் கேள்", stop: "பேச்சை நிறுத்து", auto: "பதில்களைத் தானாகப் பேசு", unsupportedMic: "இந்த உலாவியில் குரல் உள்ளீடு இல்லை. கேள்வியைத் தட்டச்சு செய்யலாம்.", micError: "ஒலிவாங்கி அல்லது குரல் அறிதல் கிடைக்கவில்லை. அனுமதியைச் சரிபார்க்கவும்.", noVoice: "இந்த மொழிக்கான குரல் சாதனத்தில் இல்லை. பதில் உரையாகக் கிடைக்கும்.", needInternet: "AI உதவியாளருக்கு இணையம் தேவை. பழைய உரையாடல் இந்தச் சாதனத்தில் இருக்கும்.", online: "உதவியாளர் இணையத்தில்", offline: "இணையமில்லை · சேமித்த உரையாடல் மட்டும்", clear: "சேமித்த உரையாடலை அழி", clearConfirm: "இந்தச் சாதனத்தில் சேமித்த உரையாடலை அழிக்கவா?", language: "உரையாடல் மற்றும் குரல் மொழி", listening: "கேட்கிறது… பேசுங்கள்", saved: "சமீபத்திய உரையாடல் இந்தச் சாதனத்தில் சேமிக்கப்படும்." },
  bn: { assistant: "ফসল সহায়ক", ask: "ফসল, মাটি, রোগ, আবহাওয়া বা কৃষি প্রকল্প নিয়ে জিজ্ঞাসা করুন।", placeholder: "প্রশ্ন লিখুন বা বলুন…", send: "পাঠান", open: "কৃষি সহায়ক খুলুন", close: "সহায়ক বন্ধ করুন", mic: "কথা বলা শুরু করুন", stopMic: "শোনা বন্ধ করুন", play: "উত্তর শুনুন", stop: "কথা বন্ধ করুন", auto: "উত্তর স্বয়ংক্রিয়ভাবে শুনুন", unsupportedMic: "এই ব্রাউজারে ভয়েস ইনপুট নেই। প্রশ্ন লিখতে পারেন।", micError: "মাইক্রোফোন বা ভয়েস শনাক্তকরণ নেই। অনুমতি পরীক্ষা করুন।", noVoice: "এই ভাষার কণ্ঠস্বর ডিভাইসে নেই। উত্তর লেখা হিসেবে থাকবে।", needInternet: "AI সহায়কের জন্য ইন্টারনেট দরকার। পুরোনো চ্যাট এই ডিভাইসে থাকবে।", online: "সহায়ক অনলাইন", offline: "অফলাইন · শুধু সংরক্ষিত চ্যাট", clear: "সংরক্ষিত চ্যাট মুছুন", clearConfirm: "এই ডিভাইসের চ্যাট মুছবেন?", language: "চ্যাট ও কথার ভাষা", listening: "শুনছি… বলুন", saved: "সাম্প্রতিক চ্যাট এই ডিভাইসে সংরক্ষিত।" },
  pa: { assistant: "ਫ਼ਸਲ ਸਹਾਇਕ", ask: "ਫ਼ਸਲ, ਮਿੱਟੀ, ਬਿਮਾਰੀ, ਮੌਸਮ ਜਾਂ ਖੇਤੀ ਯੋਜਨਾਵਾਂ ਬਾਰੇ ਪੁੱਛੋ।", placeholder: "ਆਪਣਾ ਸਵਾਲ ਲਿਖੋ ਜਾਂ ਬੋਲੋ…", send: "ਭੇਜੋ", open: "ਕਿਸਾਨ ਸਹਾਇਕ ਖੋਲ੍ਹੋ", close: "ਸਹਾਇਕ ਬੰਦ ਕਰੋ", mic: "ਬੋਲਣਾ ਸ਼ੁਰੂ ਕਰੋ", stopMic: "ਸੁਣਨਾ ਰੋਕੋ", play: "ਜਵਾਬ ਸੁਣੋ", stop: "ਬੋਲਣਾ ਰੋਕੋ", auto: "ਜਵਾਬ ਆਪਣੇ ਆਪ ਸੁਣੋ", unsupportedMic: "ਇਸ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਆਵਾਜ਼ ਰਾਹੀਂ ਇਨਪੁੱਟ ਨਹੀਂ ਹੈ। ਸਵਾਲ ਲਿਖੋ।", micError: "ਮਾਈਕ ਜਾਂ ਬੋਲੀ ਪਛਾਣ ਉਪਲਬਧ ਨਹੀਂ। ਇਜਾਜ਼ਤ ਜਾਂਚੋ।", noVoice: "ਇਸ ਭਾਸ਼ਾ ਦੀ ਆਵਾਜ਼ ਡਿਵਾਈਸ ਵਿੱਚ ਨਹੀਂ ਹੈ। ਜਵਾਬ ਲਿਖਤ ਵਜੋਂ ਮਿਲੇਗਾ।", needInternet: "AI ਸਹਾਇਕ ਲਈ ਇੰਟਰਨੈੱਟ ਚਾਹੀਦਾ ਹੈ। ਪੁਰਾਣੀ ਗੱਲਬਾਤ ਇਸ ਡਿਵਾਈਸ 'ਤੇ ਰਹੇਗੀ।", online: "ਸਹਾਇਕ ਆਨਲਾਈਨ", offline: "ਆਫਲਾਈਨ · ਸਿਰਫ਼ ਸੁਰੱਖਿਅਤ ਚੈਟ", clear: "ਸੁਰੱਖਿਅਤ ਚੈਟ ਮਿਟਾਓ", clearConfirm: "ਇਸ ਡਿਵਾਈਸ ਦੀ ਚੈਟ ਮਿਟਾਉਣੀ ਹੈ?", language: "ਚੈਟ ਅਤੇ ਬੋਲੀ ਦੀ ਭਾਸ਼ਾ", listening: "ਸੁਣ ਰਿਹਾ ਹੈ… ਬੋਲੋ", saved: "ਹਾਲੀਆ ਚੈਟ ਇਸ ਡਿਵਾਈਸ 'ਤੇ ਸੁਰੱਖਿਅਤ ਹੈ।" },
  gu: { assistant: "પાક સહાયક", ask: "પાક, જમીન, રોગ, હવામાન અથવા ખેતી યોજનાઓ વિશે પૂછો.", placeholder: "તમારો પ્રશ્ન લખો અથવા બોલો…", send: "મોકલો", open: "ખેડૂત સહાયક ખોલો", close: "સહાયક બંધ કરો", mic: "બોલવાનું શરૂ કરો", stopMic: "સાંભળવાનું બંધ કરો", play: "જવાબ સાંભળો", stop: "બોલવાનું બંધ કરો", auto: "જવાબો આપમેળે સાંભળો", unsupportedMic: "આ બ્રાઉઝરમાં વૉઇસ ઇનપુટ ઉપલબ્ધ નથી. પ્રશ્ન લખો.", micError: "માઇક્રોફોન અથવા વૉઇસ ઓળખ ઉપલબ્ધ નથી. પરવાનગી તપાસો.", noVoice: "આ ભાષાનો અવાજ ઉપકરણમાં નથી. જવાબ લખાણમાં ઉપલબ્ધ છે.", needInternet: "AI સહાયક માટે ઇન્ટરનેટ જરૂરી છે. જૂની વાતચીત આ ઉપકરણ પર રહેશે.", online: "સહાયક ઑનલાઇન", offline: "ઑફલાઇન · માત્ર સાચવેલી ચેટ", clear: "સાચવેલી ચેટ સાફ કરો", clearConfirm: "આ ઉપકરણની ચેટ સાફ કરવી છે?", language: "ચેટ અને અવાજની ભાષા", listening: "સાંભળી રહ્યો છે… બોલો", saved: "તાજેતરની ચેટ આ ઉપકરણ પર સાચવાય છે." },
  kn: { assistant: "ಬೆಳೆ ಸಹಾಯಕ", ask: "ಬೆಳೆ, ಮಣ್ಣು, ರೋಗ, ಹವಾಮಾನ ಅಥವಾ ಕೃಷಿ ಯೋಜನೆಗಳ ಬಗ್ಗೆ ಕೇಳಿ.", placeholder: "ಪ್ರಶ್ನೆಯನ್ನು ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಮಾತನಾಡಿ…", send: "ಕಳುಹಿಸಿ", open: "ರೈತ ಸಹಾಯಕ ತೆರೆಯಿರಿ", close: "ಸಹಾಯಕ ಮುಚ್ಚಿ", mic: "ಮಾತನಾಡಲು ಪ್ರಾರಂಭಿಸಿ", stopMic: "ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸಿ", play: "ಉತ್ತರ ಕೇಳಿ", stop: "ಮಾತು ನಿಲ್ಲಿಸಿ", auto: "ಉತ್ತರಗಳನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಕೇಳಿ", unsupportedMic: "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಇಲ್ಲ. ಪ್ರಶ್ನೆ ಟೈಪ್ ಮಾಡಿ.", micError: "ಮೈಕ್ರೊಫೋನ್ ಅಥವಾ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಲಭ್ಯವಿಲ್ಲ. ಅನುಮತಿ ಪರಿಶೀಲಿಸಿ.", noVoice: "ಈ ಭಾಷೆಯ ಧ್ವನಿ ಸಾಧನದಲ್ಲಿ ಇಲ್ಲ. ಉತ್ತರ ಪಠ್ಯವಾಗಿ ಲಭ್ಯ.", needInternet: "AI ಸಹಾಯಕಕ್ಕೆ ಇಂಟರ್ನೆಟ್ ಬೇಕು. ಹಿಂದಿನ ಚಾಟ್ ಈ ಸಾಧನದಲ್ಲಿ ಇರುತ್ತದೆ.", online: "ಸಹಾಯಕ ಆನ್‌ಲೈನ್", offline: "ಆಫ್‌ಲೈನ್ · ಉಳಿಸಿದ ಚಾಟ್ ಮಾತ್ರ", clear: "ಉಳಿಸಿದ ಚಾಟ್ ತೆರವುಗೊಳಿಸಿ", clearConfirm: "ಈ ಸಾಧನದ ಚಾಟ್ ತೆರವುಗೊಳಿಸಬೇಕೆ?", language: "ಚಾಟ್ ಮತ್ತು ಧ್ವನಿ ಭಾಷೆ", listening: "ಕೇಳುತ್ತಿದೆ… ಮಾತನಾಡಿ", saved: "ಇತ್ತೀಚಿನ ಚಾಟ್ ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ." },
  ml: { assistant: "വിള സഹായക", ask: "വിള, മണ്ണ്, രോഗം, കാലാവസ്ഥ, കൃഷി പദ്ധതികൾ എന്നിവ ചോദിക്കൂ.", placeholder: "ചോദ്യം ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ പറയുക…", send: "അയയ്ക്കുക", open: "കർഷക സഹായം തുറക്കുക", close: "സഹായം അടയ്ക്കുക", mic: "സംസാരം തുടങ്ങുക", stopMic: "കേൾക്കുന്നത് നിർത്തുക", play: "മറുപടി കേൾക്കുക", stop: "സംസാരം നിർത്തുക", auto: "മറുപടികൾ സ്വയം കേൾക്കുക", unsupportedMic: "ഈ ബ്രൗസറിൽ ശബ്ദ ഇൻപുട്ട് ലഭ്യമല്ല. ചോദ്യം ടൈപ്പ് ചെയ്യാം.", micError: "മൈക്രോഫോൺ അല്ലെങ്കിൽ ശബ്ദ തിരിച്ചറിയൽ ലഭ്യമല്ല. അനുമതി പരിശോധിക്കുക.", noVoice: "ഈ ഭാഷയുടെ ശബ്ദം ഉപകരണത്തിൽ ഇല്ല. മറുപടി എഴുത്തായി ലഭിക്കും.", needInternet: "AI സഹായത്തിന് ഇന്റർനെറ്റ് വേണം. പഴയ ചാറ്റ് ഈ ഉപകരണത്തിൽ ലഭ്യമാണ്.", online: "സഹായകൻ ഓൺലൈൻ", offline: "ഓഫ്‌ലൈൻ · സംരക്ഷിച്ച ചാറ്റ് മാത്രം", clear: "സംരക്ഷിച്ച ചാറ്റ് മായ്ക്കുക", clearConfirm: "ഈ ഉപകരണത്തിലെ ചാറ്റ് മായ്ക്കണോ?", language: "ചാറ്റ്, ശബ്ദ ഭാഷ", listening: "കേൾക്കുന്നു… പറയൂ", saved: "സമീപകാല ചാറ്റ് ഈ ഉപകരണത്തിൽ സൂക്ഷിക്കുന്നു." },
  mr: { assistant: "पीक सहाय्यक", ask: "पीक, माती, रोग, हवामान किंवा कृषी योजनांबद्दल विचारा.", placeholder: "प्रश्न लिहा किंवा बोला…", send: "पाठवा", open: "शेतकरी सहाय्यक उघडा", close: "सहाय्यक बंद करा", mic: "बोलायला सुरू करा", stopMic: "ऐकणे थांबवा", play: "उत्तर ऐका", stop: "बोलणे थांबवा", auto: "उत्तरे आपोआप ऐका", unsupportedMic: "या ब्राउझरमध्ये आवाज इनपुट उपलब्ध नाही. प्रश्न टाइप करा.", micError: "मायक्रोफोन किंवा आवाज ओळख उपलब्ध नाही. परवानगी तपासा.", noVoice: "या भाषेचा आवाज डिव्हाइसवर उपलब्ध नाही. उत्तर मजकूरात दिसेल.", needInternet: "AI सहाय्यकासाठी इंटरनेट आवश्यक आहे. जुनी चॅट या डिव्हाइसवर राहते.", online: "सहाय्यक ऑनलाइन", offline: "ऑफलाइन · फक्त जतन केलेली चॅट", clear: "जतन केलेली चॅट पुसा", clearConfirm: "या डिव्हाइसवरील चॅट पुसायची?", language: "चॅट आणि आवाजाची भाषा", listening: "ऐकत आहे… बोला", saved: "अलीकडील चॅट या डिव्हाइसवर जतन होते." },
  or: { assistant: "ଫସଲ ସହାୟକ", ask: "ଫସଲ, ମାଟି, ରୋଗ, ପାଣିପାଗ କିମ୍ବା କୃଷି ଯୋଜନା ବିଷୟରେ ପଚାରନ୍ତୁ।", placeholder: "ପ୍ରଶ୍ନ ଲେଖନ୍ତୁ କିମ୍ବା କୁହନ୍ତୁ…", send: "ପଠାନ୍ତୁ", open: "କୃଷକ ସହାୟକ ଖୋଲନ୍ତୁ", close: "ସହାୟକ ବନ୍ଦ କରନ୍ତୁ", mic: "କହିବା ଆରମ୍ଭ କରନ୍ତୁ", stopMic: "ଶୁଣିବା ବନ୍ଦ କରନ୍ତୁ", play: "ଉତ୍ତର ଶୁଣନ୍ତୁ", stop: "କହିବା ବନ୍ଦ କରନ୍ତୁ", auto: "ଉତ୍ତର ସ୍ୱୟଂଚାଳିତ ଭାବେ ଶୁଣନ୍ତୁ", unsupportedMic: "ଏହି ବ୍ରାଉଜରରେ କଣ୍ଠ ଇନପୁଟ ନାହିଁ। ପ୍ରଶ୍ନ ଟାଇପ କରନ୍ତୁ।", micError: "ମାଇକ୍ କିମ୍ବା କଣ୍ଠ ଚିହ୍ନଟ ନାହିଁ। ଅନୁମତି ଯାଞ୍ଚ କରନ୍ତୁ।", noVoice: "ଏହି ଭାଷାର ସ୍ୱର ଡିଭାଇସରେ ନାହିଁ। ଉତ୍ତର ଲେଖା ଭାବେ ମିଳିବ।", needInternet: "AI ସହାୟକ ପାଇଁ ଇଣ୍ଟରନେଟ ଆବଶ୍ୟକ। ପୁରୁଣା ଚାଟ ଏହି ଡିଭାଇସରେ ରହିବ।", online: "ସହାୟକ ଅନଲାଇନ", offline: "ଅଫଲାଇନ୍ · ସଞ୍ଚିତ ଚାଟ ମାତ୍ର", clear: "ସଞ୍ଚିତ ଚାଟ ହଟାନ୍ତୁ", clearConfirm: "ଏହି ଡିଭାଇସର ଚାଟ ହଟାଇବେ?", language: "ଚାଟ ଏବଂ କଥାର ଭାଷା", listening: "ଶୁଣୁଛି… କୁହନ୍ତୁ", saved: "ସମ୍ପ୍ରତି ଚାଟ ଏହି ଡିଭାଇସରେ ସଞ୍ଚିତ ହୁଏ." },
  as: { assistant: "শস্য সহায়ক", ask: "শস্য, মাটি, ৰোগ, বতৰ বা কৃষি আঁচনিৰ বিষয়ে সোধক।", placeholder: "প্ৰশ্ন লিখক বা কওক…", send: "পঠিয়াওক", open: "কৃষক সহায়ক খোলক", close: "সহায়ক বন্ধ কৰক", mic: "কথা ক'বলৈ আৰম্ভ কৰক", stopMic: "শুনা বন্ধ কৰক", play: "উত্তৰ শুনক", stop: "কথা বন্ধ কৰক", auto: "উত্তৰ স্বয়ংক্ৰিয়ভাৱে শুনক", unsupportedMic: "এই ব্ৰাউজাৰত কণ্ঠ ইনপুট উপলব্ধ নহয়। প্ৰশ্ন লিখিব পাৰে।", micError: "মাইক্ৰ'ফোন বা কণ্ঠ চিনাক্তকৰণ উপলব্ধ নহয়। অনুমতি পৰীক্ষা কৰক।", noVoice: "এই ভাষাৰ কণ্ঠ ডিভাইচত নাই। উত্তৰ লিখিত ৰূপত থাকিব।", needInternet: "AI সহায়কৰ বাবে ইণ্টাৰনেট লাগে। পুৰণি কথোপকথন এই ডিভাইচত থাকিব।", online: "সহায়ক অনলাইন", offline: "অফলাইন · সংৰক্ষিত চাটহে", clear: "সংৰক্ষিত চাট মচক", clearConfirm: "এই ডিভাইচৰ চাট মচিবনে?", language: "চাট আৰু কথাৰ ভাষা", listening: "শুনি আছোঁ… কওক", saved: "শেহতীয়া চাট এই ডিভাইচত সংৰক্ষিত।" },
};

const CHAT_COPY_EXTRA: Record<string, Record<string, string>> = {
  hr: { assistant: "Poljoprivredni pomoćnik", ask: "Pitajte o usjevima, tlu, bolestima ili vremenu.", placeholder: "Upišite ili izgovorite pitanje…", send: "Pošalji", open: "Otvori pomoćnika", close: "Zatvori pomoćnika", mic: "Započni govor", stopMic: "Zaustavi slušanje", play: "Poslušaj odgovor", stop: "Zaustavi govor", auto: "Automatski čitaj odgovore", unsupportedMic: "Glasovni unos nije dostupan u ovom pregledniku. Možete tipkati.", micError: "Mikrofon ili prepoznavanje govora nisu dostupni.", noVoice: "Glas za ovaj jezik nije instaliran; odgovor je dostupan kao tekst.", needInternet: "AI pomoćnik treba internetsku vezu.", online: "Pomoćnik je online", offline: "Izvan mreže · samo spremljeni razgovor", clear: "Izbriši spremljeni razgovor", clearConfirm: "Izbrisati razgovor s ovog uređaja?", language: "Jezik razgovora i govora", listening: "Slušam… govorite", saved: "Nedavni razgovor spremljen je na ovom uređaju." },
  fr: { assistant: "Assistant agricole", ask: "Posez vos questions sur les cultures, le sol, les maladies ou la météo.", placeholder: "Écrivez ou dictez votre question…", send: "Envoyer", open: "Ouvrir l’assistant", close: "Fermer l’assistant", mic: "Commencer à parler", stopMic: "Arrêter l’écoute", play: "Écouter la réponse", stop: "Arrêter la lecture", auto: "Lire les réponses automatiquement", unsupportedMic: "La saisie vocale n’est pas disponible dans ce navigateur. Vous pouvez écrire.", micError: "Le microphone ou la reconnaissance vocale est indisponible.", noVoice: "Aucune voix installée pour cette langue; la réponse reste lisible.", needInternet: "L’assistant IA nécessite une connexion Internet.", online: "Assistant en ligne", offline: "Hors ligne · historique enregistré uniquement", clear: "Effacer l’historique", clearConfirm: "Effacer l’historique de cet appareil?", language: "Langue du chat et de la voix", listening: "J’écoute… parlez", saved: "Le chat récent est enregistré sur cet appareil." },
  de: { assistant: "Landwirtschafts-Assistent", ask: "Fragen zu Pflanzen, Boden, Krankheiten oder Wetter?", placeholder: "Frage eingeben oder sprechen…", send: "Senden", open: "Assistent öffnen", close: "Assistent schließen", mic: "Sprechen starten", stopMic: "Zuhören beenden", play: "Antwort anhören", stop: "Wiedergabe stoppen", auto: "Antworten automatisch vorlesen", unsupportedMic: "Spracheingabe ist in diesem Browser nicht verfügbar. Sie können tippen.", micError: "Mikrofon oder Spracherkennung ist nicht verfügbar.", noVoice: "Keine Stimme für diese Sprache installiert; die Antwort bleibt als Text verfügbar.", needInternet: "Der KI-Assistent benötigt eine Internetverbindung.", online: "Assistent online", offline: "Offline · nur gespeicherter Chat", clear: "Gespeicherten Chat löschen", clearConfirm: "Chatverlauf auf diesem Gerät löschen?", language: "Chat- und Sprachsprache", listening: "Ich höre zu… sprechen Sie", saved: "Der aktuelle Chat ist auf diesem Gerät gespeichert." },
  it: { assistant: "Assistente agricolo", ask: "Chiedi informazioni su colture, suolo, malattie o meteo.", placeholder: "Scrivi o pronuncia la tua domanda…", send: "Invia", open: "Apri assistente", close: "Chiudi assistente", mic: "Inizia a parlare", stopMic: "Interrompi ascolto", play: "Ascolta la risposta", stop: "Interrompi voce", auto: "Leggi automaticamente le risposte", unsupportedMic: "L’input vocale non è disponibile in questo browser. Puoi scrivere.", micError: "Microfono o riconoscimento vocale non disponibile.", noVoice: "Nessuna voce installata per questa lingua; la risposta resta leggibile.", needInternet: "L’assistente IA richiede una connessione Internet.", online: "Assistente online", offline: "Offline · solo chat salvata", clear: "Cancella chat salvata", clearConfirm: "Cancellare la chat da questo dispositivo?", language: "Lingua della chat e della voce", listening: "In ascolto… parla", saved: "La chat recente è salvata su questo dispositivo." },
  es: { assistant: "Asistente agrícola", ask: "Pregunta sobre cultivos, suelo, enfermedades o el tiempo.", placeholder: "Escribe o di tu pregunta…", send: "Enviar", open: "Abrir asistente", close: "Cerrar asistente", mic: "Empezar a hablar", stopMic: "Dejar de escuchar", play: "Escuchar respuesta", stop: "Detener voz", auto: "Leer respuestas automáticamente", unsupportedMic: "La entrada de voz no está disponible en este navegador. Puedes escribir.", micError: "El micrófono o el reconocimiento de voz no están disponibles.", noVoice: "No hay una voz instalada para este idioma; la respuesta sigue disponible en texto.", needInternet: "El asistente de IA necesita conexión a Internet.", online: "Asistente en línea", offline: "Sin conexión · solo chat guardado", clear: "Borrar chat guardado", clearConfirm: "¿Borrar el chat de este dispositivo?", language: "Idioma del chat y la voz", listening: "Escuchando… habla", saved: "El chat reciente se guarda en este dispositivo." },
};

const CHAT_ACTIONS: Record<string, Record<string, string>> = {
  en: { newChat: "New chat", history: "Saved chats", rename: "Rename chat", save: "Save", cancel: "Cancel", deleteChat: "Delete chat", deleteAll: "Delete all chat history", confirmDeleteChat: "Delete this saved chat and its messages?", confirmDeleteAll: "Delete all your saved chats and messages? This cannot be undone.", contextLabel: "AI image analysis context · not a confirmed diagnosis", newUnstored: "New conversation · not saved until you send a message", savedInAccount: "Saved in your verified account", saveError: "This message could not be saved securely. Try again.", historyError: "Saved chat history is unavailable right now.", explainShort: "Explain this result simply and briefly.", summary: "Summarize the analysis in a few short points.", nextSteps: "What should I do next?", inputVaries: "Microphone recognition depends on browser language support; if it fails, type your question.", outputReady: "A matching voice is available on this device.", outputUnavailable: "No matching voice is installed. Read the answer or choose a supported language." },
  hi: { newChat: "नई बातचीत", history: "सहेजी चैट", rename: "चैट का नाम बदलें", save: "सहेजें", cancel: "रद्द करें", deleteChat: "चैट हटाएँ", deleteAll: "सभी चैट हटाएँ", confirmDeleteChat: "यह सहेजी चैट और संदेश हटाएँ?", confirmDeleteAll: "आपकी सभी सहेजी चैट हटेंगी। यह वापस नहीं हो सकता।", contextLabel: "AI तस्वीर विश्लेषण · पक्की जाँच नहीं", newUnstored: "नई बातचीत · संदेश भेजने तक सहेजी नहीं जाएगी", savedInAccount: "आपके सत्यापित खाते में सहेजी गई", saveError: "संदेश सुरक्षित रूप से सहेजा नहीं जा सका। फिर कोशिश करें।", historyError: "सहेजी चैट अभी उपलब्ध नहीं है।", explainShort: "इस नतीजे को आसान और कम शब्दों में समझाएँ।", summary: "विश्लेषण का छोटा सार दें।", nextSteps: "अब मुझे क्या करना चाहिए?", inputVaries: "माइक की भाषा सुविधा ब्राउज़र पर निर्भर है। न चले तो सवाल लिखें।", outputReady: "इस डिवाइस पर मिलती हुई आवाज़ उपलब्ध है।", outputUnavailable: "इस भाषा की आवाज़ नहीं है। जवाब पढ़ें या दूसरी भाषा चुनें।" },
  te: { newChat: "కొత్త చాట్", history: "సేవ్ చేసిన చాట్‌లు", rename: "చాట్ పేరు మార్చండి", save: "సేవ్", cancel: "రద్దు", deleteChat: "చాట్ తొలగించండి", deleteAll: "అన్ని చాట్‌లను తొలగించండి", confirmDeleteChat: "ఈ సేవ్ చేసిన చాట్ మరియు సందేశాలను తొలగించాలా?", confirmDeleteAll: "మీ సేవ్ చేసిన అన్ని చాట్‌లు తొలగిపోతాయి. తిరిగి పొందలేరు.", contextLabel: "AI చిత్ర విశ్లేషణ · నిర్ధారిత నిర్ధారణ కాదు", newUnstored: "కొత్త సంభాషణ · సందేశం పంపేవరకు సేవ్ కాదు", savedInAccount: "మీ ధృవీకరించిన ఖాతాలో సేవ్ అయింది", saveError: "ఈ సందేశాన్ని సురక్షితంగా సేవ్ చేయలేకపోయాం. మళ్లీ ప్రయత్నించండి.", historyError: "సేవ్ చేసిన చాట్‌లు ప్రస్తుతం అందుబాటులో లేవు.", explainShort: "ఈ ఫలితాన్ని సులభంగా, క్లుప్తంగా వివరించండి.", summary: "విశ్లేషణను కొన్ని చిన్న అంశాల్లో చెప్పండి.", nextSteps: "నేను ఇప్పుడు ఏమి చేయాలి?", inputVaries: "మైక్ గుర్తింపు బ్రౌజర్ భాషా మద్దతుపై ఆధారపడి ఉంటుంది; పని చేయకపోతే టైప్ చేయండి.", outputReady: "ఈ పరికరంలో సరిపడే వాయిస్ ఉంది.", outputUnavailable: "ఈ భాషకు వాయిస్ లేదు. సమాధానం చదవండి లేదా మద్దతున్న భాష ఎంచుకోండి." },
  hr: { newChat: "Novi razgovor", history: "Spremljeni razgovori", rename: "Preimenuj razgovor", save: "Spremi", cancel: "Odustani", deleteChat: "Izbriši razgovor", deleteAll: "Izbriši sve razgovore", confirmDeleteChat: "Izbrisati ovaj razgovor i poruke?", confirmDeleteAll: "Izbrisati sve spremljene razgovore? Radnja se ne može poništiti.", contextLabel: "AI analiza slike · nije potvrđena dijagnoza", newUnstored: "Novi razgovor · nije spremljen dok ne pošaljete poruku", savedInAccount: "Spremljeno na vašem potvrđenom računu", saveError: "Poruku nije moguće sigurno spremiti.", historyError: "Spremljeni razgovori trenutačno nisu dostupni.", explainShort: "Objasni rezultat jednostavno i ukratko.", summary: "Sažmi analizu u nekoliko kratkih točaka.", nextSteps: "Što trebam učiniti sljedeće?", inputVaries: "Prepoznavanje govora ovisi o podršci preglednika; ako ne radi, upišite pitanje.", outputReady: "Na ovom je uređaju dostupan odgovarajući glas.", outputUnavailable: "Glas za ovaj jezik nije instaliran. Pročitajte odgovor ili odaberite drugi jezik." },
  fr: { newChat: "Nouvelle discussion", history: "Discussions enregistrées", rename: "Renommer", save: "Enregistrer", cancel: "Annuler", deleteChat: "Supprimer", deleteAll: "Tout supprimer", confirmDeleteChat: "Supprimer cette discussion et ses messages ?", confirmDeleteAll: "Supprimer toutes vos discussions enregistrées ? Cette action est irréversible.", contextLabel: "Analyse d’image IA · diagnostic non confirmé", newUnstored: "Nouvelle discussion · enregistrée après l’envoi d’un message", savedInAccount: "Enregistrée dans votre compte vérifié", saveError: "Impossible d’enregistrer ce message en toute sécurité.", historyError: "Historique indisponible pour le moment.", explainShort: "Expliquez simplement et brièvement ce résultat.", summary: "Résumez l’analyse en quelques points.", nextSteps: "Que dois-je faire ensuite ?", inputVaries: "La reconnaissance vocale dépend du navigateur ; si elle échoue, écrivez votre question.", outputReady: "Une voix correspondante est disponible sur cet appareil.", outputUnavailable: "Aucune voix installée pour cette langue. Lisez le texte ou choisissez une autre langue." },
  de: { newChat: "Neuer Chat", history: "Gespeicherte Chats", rename: "Chat umbenennen", save: "Speichern", cancel: "Abbrechen", deleteChat: "Chat löschen", deleteAll: "Alle Chats löschen", confirmDeleteChat: "Diesen Chat und seine Nachrichten löschen?", confirmDeleteAll: "Alle gespeicherten Chats löschen? Das kann nicht rückgängig gemacht werden.", contextLabel: "KI-Bildanalyse · keine bestätigte Diagnose", newUnstored: "Neuer Chat · wird erst nach dem Senden gespeichert", savedInAccount: "In Ihrem bestätigten Konto gespeichert", saveError: "Nachricht konnte nicht sicher gespeichert werden.", historyError: "Gespeicherte Chats sind derzeit nicht verfügbar.", explainShort: "Erklären Sie das Ergebnis kurz und einfach.", summary: "Fassen Sie die Analyse in wenigen Punkten zusammen.", nextSteps: "Was sollte ich als Nächstes tun?", inputVaries: "Spracherkennung hängt vom Browser ab. Falls sie nicht funktioniert, tippen Sie Ihre Frage.", outputReady: "Eine passende Stimme ist auf diesem Gerät verfügbar.", outputUnavailable: "Keine Stimme für diese Sprache installiert. Lesen Sie die Antwort oder wählen Sie eine andere Sprache." },
  it: { newChat: "Nuova chat", history: "Chat salvate", rename: "Rinomina", save: "Salva", cancel: "Annulla", deleteChat: "Elimina chat", deleteAll: "Elimina tutte le chat", confirmDeleteChat: "Eliminare questa chat e i messaggi?", confirmDeleteAll: "Eliminare tutte le chat salvate? Non si può annullare.", contextLabel: "Analisi immagine IA · diagnosi non confermata", newUnstored: "Nuova chat · si salva dopo l’invio del messaggio", savedInAccount: "Salvata nel tuo account verificato", saveError: "Impossibile salvare il messaggio in modo sicuro.", historyError: "Cronologia non disponibile al momento.", explainShort: "Spiega questo risultato in modo semplice e breve.", summary: "Riassumi l’analisi in pochi punti.", nextSteps: "Cosa dovrei fare adesso?", inputVaries: "Il riconoscimento vocale dipende dal browser; se non funziona, scrivi la domanda.", outputReady: "Una voce adatta è disponibile su questo dispositivo.", outputUnavailable: "Nessuna voce installata per questa lingua. Leggi il testo o scegli un’altra lingua." },
  es: { newChat: "Nuevo chat", history: "Chats guardados", rename: "Cambiar nombre", save: "Guardar", cancel: "Cancelar", deleteChat: "Eliminar chat", deleteAll: "Eliminar todos los chats", confirmDeleteChat: "¿Eliminar este chat y sus mensajes?", confirmDeleteAll: "¿Eliminar todos tus chats guardados? No se puede deshacer.", contextLabel: "Análisis de imagen con IA · diagnóstico no confirmado", newUnstored: "Nuevo chat · se guarda al enviar un mensaje", savedInAccount: "Guardado en tu cuenta verificada", saveError: "No se pudo guardar el mensaje de forma segura.", historyError: "El historial no está disponible ahora.", explainShort: "Explica este resultado de forma sencilla y breve.", summary: "Resume el análisis en unos pocos puntos.", nextSteps: "¿Qué debería hacer ahora?", inputVaries: "El reconocimiento de voz depende del navegador; si falla, escribe tu pregunta.", outputReady: "Hay una voz adecuada en este dispositivo.", outputUnavailable: "No hay una voz instalada para este idioma. Lee el texto o elige otro idioma." },
};

const LANGUAGE_KEY = "crop-assistant-language-v1";
const AUTO_SPEAK_KEY = "crop-assistant-auto-speak-v1";

export default function FarmerChatWidget() {
  const appSettings = useFarmerSettings();
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [voiceStatus, setVoiceStatus] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  const [language, setLanguage] = useState(() => {
    const stored = localStorage.getItem(LANGUAGE_KEY);
    if (CHAT_LANGUAGES.some((item) => item.code === stored)) return stored!;
    return CHAT_LANGUAGES.some((item) => item.code === appSettings.language) ? appSettings.language : "en";
  });
  const [autoSpeak, setAutoSpeak] = useState(localStorage.getItem(AUTO_SPEAK_KEY) === "true");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [speechPaused, setSpeechPaused] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const replyTextRef = useRef("");
  const { sendMessage, isLoading } = useAIChat();
  const { startListening, stopListening, transcript, interimTranscript, isListening, isSupported, error: speechError, setLanguage: setRecognitionLanguage } = useSpeechRecognition();
  const activeLanguage = CHAT_LANGUAGES.find((item) => item.code === language) ?? CHAT_LANGUAGES[0];
  const copy = CHAT_COPY[language] ?? CHAT_COPY_EXTRA[language] ?? CHAT_COPY.en;
  const actions = CHAT_ACTIONS[language] ?? CHAT_ACTIONS.en;
  const matchingVoices = useMemo(() => voices.filter((voice) => voice.lang.toLowerCase().startsWith(`${language}-`) || voice.lang.toLowerCase() === language), [voices, language]);

  useEffect(() => {
    const selected = CHAT_LANGUAGES.find((item) => item.code === language) ?? CHAT_LANGUAGES[0];
    setRecognitionLanguage(selected.locale);
    localStorage.setItem(LANGUAGE_KEY, selected.code);
  }, [language, setRecognitionLanguage]);
  useEffect(() => {
    if (CHAT_LANGUAGES.some((item) => item.code === appSettings.language)) setLanguage(appSettings.language);
  }, [appSettings.language]);
  useEffect(() => { localStorage.setItem(AUTO_SPEAK_KEY, String(autoSpeak)); }, [autoSpeak]);
  useEffect(() => {
    if (!auth.user?.id || !auth.verified) return;
    let cancelled = false;
    setMessages([]); setConversations([]); setActiveConversationId(null); setHistoryLoading(true);
    void listMyConversations(auth.user.id).then((items) => { if (!cancelled) setConversations(items); })
      .catch(() => { if (!cancelled) setError(actions.historyError); })
      .finally(() => { if (!cancelled) setHistoryLoading(false); });
    return () => { cancelled = true; };
  }, [auth.user?.id, auth.verified]);
  useEffect(() => {
    const openAssistant = (event: Event) => {
      setOpen(true);
      const detail = (event as CustomEvent<{ analysis?: string; cropName?: string; language?: string }>).detail;
      if (detail?.analysis) void startDiseaseConversation(detail);
    };
    window.addEventListener("crop:open-assistant", openAssistant);
    return () => window.removeEventListener("crop:open-assistant", openAssistant);
  }, [auth.user?.id, auth.verified, language]);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync); window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const update = () => setVoices(window.speechSynthesis.getVoices());
    update(); window.speechSynthesis.addEventListener("voiceschanged", update);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", update);
  }, []);
  useEffect(() => () => {
    audioRef.current?.pause();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
  }, []);
  useEffect(() => {
    if (transcript) setDraft((current) => current === transcript ? current : transcript);
  }, [transcript]);
  useEffect(() => {
    if (speechError) setVoiceStatus(speechError === "language-not-supported" ? copy.unsupportedMic : `${copy.micError} (${speechError})`);
  }, [speechError, language]);

  const speak = useCallback(async (text: string, messageId: string) => {
    window.speechSynthesis?.cancel();
    audioRef.current?.pause();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioRef.current = null;
    audioUrlRef.current = null;
    setSpeechPaused(false);
    setSpeakingId(null);

    // Some phones label an English voice as Telugu. For non-English playback,
    // use the selected language on the server and never silently fall back to English.
    if (language !== "en") {
      setVoiceStatus("");
      try {
        const { data, error } = await supabase.functions.invoke("text-to-speech", {
          body: { text: text.slice(0, 1000), language },
        });
        if (error || !(data instanceof Blob) || !data.type.startsWith("audio/")) {
          setVoiceStatus(copy.noVoice);
          return;
        }
        const audioUrl = URL.createObjectURL(data);
        const audio = new Audio(audioUrl);
        audioRef.current = audio;
        audioUrlRef.current = audioUrl;
        audio.onplay = () => { setSpeakingId(messageId); setVoiceStatus(""); };
        audio.onended = () => {
          setSpeakingId(null); setSpeechPaused(false);
          URL.revokeObjectURL(audioUrl); audioUrlRef.current = null;
        };
        audio.onerror = () => {
          setSpeakingId(null); setVoiceStatus(copy.noVoice);
          URL.revokeObjectURL(audioUrl); audioUrlRef.current = null;
        };
        await audio.play();
      } catch {
        setSpeakingId(null);
        setVoiceStatus(copy.noVoice);
      }
      return;
    }

    if (!("speechSynthesis" in window)) { setVoiceStatus(copy.noVoice); return; }
    const matching = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().split("-")[0] === language);
    if (!matching.length) { setVoiceStatus(copy.noVoice); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = matching.find((voice) => voice.lang.toLowerCase() === activeLanguage.locale.toLowerCase()) ?? matching[0];
    utterance.lang = utterance.voice.lang;
    utterance.rate = 0.92;
    utterance.onstart = () => { setSpeakingId(messageId); setVoiceStatus(""); };
    utterance.onend = () => { setSpeakingId(null); setSpeechPaused(false); };
    utterance.onerror = () => { setSpeakingId(null); setSpeechPaused(false); setVoiceStatus(copy.noVoice); };
    window.speechSynthesis.speak(utterance);
  }, [activeLanguage.locale, copy.noVoice, language]);

  const refreshConversations = async () => {
    if (!auth.user?.id) return;
    setConversations(await listMyConversations(auth.user.id));
  };

  const startDiseaseConversation = async (detail: { analysis?: string; cropName?: string; language?: string }) => {
    if (!auth.user?.id || !auth.verified || !detail.analysis) { setError(copy.configError); return; }
    try {
      const selected = CHAT_LANGUAGES.some((item) => item.code === detail.language) ? detail.language! : language;
      setLanguage(selected);
      const title = detail.cropName?.trim() ? `Disease follow-up · ${detail.cropName.trim()}` : "Disease analysis follow-up";
      const conversation = await createConversation(auth.user.id, title);
      const contextText = `AI image analysis context${detail.cropName?.trim() ? ` for the farmer-provided crop name: ${detail.cropName.trim()}` : ""}. This is AI-generated guidance, not a confirmed diagnosis. The app does not store the uploaded image. It is sent to the configured image-analysis provider for inference; provider handling follows that provider's terms.\n\n${detail.analysis.slice(0, 9000)}`;
      await saveChatMessage({ conversationId: conversation.id, role: "assistant", content: contextText, isContext: true });
      setConversations((current) => [conversation, ...current.filter((item) => item.id !== conversation.id)]);
      setActiveConversationId(conversation.id);
      setMessages([{ id: crypto.randomUUID(), role: "assistant", content: contextText, is_context: true }]);
      setDraft(""); setError(null); setHistoryOpen(false); setVoiceStatus("");
    } catch {
      setError(actions.historyError);
    }
  };

  const submitQuestion = async (content: string) => {
    const question = content.trim();
    if (!question || isLoading) return;
    if (!auth.user?.id || !auth.verified) { setError(copy.configError); return; }
    if (!navigator.onLine) { setError(copy.needInternet); return; }

    setError(null); setVoiceStatus(""); replyTextRef.current = "";
    let conversationId = activeConversationId;
    let nextConversation: ChatConversation | null = null;
    let historySaveFailed = false;
    if (!conversationId) {
      try {
        nextConversation = await createConversation(auth.user.id, question.slice(0, 72));
        conversationId = nextConversation.id;
        setConversations((current) => [nextConversation!, ...current]);
        setActiveConversationId(conversationId);
      } catch { historySaveFailed = true; }
    }

    if (conversationId) {
      try { await saveChatMessage({ conversationId, role: "user", content: question }); }
      catch { historySaveFailed = true; }
    }
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", content: question };
    const assistantId = crypto.randomUUID();
    const history = [...messages, userMessage];
    setMessages([...history, { id: assistantId, role: "assistant", content: "" }]);
    setDraft("");

    try {
      await sendMessage({
        messages: [
          ...history.filter((item) => item.is_context).map((item) => ({ role: "user" as const, content: `Saved AI-generated crop image analysis context (not a confirmed diagnosis):\n${item.content}` })),
          ...history.filter((item) => !item.is_context).slice(-23).map(({ role, content: message }) => ({ role, content: message })),
        ], language,
        onDelta: (chunk) => {
          replyTextRef.current += chunk;
          setMessages((current) => current.map((item) => item.id === assistantId ? { ...item, content: item.content + chunk } : item));
          requestAnimationFrame(() => { if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight; });
        },
        onDone: () => {
          const answer = replyTextRef.current.trim();
          if (answer) {
            if (conversationId && !historySaveFailed) {
              void saveChatMessage({ conversationId, role: "assistant", content: answer })
                .then(refreshConversations).catch(() => setError(actions.saveError));
            } else {
              setError(actions.saveError);
            }
            if (autoSpeak) speak(answer, assistantId);
          }
        },
      });
    } catch (caught) {
      setMessages((current) => current.filter((item) => item.id !== assistantId));
      setDraft(question);
      const reason = caught instanceof Error ? caught.message : "";
      setError(reason === "offline" || /failed to fetch|network/i.test(reason) ? copy.needInternet : reason === "session-expired" ? "Your sign-in expired. Sign in again to continue." : reason === "not-configured" ? (copy.configError ?? CHAT_COPY.en.configError) : (reason || copy.needInternet));
    }
  };

  const submit = (event: FormEvent) => { event.preventDefault(); void submitQuestion(draft); };

  const toggleListening = () => {
    if (!isSupported) { setVoiceStatus(copy.unsupportedMic); return; }
    setError(null); setVoiceStatus("");
    if (isListening) stopListening(); else startListening();
  };
  const handleInputKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); }
  };
  const startNewChat = () => { window.speechSynthesis?.cancel(); audioRef.current?.pause(); if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current); audioRef.current = null; audioUrlRef.current = null; setSpeakingId(null); setSpeechPaused(false); setActiveConversationId(null); setMessages([]); setDraft(""); setError(null); setVoiceStatus(""); setHistoryOpen(false); };
  const selectConversation = async (conversationId: string) => {
    setHistoryLoading(true); setError(null);
    try {
      const saved = await loadConversationMessages(conversationId);
      setMessages(saved.map((message) => ({ id: message.id, role: message.role as ChatMessage["role"], content: message.content, is_context: message.is_context, is_voice: message.is_voice ?? false })));
      setActiveConversationId(conversationId); setHistoryOpen(false); setDraft("");
    } catch { setError(actions.historyError); }
    finally { setHistoryLoading(false); }
  };
  const saveRename = async () => {
    if (!auth.user?.id || !renameId || !renameDraft.trim()) return;
    try { await renameConversation(auth.user.id, renameId, renameDraft); await refreshConversations(); setRenameId(null); setRenameDraft(""); }
    catch { setError(actions.historyError); }
  };
  const removeConversation = async (conversationId: string) => {
    if (!auth.user?.id || !window.confirm(actions.confirmDeleteChat)) return;
    try {
      await deleteConversation(auth.user.id, conversationId);
      setConversations((current) => current.filter((item) => item.id !== conversationId));
      if (activeConversationId === conversationId) startNewChat();
    } catch { setError(actions.historyError); }
  };
  const removeAllConversations = async () => {
    if (!auth.user?.id || !window.confirm(actions.confirmDeleteAll)) return;
    try { await deleteMyConversations(auth.user.id); setConversations([]); startNewChat(); }
    catch { setError(actions.historyError); }
  };
  const toggleSpeech = (message: ChatMessage) => {
    if (speakingId === message.id) { window.speechSynthesis?.cancel(); audioRef.current?.pause(); setSpeakingId(null); setSpeechPaused(false); }
    else void speak(message.content, message.id);
  };
  const togglePauseSpeech = () => {
    if (audioRef.current) {
      if (audioRef.current.paused) { void audioRef.current.play(); setSpeechPaused(false); }
      else { audioRef.current.pause(); setSpeechPaused(true); }
      return;
    }
    if (!("speechSynthesis" in window)) return;
    if (window.speechSynthesis.paused) { window.speechSynthesis.resume(); setSpeechPaused(false); }
    else { window.speechSynthesis.pause(); setSpeechPaused(true); }
  };

  const sendQuickPrompt = (prompt: string) => { setDraft(prompt); void submitQuestion(prompt); };

  return (
    <div className="fixed bottom-5 right-4 z-50 font-sans sm:right-5">
      {open && (
        <section aria-label={copy.assistant} className="mb-3 flex h-[min(620px,calc(100dvh-105px))] w-[min(420px,calc(100vw-32px))] flex-col overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-2xl">
          <header className="flex items-center justify-between gap-2 bg-emerald-800 px-3 py-3 text-white sm:px-4">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15"><Bot className="h-5 w-5" /></span>
              <div className="min-w-0"><p className="truncate font-semibold">{copy.assistant}</p><p className="truncate text-xs text-emerald-100">{copy.ask}</p></div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button type="button" aria-label={actions.newChat} title={actions.newChat} onClick={startNewChat} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/15"><Plus className="h-4 w-4" /></button>
              <button type="button" aria-label={actions.history} title={actions.history} onClick={() => setHistoryOpen((value) => !value)} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/15"><MessageCircle className="h-4 w-4" /></button>
              <button type="button" aria-label={copy.close} onClick={() => setOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/15"><X className="h-4 w-4" /></button>
            </div>
          </header>

          <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
            <Languages className="h-4 w-4 shrink-0 text-emerald-800" />
            <label className="sr-only" htmlFor="chat-language">{copy.language}</label>
            <select id="chat-language" aria-label={copy.language} value={language} onChange={(event) => setLanguage(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2 text-sm text-slate-800">
              {CHAT_LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.native} · {item.label}</option>)}
            </select>
            <label className="flex min-h-11 max-w-[125px] items-center gap-2 text-xs leading-4 text-slate-700"><input type="checkbox" checked={autoSpeak} onChange={(event) => setAutoSpeak(event.target.checked)} />{copy.auto}</label>
          </div>
          {language === "en" && <div className="border-b border-slate-200 bg-white px-3 py-1 text-[11px] leading-4 text-slate-600" role="status">{matchingVoices.length ? actions.outputReady : actions.outputUnavailable} {actions.inputVaries}</div>}
          <div className={`flex items-center gap-2 px-3 py-2 text-xs ${online ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-950"}`} role="status">
            <span className={`h-2 w-2 shrink-0 rounded-full ${online ? "bg-emerald-600" : "bg-amber-600"}`} />{online ? copy.online : copy.offline} · {actions.savedInAccount}
          </div>

          {historyOpen && <div className="max-h-48 overflow-y-auto border-b bg-white p-2" aria-label={actions.history}>
            <div className="mb-2 flex items-center justify-between gap-2"><strong className="text-sm">{actions.history}</strong><button type="button" onClick={() => void removeAllConversations()} className="min-h-10 rounded-lg px-2 text-xs text-red-800 underline">{actions.deleteAll}</button></div>
            {historyLoading && <p className="p-2 text-xs">Loading saved chats…</p>}
            {!historyLoading && conversations.length === 0 && <p className="p-2 text-xs text-slate-600">No saved chats yet.</p>}
            {conversations.map((conversation) => <div key={conversation.id} className="flex items-center gap-1 border-t py-1">
              {renameId === conversation.id ? <><input aria-label={actions.rename} value={renameDraft} onChange={(event) => setRenameDraft(event.target.value)} className="min-h-10 min-w-0 flex-1 rounded border px-2 text-sm" maxLength={80}/><button type="button" aria-label={actions.save} onClick={() => void saveRename()} className="min-h-10 min-w-10 rounded text-emerald-800"><Check className="mx-auto h-4 w-4"/></button><button type="button" aria-label={actions.cancel} onClick={() => setRenameId(null)} className="min-h-10 min-w-10 rounded"><X className="mx-auto h-4 w-4"/></button></> : <><button type="button" onClick={() => void selectConversation(conversation.id)} className="min-h-10 min-w-0 flex-1 truncate rounded px-2 text-left text-sm hover:bg-emerald-50">{conversation.title}</button><button type="button" aria-label={actions.rename} onClick={() => { setRenameId(conversation.id); setRenameDraft(conversation.title); }} className="min-h-10 min-w-10 rounded text-slate-600"><Pencil className="mx-auto h-4 w-4"/></button><button type="button" aria-label={actions.deleteChat} onClick={() => void removeConversation(conversation.id)} className="min-h-10 min-w-10 rounded text-red-700"><Trash2 className="mx-auto h-4 w-4"/></button></>}
            </div>)}
          </div>}
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-[#f7faf6] p-3 sm:p-4" aria-live="polite">
            {messages.length === 0 && <div className="rounded-2xl rounded-tl-md bg-white p-3 text-sm leading-6 text-slate-700 shadow-sm">{copy.ask}</div>}
            {messages.map((message) => (
              <div key={message.id} className={`max-w-[92%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm leading-6 ${message.role === "user" ? "ml-auto rounded-tr-md bg-emerald-700 text-white" : "rounded-tl-md bg-white text-slate-700 shadow-sm"}`}>
                {message.is_context && <p className="mb-1 text-xs font-semibold text-amber-800">{actions.contextLabel}</p>}
                {message.content || (isLoading && message.role === "assistant" ? "…" : "")}
                {message.role === "assistant" && message.content && <div className="mt-1 flex flex-wrap items-center gap-1 border-t border-slate-100 pt-1"><button type="button" onClick={() => toggleSpeech(message)} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-50" aria-label={speakingId === message.id ? copy.stop : copy.play}>{speakingId === message.id ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{speakingId === message.id ? copy.stop : copy.play}</button>{speakingId === message.id && <button type="button" onClick={togglePauseSpeech} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-50" aria-label={speechPaused ? "Resume speech" : "Pause speech"}>{speechPaused ? <Play className="h-3.5 w-3.5"/> : <Pause className="h-3.5 w-3.5"/>}{speechPaused ? "Resume" : "Pause"}</button>}<Volume2 className="h-4 w-4 text-slate-400" /></div>}
              </div>
            ))}
            {messages.some((message) => message.is_context) && <div className="flex flex-wrap gap-2">{[actions.explainShort, actions.summary, actions.nextSteps].map((prompt) => <button key={prompt} type="button" disabled={isLoading} onClick={() => sendQuickPrompt(prompt)} className="min-h-10 rounded-full border border-emerald-200 bg-white px-3 text-xs font-medium text-emerald-900 hover:bg-emerald-50">{prompt}</button>)}<button type="button" onClick={startNewChat} className="min-h-10 rounded-full border px-3 text-xs">{actions.newChat}</button></div>}
            {isListening && <p className="rounded-xl bg-white p-2 text-sm text-emerald-900" role="status">{copy.listening}{interimTranscript ? ` ${interimTranscript}` : ""}</p>}
            {error && <p role="alert" className="rounded-xl bg-red-50 p-2 text-sm text-red-800">{error}</p>}
            {voiceStatus && <p role="status" className="rounded-xl bg-amber-50 p-2 text-sm text-amber-950">{voiceStatus}</p>}
          </div>

          <form onSubmit={submit} className="border-t border-slate-200 bg-white p-2 sm:p-3">
            <div className="flex items-end gap-2">
              <textarea rows={2} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={handleInputKey} placeholder={copy.placeholder} aria-label={copy.placeholder} className="min-h-11 min-w-0 flex-1 resize-none rounded-2xl bg-slate-100 px-3 py-3 text-base leading-5 text-slate-900 outline-none ring-emerald-600 placeholder:text-slate-500 focus:ring-2" />
              <button type="button" onClick={toggleListening} aria-pressed={isListening} aria-label={isListening ? copy.stopMic : copy.mic} title={isListening ? copy.stopMic : copy.mic} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition ${isListening ? "border-red-300 bg-red-100 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"}`}>
                {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>
              <button type="submit" disabled={!draft.trim() || isLoading || !online} aria-label={copy.send} title={copy.send} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"><Send className="h-4 w-4" /></button>
            </div>
            <p className="mt-1 flex items-center gap-1 px-1 text-[11px] text-slate-500"><CircleHelp className="h-3 w-3 shrink-0" />{isSupported ? actions.inputVaries : copy.unsupportedMic}</p>
          </form>
        </section>
      )}
      <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? copy.close : copy.open} className="ml-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-700 text-white shadow-xl transition hover:scale-105 hover:bg-emerald-800">
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </button>
    </div>
  );
}

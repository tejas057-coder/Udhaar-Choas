/**
 * Natural-language parser for Hindi, English, and Hinglish udhaar/payment voice commands.
 * Extracts:
 * - type ('udhaar' | 'payment')
 * - amount (numeric, shorthand, Devanagari digits, and spoken Hindi/English numbers)
 * - matchedCustomer / candidateCustomers (fuzzy + partial matching against MongoDB customers)
 * - customerName (clean fallback name with command words strictly excluded)
 * - note (meaningful description extracted separately, e.g. "Birthday", "Milk & bread")
 * - issues, hasMultipleMatches, isLikelyInvalid, confidence
 */

const STRONG_PAYMENT_KEYWORDS = [
  'payment', 'paid', 'pay', 'jama', 'received', 'receive', 'vasool', 'vasuli',
  'collected', 'collect', 'settled', 'settle', 'bhara', 'bhare', 'bhar diya',
  'paytm', 'gpay', 'phonepe', 'upi',
  'पेमेंट', 'भुगतान', 'जमा', 'वसूली', 'प्राप्त', 'भरा', 'मिले', 'मिला',
];

const WEAK_PAYMENT_KEYWORDS = [
  'diya', 'diye', 'de diya', 'return', 'returned', 'wapas', 'got', 'clear', 'cleared',
  'दिया', 'दिए', 'वापस',
];

const STRONG_UDHAAR_KEYWORDS = [
  'udhaar', 'udhar', 'credit', 'baaki', 'baki', 'khata', 'borrow', 'borrowed', 'due', 'debit',
  'उधार', 'उधारी', 'बाकी', 'खाता', 'खाते',
];

const WEAK_UDHAAR_KEYWORDS = [
  'likho', 'likh do', 'add karo', 'add', 'plus', 'took', 'liya', 'liye', 'bill', 'entry',
  'लिखो', 'जोड़ो', 'लिया', 'लिए',
];

// Words that are NEVER part of a customer name
const COMMAND_AND_STOP_WORDS = new Set([
  // English command & ledger words
  'add', 'added', 'make', 'create', 'record', 'save', 'enter', 'entry', 'put', 'log',
  'write', 'note', 'mark', 'give', 'given', 'update', 'new', 'please', 'pls', 'kindly',
  'due', 'dues', 'udhaar', 'udhar', 'credit', 'debit', 'balance', 'pending', 'bill',
  'payment', 'payments', 'paid', 'pay', 'paying', 'received', 'receive', 'got', 'collect',
  'collected', 'settle', 'settled', 'clear', 'cleared', 'return', 'returned', 'cash',
  'upi', 'gpay', 'phonepe', 'paytm', 'online', 'amount', 'total', 'money', 'account',
  'customer', 'user', 'name', 'plus', 'minus', 'took', 'taken', 'borrowed', 'borrow',
  // Currency & number connector words
  'rupee', 'rupees', 'rupaye', 'rupay', 'rupaya', 'rupaiye', 'rs', 'inr', 'bucks', 'only',
  'hundred', 'thousand', 'lakh', 'lac', 'crore', 'sau', 'so', 'hazaar', 'hazar',
  'saade', 'sade', 'dedh', 'dhai',
  // English prepositions & fillers
  'on', 'in', 'at', 'of', 'to', 'for', 'from', 'by', 'with', 'about', 'against', 'into',
  'the', 'a', 'an', 'this', 'that', 'his', 'her', 'their', 'my', 'our', 'is', 'are', 'was',
  'as', 'and', 'or', 'be', 'been', 'worth', 'reason', 'item', 'items', 'description',
  // Hinglish command, postpositions & fillers
  'ke', 'ka', 'ki', 'ko', 'ne', 'se', 'par', 'pe', 'mein', 'me', 'naam', 'khata', 'khate',
  'baaki', 'baki', 'jama', 'vasool', 'vasuli', 'wapas', 'bhara', 'bhare', 'diya', 'diye',
  'de', 'dena', 'dijiye', 'liya', 'liye', 'le', 'lena', 'karo', 'kardo', 'kar', 'do',
  'likho', 'likh', 'daalo', 'dalo', 'jodo', 'jod', 'kiya', 'kiye', 'hai', 'hain', 'tha',
  'thi', 'ji', 'bhai', 'sir', 'madam', 'didi', 'bhaiya', 'aunty', 'uncle',
  // Devanagari
  'के', 'का', 'की', 'को', 'ने', 'से', 'पर', 'में', 'नाम', 'रुपये', 'रुपए', 'रुपया',
  'उधार', 'उधारी', 'बाकी', 'खाता', 'खाते', 'लिखो', 'जोड़ो', 'करो', 'कर', 'दो', 'डालो',
  'पेमेंट', 'भुगतान', 'जमा', 'दिया', 'दिए', 'किया', 'जी', 'भाई', 'है', 'वापस', 'लिया',
  'लिए', 'सौ', 'हजार', 'हज़ार', 'लाख', 'डेढ़', 'ढाई', 'साढ़े', 'वसूली', 'प्राप्त', 'भरा',
]);

// Common description/reason words that should go into Note, NEVER into Customer Name
const DESCRIPTION_HINTS = new Set([
  'birthday', 'bday', 'cake', 'party', 'gift', 'celebration', 'dinner', 'lunch', 'breakfast',
  'food', 'snacks', 'snack', 'tea', 'chai', 'coffee', 'milk', 'doodh', 'bread', 'butter',
  'paneer', 'ghee', 'oil', 'atta', 'rice', 'chawal', 'dal', 'sugar', 'cheeni', 'salt',
  'ration', 'kirana', 'grocery', 'groceries', 'vegetables', 'veggies', 'sabzi', 'fruits',
  'biscuit', 'biscuits', 'chocolate', 'drinks', 'cold', 'water', 'recharge', 'rent',
  'medicine', 'medicines', 'dawai', 'petrol', 'fuel', 'transport', 'delivery', 'soap',
  'shampoo', 'detergent', 'spices', 'masala', 'maggi', 'noodles', 'eggs', 'egg', 'chips',
  'sweets', 'mithai', 'order', 'shopping', 'purchase', 'monthly', 'weekly', 'advance',
  'trip', 'travel', 'ticket', 'fare', 'fee', 'fees', 'repair', 'service', 'work', 'event',
  'wedding', 'shadi', 'festival', 'diwali', 'holi', 'coffee', 'juice', 'pizza', 'burger',
]);

const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6,
  saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, terah: 13,
  chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19,
  bees: 20, pachees: 25, pachchis: 25, tees: 30, chaalis: 40, chalis: 40,
  pachaas: 50, pachas: 50, saath: 60, sath: 60, sattar: 70, assi: 80, nabbe: 90,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6,
  'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'पंद्रह': 15, 'बीस': 20, 'पच्चीस': 25,
  'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60, 'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90,
};

const SCALE_WORDS = {
  hundred: 100, sau: 100, so: 100, 'सौ': 100,
  thousand: 1000, hazaar: 1000, hazar: 1000, 'हजार': 1000, 'हज़ार': 1000,
  lakh: 100000, lac: 100000, 'लाख': 100000,
};

const DEVANAGARI_MAP = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'w',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f', 'ज़': 'z',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  '्': '', 'ं': 'n', 'ँ': 'n', 'ः': 'h',
};

function hasDevanagari(str) {
  return /[\u0900-\u097F]/.test(str);
}

function transliterateDevanagari(str) {
  if (!hasDevanagari(str)) return str;
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (DEVANAGARI_MAP[ch] !== undefined) {
      out += DEVANAGARI_MAP[ch];
      const isConsonant = ch >= 'क' && ch <= 'ह';
      const next = str[i + 1];
      const nextIsConsonant = next && next >= 'क' && next <= 'ह';
      if (isConsonant && nextIsConsonant) out += 'a';
    } else {
      out += ch;
    }
  }
  return out;
}

function normalizeForMatch(str) {
  return transliterateDevanagari(String(str || ''))
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesKeyword(lower, keyword) {
  if (/^[a-z\s]+$/.test(keyword)) {
    return new RegExp(`\\b${escapeRegex(keyword)}\\b`, 'i').test(lower);
  }
  return lower.includes(keyword);
}

function normalizeDevanagariDigits(text) {
  const map = {
    '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
    '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  };
  return text.replace(/[०-९]/g, (ch) => map[ch] || ch);
}

function titleCase(str) {
  return String(str || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  return (maxLen - levenshtein(a, b)) / maxLen;
}

function isStopOrNumberToken(token) {
  const low = token.toLowerCase();
  return (
    !token ||
    /^\d+(?:,\d+)*(?:\.\d+)?k?$/i.test(token) ||
    COMMAND_AND_STOP_WORDS.has(low) ||
    NUMBER_WORDS[low] !== undefined ||
    SCALE_WORDS[low] !== undefined
  );
}

function extractSpokenAmount(text) {
  const lower = text.toLowerCase();

  const specialPhrases = [
    [/(?:dedh|डेढ़)\s*(?:hazaar|hazar|thousand|हजार|हज़ार)/i, 1500],
    [/(?:dhai|ढाई)\s*(?:hazaar|hazar|thousand|हजार|हज़ार)/i, 2500],
    [/(?:dedh|डेढ़)\s*(?:sau|so|hundred|सौ)/i, 150],
    [/(?:dhai|ढाई)\s*(?:sau|so|hundred|सौ)/i, 250],
    [/(?:saade|sade|साढ़े)\s*(?:ek|one|एक)\s*(?:hazaar|hazar|thousand|हजार|हज़ार)/i, 1500],
    [/(?:saade|sade|साढ़े)\s*(?:do|two|दो)\s*(?:hazaar|hazar|thousand|हजार|हज़ार)/i, 2500],
    [/(?:saade|sade|साढ़े)\s*(?:teen|three|तीन)\s*(?:hazaar|hazar|thousand|हजार|हज़ार)/i, 3500],
    [/(?:saade|sade|साढ़े)\s*(?:char|chaar|four|चार)\s*(?:hazaar|hazar|thousand|हजार|हज़ार)/i, 4500],
    [/(?:saade|sade|साढ़े)\s*(?:paanch|panch|five|पांच|पाँच)\s*(?:hazaar|hazar|thousand|हजार|हज़ार)/i, 5500],
    [/(?:saade|sade|साढ़े)\s*(?:ek|one|एक)\s*(?:sau|so|hundred|सौ)/i, 150],
    [/(?:saade|sade|साढ़े)\s*(?:do|two|दो)\s*(?:sau|so|hundred|सौ)/i, 250],
    [/(?:saade|sade|साढ़े)\s*(?:teen|three|तीन)\s*(?:sau|so|hundred|सौ)/i, 350],
    [/(?:saade|sade|साढ़े)\s*(?:char|chaar|four|चार)\s*(?:sau|so|hundred|सौ)/i, 450],
    [/(?:saade|sade|साढ़े)\s*(?:paanch|panch|five|पांच|पाँच)\s*(?:sau|so|hundred|सौ)/i, 550],
  ];
  for (const [regex, val] of specialPhrases) {
    if (regex.test(lower)) return val;
  }

  const tokens = lower.replace(/[₹.,!?;:"'()]/g, ' ').split(/\s+/).filter(Boolean);
  let total = 0;
  let current = 0;
  let found = false;

  for (const tok of tokens) {
    if (NUMBER_WORDS[tok] !== undefined) {
      current += NUMBER_WORDS[tok];
      found = true;
    } else if (/^\d+$/.test(tok)) {
      current += Number(tok);
      found = true;
    } else if (SCALE_WORDS[tok] !== undefined) {
      const scale = SCALE_WORDS[tok];
      if (scale === 100) {
        current = (current || 1) * 100;
      } else {
        total += (current || 1) * scale;
        current = 0;
      }
      found = true;
    } else if (found && (current > 0 || total > 0)) {
      break;
    }
  }

  const result = total + current;
  return found && result > 0 ? result : null;
}

function extractAmount(text) {
  const normalized = normalizeDevanagariDigits(text);

  const kMatch = normalized.match(/\b(\d+(?:\.\d{1,2})?)\s*k\b/i);
  if (kMatch) {
    const val = parseFloat(kMatch[1]) * 1000;
    if (!Number.isNaN(val) && val > 0) return { amount: val, method: 'shorthand' };
  }

  if (/(?:dedh|dhai|saade|sade|डेढ़|ढाई|साढ़े|hazaar|hazar|sau|so|hundred|thousand|सौ|हजार|हज़ार)/i.test(normalized)) {
    const spoken = extractSpokenAmount(normalized);
    if (spoken) return { amount: spoken, method: 'spoken' };
  }

  const numericMatch = normalized.match(/(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d{1,2})?)/i);
  if (numericMatch) {
    const value = parseFloat(numericMatch[1].replace(/,/g, ''));
    if (!Number.isNaN(value) && value > 0) return { amount: value, method: 'digits' };
  }

  const spoken = extractSpokenAmount(normalized);
  if (spoken) return { amount: spoken, method: 'spoken' };

  return { amount: null, method: null };
}

function extractType(lower) {
  const hasStrongPayment = STRONG_PAYMENT_KEYWORDS.some((kw) => matchesKeyword(lower, kw));
  const hasStrongUdhaar = STRONG_UDHAAR_KEYWORDS.some((kw) => matchesKeyword(lower, kw));

  if (hasStrongPayment && !hasStrongUdhaar) return { type: 'payment', explicit: true };
  if (hasStrongUdhaar && !hasStrongPayment) return { type: 'udhaar', explicit: true };
  if (hasStrongPayment && hasStrongUdhaar) return { type: 'payment', explicit: true };

  if (WEAK_PAYMENT_KEYWORDS.some((kw) => matchesKeyword(lower, kw))) {
    return { type: 'payment', explicit: false };
  }
  if (WEAK_UDHAAR_KEYWORDS.some((kw) => matchesKeyword(lower, kw))) {
    return { type: 'udhaar', explicit: false };
  }
  return { type: 'udhaar', explicit: false };
}

/**
 * Matches existing MongoDB customers using exact, partial, Devanagari transliterated,
 * and fuzzy Levenshtein matching. Never matches command words.
 */
function findCandidateCustomers(rawText, customers) {
  const normalizedText = normalizeForMatch(rawText);
  const contentTokens = normalizedText
    .split(' ')
    .filter((tok) => tok.length >= 2 && !isStopOrNumberToken(tok) && !DESCRIPTION_HINTS.has(tok));

  const scored = [];

  for (const customer of customers) {
    const fullName = normalizeForMatch(customer.name);
    if (!fullName) continue;
    const parts = fullName.split(' ').filter(Boolean);
    const firstName = parts[0] || '';
    const lastName = parts.length > 1 ? parts[parts.length - 1] : '';

    let score = 0;

    if (normalizedText.includes(fullName)) {
      score = 1.0;
    } else if (firstName && new RegExp(`\\b${escapeRegex(firstName)}\\b`).test(normalizedText)) {
      score = lastName && new RegExp(`\\b${escapeRegex(lastName)}\\b`).test(normalizedText) ? 0.98 : 0.88;
    } else if (lastName && lastName.length >= 3 && new RegExp(`\\b${escapeRegex(lastName)}\\b`).test(normalizedText)) {
      score = 0.78;
    } else {
      // Fuzzy check against each content token
      for (const tok of contentTokens) {
        const firstSim = similarity(tok, firstName);
        if (firstSim >= 0.72 && firstSim * 0.9 > score) {
          score = firstSim * 0.9;
        }
        if (lastName && lastName.length >= 3) {
          const lastSim = similarity(tok, lastName);
          if (lastSim >= 0.78 && lastSim * 0.82 > score) {
            score = lastSim * 0.82;
          }
        }
      }
    }

    if (score >= 0.72) {
      scored.push({ customer, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0) return [];

  const topScore = scored[0].score;
  return scored
    .filter((item) => topScore - item.score <= 0.12)
    .slice(0, 5)
    .map((item) => item.customer);
}

/**
 * Extracts a clean fallback customer name when no existing MongoDB customer matches.
 * Strictly ignores command words ("add", "due", "on", "rupees", "ke naam par", "jama")
 * and description hints ("birthday", "milk", "ration", etc.).
 */
function extractFallbackCustomerName(rawText) {
  const cleaned = normalizeDevanagariDigits(rawText)
    .replace(/[₹.,!?;:"'()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Pattern 1: Hinglish/Hindi subject before postposition ("Samrudhi ke naam par ...", "Nipul ne ...")
  const leadingPatterns = [
    /^(.+?)\s+(?:ke\s+naam(?:\s+par|\s+pe)?|ke\s+khate(?:\s+me|\s+mein)?|ko|ne|ka|ki|ke)\b/i,
    /^(.+?)\s+(?:के\s+नाम(?:\s+पर)?|के\s+खाते(?:\s+में)?|को|ने|का|की|के)\b/u,
    /^(.+?)\s+(?:paid|received|took|borrowed|gave|owes)\b/i,
  ];

  // Pattern 2: English preposition target ("Add due on Hitesh birthday...", "Add 500 for Amit...")
  const targetPatterns = [
    /\b(?:due\s+on|on|for|from|to)\s+(.+)$/i,
  ];

  const extractCleanNameTokens = (segment) => {
    const rawTokens = segment.split(/\s+/).filter(Boolean);
    const chosen = [];
    for (const tok of rawTokens) {
      const low = tok.toLowerCase();
      if (isStopOrNumberToken(tok)) {
        if (chosen.length > 0) break; // stop after name ends
        continue;
      }
      if (DESCRIPTION_HINTS.has(low)) {
        if (chosen.length > 0) break; // e.g. "Hitesh birthday" -> stop at "birthday"
        continue;
      }
      chosen.push(tok);
      if (chosen.length === 2) break; // max First + Last name
    }
    return chosen;
  };

  for (const regex of leadingPatterns) {
    const m = cleaned.match(regex);
    if (m && m[1]) {
      const tokens = extractCleanNameTokens(m[1]);
      if (tokens.length > 0) return titleCase(tokens.join(' '));
    }
  }

  for (const regex of targetPatterns) {
    const m = cleaned.match(regex);
    if (m && m[1]) {
      const tokens = extractCleanNameTokens(m[1]);
      if (tokens.length > 0) return titleCase(tokens.join(' '));
    }
  }

  // Last resort: first non-stop, non-number, non-description token(s)
  const fallback = cleaned
    .split(/\s+/)
    .filter((tok) => !isStopOrNumberToken(tok) && !DESCRIPTION_HINTS.has(tok.toLowerCase()));

  if (fallback.length > 0) {
    return titleCase(fallback.slice(0, 1).join(' '));
  }

  return '';
}

/**
 * Extracts a meaningful transaction description (e.g. "Birthday", "Milk, bread")
 * by removing command words, currency/number phrases, and the matched customer name.
 */
function extractDescription(rawText, matchedCustomer, fallbackName, candidateCustomers = []) {
  const cleaned = normalizeDevanagariDigits(rawText)
    .replace(/[₹.,!?;:"'()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const nameTokens = new Set();
  const namesToStrip = [
    matchedCustomer?.name,
    fallbackName,
    ...candidateCustomers.map((c) => c.name),
  ].filter(Boolean);
  for (const name of namesToStrip) {
    for (const part of normalizeForMatch(name).split(' ')) {
      if (part.length >= 2) nameTokens.add(part);
    }
  }

  const descTokens = [];
  for (const tok of cleaned.split(/\s+/)) {
    const low = tok.toLowerCase();
    const norm = normalizeForMatch(tok);

    if (isStopOrNumberToken(tok)) continue;
    if (nameTokens.has(low) || (norm && nameTokens.has(norm))) continue;
    if (DESCRIPTION_HINTS.has(low)) {
      descTokens.push(tok);
      continue;
    }

    // Check fuzzy match against customer name tokens so typos like "Shrikant" don't leak into Note
    let isFuzzyName = false;
    for (const nameTok of nameTokens) {
      if (norm && similarity(norm, nameTok) >= 0.72) {
        isFuzzyName = true;
        break;
      }
    }
    if (!isFuzzyName) {
      descTokens.push(tok);
    }
  }

  if (descTokens.length === 0) return '';
  return titleCase(descTokens.slice(0, 5).join(' '));
}

export function parseVoiceCommand(transcript, customers = []) {
  const raw = String(transcript || '').trim();
  if (!raw) {
    return {
      rawText: '',
      type: 'udhaar',
      amount: '',
      matchedCustomer: null,
      candidateCustomers: [],
      hasMultipleMatches: false,
      customerName: '',
      note: '',
      confidence: 'low',
      issues: ['No command detected. Please speak clearly or type your entry.'],
      isLikelyInvalid: true,
    };
  }

  const lower = raw.toLowerCase();
  const { type, explicit: explicitType } = extractType(lower);
  const { amount } = extractAmount(raw);

  const candidateCustomers = findCandidateCustomers(raw, customers);
  const hasMultipleMatches = candidateCustomers.length > 1;
  // NEVER auto-select when multiple customers match!
  const matchedCustomer = candidateCustomers.length === 1 ? candidateCustomers[0] : null;
  const fallbackName = matchedCustomer || hasMultipleMatches ? '' : extractFallbackCustomerName(raw);
  const customerName = matchedCustomer ? matchedCustomer.name : fallbackName;

  const note = extractDescription(raw, matchedCustomer, fallbackName, candidateCustomers);

  const issues = [];
  if (!amount) {
    issues.push('Amount could not be detected. Please enter the INR amount below.');
  }
  if (hasMultipleMatches) {
    issues.push(
      `Found ${candidateCustomers.length} matching customers. Please select the correct customer below.`
    );
  } else if (!matchedCustomer && !fallbackName) {
    issues.push('Customer name could not be detected. Select an existing customer or create a new one.');
  } else if (!matchedCustomer && fallbackName) {
    issues.push(
      `"${fallbackName}" is not in your customer list yet. You can create a new customer or pick an existing one.`
    );
  }

  const isLikelyInvalid = !amount && !matchedCustomer && !hasMultipleMatches && !explicitType;

  let confidence = 'low';
  if (amount && matchedCustomer) {
    confidence = 'high';
  } else if (amount && (hasMultipleMatches || fallbackName)) {
    confidence = 'medium';
  }

  return {
    rawText: raw,
    type,
    amount: amount ? String(amount) : '',
    matchedCustomer,
    candidateCustomers,
    hasMultipleMatches,
    customerName,
    note,
    confidence,
    issues,
    isLikelyInvalid,
  };
}

export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createSpeechRecognition(lang = 'hi-IN') {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return null;
  const recognition = new SpeechRecognition();
  recognition.lang = lang;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  return recognition;
}

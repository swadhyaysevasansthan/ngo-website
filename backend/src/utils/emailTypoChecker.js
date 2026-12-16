// Email syntax & common domain typo detector for school email verification

const COMMON_DOMAIN_TYPOS = {
  // Gmail
  'gmil.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gimail.com': 'gmail.com',
  'gmaul.com': 'gmail.com',
  'gmeil.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.om': 'gmail.com',
  'gmail.cpm': 'gmail.com',
  'gmail.vom': 'gmail.com',
  'gmail.xom': 'gmail.com',
  'gmail.comm': 'gmail.com',
  'gmailcom': 'gmail.com',
  'gmaiil.com': 'gmail.com',
  'gmsil.com': 'gmail.com',
  'fmail.com': 'gmail.com',
  'hmail.com': 'gmail.com',
  // Yahoo
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yhoo.com': 'yahoo.com',
  'yaoo.com': 'yahoo.com',
  'yahho.com': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'yahoo.cm': 'yahoo.com',
  'yaho.co.in': 'yahoo.co.in',
  'yahoo.co.im': 'yahoo.co.in',
  'yahoo.con.in': 'yahoo.co.in',
  // Hotmail / Outlook / Live
  'hotmal.com': 'hotmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmil.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'outloo.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  // Rediffmail (very common in Indian schools)
  'rediffmal.com': 'rediffmail.com',
  'redifmail.com': 'rediffmail.com',
  'rediffimail.com': 'rediffmail.com',
  'rediffmial.com': 'rediffmail.com',
  'rediffmail.con': 'rediffmail.com',
  'rediffmail.co': 'rediffmail.com',
  'rediff.con': 'rediff.com',
  // iCloud
  'icoud.com': 'icloud.com',
  'iclud.com': 'icloud.com',
  'icloud.con': 'icloud.com',
};

const KNOWN_PROVIDERS = [
  'gmail.com',
  'yahoo.com',
  'yahoo.co.in',
  'yahoo.in',
  'hotmail.com',
  'outlook.com',
  'rediffmail.com',
  'icloud.com',
  'live.com',
  'protonmail.com',
];

const levenshtein = (a, b) => {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Inspect an email address for syntax errors or likely domain typos.
 * Returns { email, valid, flagged, reason, suggestion }
 */
export const checkEmailForTypos = (rawEmail) => {
  const email = (rawEmail || '').trim();
  if (!email) {
    return { email: '', valid: false, flagged: false, reason: null, suggestion: null };
  }

  // Check for commas instead of dots, spaces, or multiple @
  if (/\s/.test(email)) {
    const cleaned = email.replace(/\s+/g, '');
    return {
      email,
      valid: false,
      flagged: true,
      reason: 'Email contains spaces',
      suggestion: EMAIL_REGEX.test(cleaned) ? cleaned : null,
    };
  }

  if (email.includes(',')) {
    const cleaned = email.replace(/,/g, '.');
    return {
      email,
      valid: false,
      flagged: true,
      reason: 'Email contains a comma instead of a dot',
      suggestion: EMAIL_REGEX.test(cleaned) ? cleaned : null,
    };
  }

  if (email.includes('..')) {
    const cleaned = email.replace(/\.{2,}/g, '.');
    return {
      email,
      valid: false,
      flagged: true,
      reason: 'Email contains consecutive dots (..)',
      suggestion: EMAIL_REGEX.test(cleaned) ? cleaned : null,
    };
  }

  if (!EMAIL_REGEX.test(email)) {
    return {
      email,
      valid: false,
      flagged: true,
      reason: 'Invalid email format (missing @ or domain extension)',
      suggestion: null,
    };
  }

  const [localPart, domainRaw] = email.split('@');
  const domain = domainRaw.toLowerCase();

  // 1. Exact match in known typo dictionary
  if (COMMON_DOMAIN_TYPOS[domain]) {
    const suggestedDomain = COMMON_DOMAIN_TYPOS[domain];
    return {
      email,
      valid: true,
      flagged: true,
      reason: `Possible domain typo "${domain}"`,
      suggestion: `${localPart}@${suggestedDomain}`,
    };
  }

  // 2. Common TLD typos (.con, .cm, .om, .co.im, .orf, .ed)
  if (domain.endsWith('.con')) {
    return {
      email,
      valid: true,
      flagged: true,
      reason: 'Domain ends with ".con" instead of ".com"',
      suggestion: `${localPart}@${domain.slice(0, -4)}.com`,
    };
  }
  if (domain.endsWith('.co.im')) {
    return {
      email,
      valid: true,
      flagged: true,
      reason: 'Domain ends with ".co.im" instead of ".co.in"',
      suggestion: `${localPart}@${domain.slice(0, -6)}.co.in`,
    };
  }

  // 3. Fuzzy match (Levenshtein distance 1 or 2) against major email providers
  if (!KNOWN_PROVIDERS.includes(domain)) {
    for (const provider of KNOWN_PROVIDERS) {
      const dist = levenshtein(domain, provider);
      if (dist > 0 && dist <= 2) {
        return {
          email,
          valid: true,
          flagged: true,
          reason: `Domain "${domain}" looks like a typo for "${provider}"`,
          suggestion: `${localPart}@${provider}`,
        };
      }
    }
  }

  return {
    email,
    valid: true,
    flagged: false,
    reason: null,
    suggestion: null,
  };
};

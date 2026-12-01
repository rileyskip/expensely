const BRANDS = [
  [/amazon|amzn\.com/i, 'Amazon'],
  [/ez\s*pass|ezpass|e-zpass/i, 'EZ Pass'],
  [/royal farms/i, 'Royal Farms'],
  [/\bwawa\b/i, 'Wawa'],
  [/speedway/i, 'Speedway'],
  [/sunoco/i, 'Sunoco'],
  [/love'?s\b/i, "Love's"],
  [/sunstop/i, 'Sunstop'],
  [/fast track/i, 'Fast Track'],
  [/spotify/i, 'Spotify'],
  [/peacock/i, 'Peacock'],
  [/google(\s*\*+\s*google\s*\*+)?\s*one/i, 'Google One'],
  [/cursor/i, 'Cursor'],
  [/google\s*\*?\s*tv/i, 'Google TV'],
  [/t-?mobile/i, 'T-Mobile'],
  [/venmo/i, 'Venmo'],
  [/shop\s*rite/i, 'ShopRite'],
  [/wal-?mart/i, 'Walmart'],
  [/\btarget\b/i, 'Target'],
  [/\bacme\b/i, 'Acme'],
  [/publix/i, 'Publix'],
  [/mcdonald/i, "McDonald's"],
  [/burger king/i, 'Burger King'],
  [/subway/i, 'Subway'],
  [/chewy/i, 'Chewy'],
  [/cvs/i, 'CVS'],
  [/talkiat/i, 'Talkiatry'],
  [/frontier ai/i, 'Frontier AI'],
  [/student ln|student loan|dept education/i, 'Student loan'],
  [/natural choice/i, 'Natural Choice'],
  [/tattooe?d mom/i, "Tattooed Mom's"],
  [/pip'?s\b/i, "Pip's"],
  [/12 steps down/i, '12 Steps Down'],
  [/watkins drink/i, 'Watkins Drink'],
  [/canteen/i, 'Canteen'],
  [/iclub|planet fitness/i, 'Planet Fitness'],
  [/international purchase transaction fee/i, 'International fee'],
];

const SEED_SIGNATURES = new Set([
  'amazon|2025-02-01|50',
  'walmart|2025-02-05|30',
  'netflix|2025-02-10|15',
  'electric company|2025-02-15|100',
]);

export function parseCheckingCsv(text) {
  const warnings = [];
  const table = parseCsv(String(text || '').replace(/^\uFEFF/, ''));
  if (table.length === 0) {
    warnings.push('That file has no rows.');
    return { transactions: [], warnings };
  }
  const header = table[0].map(cell => cell.trim().toLowerCase());
  const dateIndex = header.indexOf('date');
  const descriptionIndex = header.indexOf('description');
  const amountIndex = header.indexOf('amount');
  const statusIndex = header.indexOf('status');
  if (dateIndex < 0 || descriptionIndex < 0 || amountIndex < 0) {
    warnings.push('Upload a checking CSV with DATE, DESCRIPTION, and AMOUNT columns.');
    return { transactions: [], warnings };
  }

  const transactions = [];
  for (const cells of table.slice(1)) {
    const description = String(cells[descriptionIndex] || '').replace(/\s+/g, ' ').trim();
    const amount = parseAmount(cells[amountIndex]);
    const date = toIsoDate(cells[dateIndex]);
    if (!description || amount == null || !date) continue;
    const kind = classifyKind(description, amount);
    const category = categorizePurchase(description, Math.abs(amount));
    const status = String(cells[statusIndex] || '').trim().toLowerCase();
    transactions.push({
      date,
      merchant: extractMerchant(description),
      amount: Math.abs(amount),
      description: category.description,
      statementText: description,
      need: category.need,
      kind,
      direction: transferDirection(description, amount),
      status: status === 'pending' ? 'Pending' : 'Paid',
    });
  }
  if (transactions.length === 0) {
    warnings.push('No transactions were found in that CSV.');
  }
  return { transactions, warnings };
}

export function mergeCheckingCsv(expenses, transfers, fileName, transactions) {
  const existing = withoutSeedExpenses(expenses);
  const seen = new Set(existing.map(expenseKey));
  const occurrences = new Map();
  const storedTransfers = Array.isArray(transfers) ? transfers.filter(item => item && item.key) : [];
  const transferKeys = new Set(storedTransfers.map(item => item.key));
  let added = 0;
  let skipped = 0;
  let income = 0;
  let transferCount = 0;

  transactions.forEach(transaction => {
    if (transaction.kind === 'income') {
      income += 1;
      return;
    }
    if (transaction.kind === 'transfer') {
      const key = `${transaction.date}|${transaction.amount.toFixed(2)}|${transaction.statementText}`;
      if (transferKeys.has(key)) {
        skipped += 1;
        return;
      }
      transferKeys.add(key);
      storedTransfers.push({
        key,
        amount: transaction.amount,
        direction: transaction.direction === 'in' ? 'in' : 'out',
      });
      transferCount += 1;
      return;
    }

    const base = {
      merchant: transaction.merchant,
      date: transaction.date,
      amount: formatMoney(transaction.amount),
      description: transaction.description,
      descriptionText: transaction.statementText,
      need: transaction.need,
      status: transaction.status === 'Pending' ? 'Pending' : 'Paid',
      source: 'statement',
      sourceFile: fileName,
    };
    const baseKey = expenseKey(base);
    const occurrence = (occurrences.get(baseKey) || 0) + 1;
    occurrences.set(baseKey, occurrence);
    const item = occurrence === 1 ? base : {
      ...base,
      descriptionText: `${transaction.statementText} (#${occurrence})`,
    };
    const key = expenseKey(item);
    if (seen.has(key)) {
      skipped += 1;
      return;
    }
    seen.add(key);
    existing.push(item);
    added += 1;
  });

  return {
    expenses: existing,
    transfers: storedTransfers,
    added,
    skipped,
    income,
    transferCount,
  };
}

export function expenseKey(item) {
  return [
    String(item?.date || '').slice(0, 10),
    String(item?.merchant || '').toLowerCase(),
    parseMoney(item?.amount).toFixed(2),
    String(item?.descriptionText || '').replace(/\s+/g, ' ').trim().toLowerCase(),
  ].join('|');
}

function withoutSeedExpenses(expenses) {
  if (!Array.isArray(expenses) || expenses.length !== SEED_SIGNATURES.size) return Array.isArray(expenses) ? expenses : [];
  const signatures = expenses.map(item => `${String(item.merchant || '').toLowerCase()}|${String(item.date || '').slice(0, 10)}|${parseMoney(item.amount)}`);
  if (signatures.every(signature => SEED_SIGNATURES.has(signature))) return [];
  return expenses;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"') {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(field);
      field = '';
      if (row.some(cell => cell.trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += character;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some(cell => cell.trim() !== '')) rows.push(row);
  }
  return rows;
}

function parseAmount(value) {
  const amount = Number.parseFloat(String(value || '').replace(/[$,\s]/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

function parseMoney(amount) {
  if (typeof amount === 'number') return Number.isFinite(amount) ? amount : 0;
  const value = Number.parseFloat(String(amount || '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(value) ? value : 0;
}

function formatMoney(amount) {
  return Math.abs(amount).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

function toIsoDate(value) {
  const match = String(value || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function classifyKind(text, amount) {
  const normalized = text.toLowerCase();
  if (/save as you go|transfer debit to|online transfer to|transfer to|to way2save|online transfer from|transfer from|from way2save/.test(normalized)) {
    return 'transfer';
  }
  if (amount > 0 || /payroll|interest paid/.test(normalized)) return 'income';
  return 'expense';
}

function transferDirection(text, amount) {
  const normalized = text.toLowerCase();
  const incoming = /online transfer from|transfer from|from way2save/.test(normalized);
  const outgoing = /save as you go|transfer debit to|online transfer to|transfer to|to way2save/.test(normalized);
  if (incoming && !outgoing) return 'in';
  if (outgoing && !incoming) return 'out';
  return amount < 0 ? 'out' : 'in';
}

function categorizePurchase(text, amount) {
  const normalized = text.toLowerCase();
  if (/tattooe?d mom|pip'?s\b|12 steps down|watkins drink/.test(normalized)) {
    return { description: 'bar', need: false };
  }
  if (/canteen/.test(normalized)) return { description: 'Monster energy drink', need: false };
  if (/\bwawa\b/.test(normalized)) {
    return amount < 15 ? { description: 'lunch', need: true } : { description: 'gas', need: true };
  }
  if (/royal farms/.test(normalized)) {
    return amount < 10 ? { description: 'breakfast', need: true } : { description: 'gas', need: true };
  }
  if (/ez\s*pass|ezpass|e-zpass|sunpass/.test(normalized)) return { description: 'EZ Pass', need: true };
  if (/speedway|sheetz|sunoco|exxon|\bmobil\b|\bshell\b|chevron|citgo|valero|marathon|racetrac|quickchek|buc-ee|circle k|getgo|love'?s|sunstop|fast track|gas station/.test(normalized)) {
    return { description: 'gas', need: true };
  }
  if (/\bapts\b|apartment|\brent\b|mortgage|geico|state farm|progressive|allstate|insurance|pseg|pse&g|electric|utility|utilities|comcast|xfinity|verizon|at&t|t-?mobile|national grid|talkiat|pharmacy|dental|medical|student ln|student loan|dept education/.test(normalized)) {
    return { description: 'bills', need: true };
  }
  if (/spotify|netflix|hulu|disney|youtube|google\s*\*\s*tv|google(\s*\*+\s*google\s*\*+)?\s*one|cursor|adobe|icloud|apple\.com|microsoft|playstation|paramount|peacock|\bhbo\b|audible|sirius|pandora|openai|chatgpt|dropbox|nytimes|chewy|frontier ai|iclub|planet fitness|recurring payment/.test(normalized)) {
    return { description: 'subscriptions', need: false };
  }
  if (/shop\s*rite|wal-?mart|\btarget\b|\bacme\b|publix|whole foods|trader joe|\baldi\b|wegmans|kroger|food lion|natural choice|grocery|groceries/.test(normalized)) {
    return { description: 'groceries', need: true };
  }
  if (isEatingOut(normalized)) return { description: 'eating out', need: false };
  return { description: 'other', need: false };
}

function isEatingOut(text) {
  if (/subway|burger king|mcdonald|wendy'?s|taco bell|\bkfc\b|popeyes|chipotle|panera|starbucks|dunkin|chick-fil-a|five guys|shake shack|in-n-out|arby'?s|sonic drive|dairy queen|domino'?s|pizza hut|little caesars|qdoba|panda express|whataburger|sushi|\bpizza\b|\btacos?\b|seafood|tavern|\brestaurant\b|\bdiner\b|\bgrill\b|\bbistro\b|\bramen\b|\bpho\b|\bbbq\b|barbecue|buffet|steakhouse|\bcafe\b|café|\bbakery\b|\bdeli\b|noodle|wingstop|buffalo wild|olive garden|applebee|chili'?s|outback|red lobster|\bihop\b|denny'?s|cracker barrel/.test(text)) {
    return true;
  }
  return /dahlak|morimoto|chuy'?s|gachi|beach bites|rhonda|el rey|sharky|pasqually|skarven|beached whale|\bwdw\b|tst\*/.test(text);
}

function extractMerchant(description) {
  if (/\bapts\b|apartment/i.test(description)) {
    const named = description.match(/\bapts\s+([a-z]+)/i);
    if (!named) return 'Rent';
    const name = named[1].charAt(0).toUpperCase() + named[1].slice(1).toLowerCase();
    return `${name} Apartments`;
  }
  for (const [pattern, name] of BRANDS) {
    if (pattern.test(description)) return name;
  }
  let text = description.replace(/\s+/g, ' ').trim();
  text = text.replace(
    /^(Purchase Intl authorized on|Purchase Return authorized on|Purchase authorized on|Recurring Payment authorized on|Money Transfer authorized on)\s+\d{2}\/\d{2}\s+/i,
    ''
  );
  text = text.replace(/\bCard\s+\d{3,4}\b/gi, ' ');
  text = text.replace(/\b[A-Z]\d{6,}\b/g, ' ');
  text = text.replace(/\b\d{3}-\d{3}-\d{4}\b/g, ' ');
  text = text.replace(/\b\d{3}-\d{7}\b/g, ' ');
  text = text.replace(/\bRef\s+#\S+(?:\s+on\s+\d{2}\/\d{2}\/\d{2})?/gi, ' ');
  text = text.replace(/^(Sq|Tst|Sp|Cpi|Ctlp|Nic)\s*\*\s*/i, '');
  text = text.replace(/\*[A-Za-z0-9]+/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  text = text.replace(/\s+[A-Z]{2}$/g, '').trim();
  return text.split(' ').filter(Boolean).slice(0, 3).join(' ') || 'Unknown';
}

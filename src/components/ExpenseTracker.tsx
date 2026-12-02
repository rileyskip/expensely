import { useState, useEffect, useRef, ChangeEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BalanceSnapshot, DatedTransfer, ExpenseItem, PaycheckSettings, SEED_EXPENSES, UserLedger, addRetroactivePaycheck, buildPaychecks, clearBrowserLedger, clearRecurringTemplate, descriptionStyle, estimatedRemainingByKey, formatMoney, includeInSchedule, installLedger, latestBalanceSnapshot, ledgerHasData, loadBalanceSnapshots, loadDatedTransfers, loadDescriptionChoices, loadExpenses, loadRemovedChoices, monthRange, parseDate, parseMoney, periodThroughToday, primaryAiSuggestion, projectedRecurringRows, readBrowserLedger, removeBalanceSnapshot, removeRetroactivePaycheck, removeStoredTransfer, resolvePaycheckSettings, saveBalanceSnapshot, saveDescriptionLists as storeDescriptionLists, savePaycheckSettings, savingsSuggestion, sumByCategory, todayISO, upcomingSuggestions, updateRecurringTemplate } from '../expenses';
import { getLedger, importCheckingCsv, saveLedger } from '../ledgerApi';

const statusClasses = {
  Scheduled: 'border border-gray-300 text-gray-900',
  Pending: 'border border-[#cbb892] text-[#6e4810]',
  Upcoming: 'border border-gray-300 text-gray-600',
  Paid: 'border border-[#b7c9bb] text-[#245c34]',
};

const initialData: ExpenseItem[] = SEED_EXPENSES;

const BASE_DESCRIPTION_OPTIONS = [
  "bills",
  "subscriptions",
  "gas",
  "EZ Pass",
  "lunch",
  "breakfast",
  "Monster energy drink",
  "eating out",
  "bar",
  "subscription",
  "groceries",
  "utilities",
  "transportation",
  "insurance",
  "entertainment",
];

function descriptionLabel(value: string): string {
  if (value.toLowerCase() === 'ez pass') return 'EZ Pass';
  if (value.toLowerCase() === 'monster energy drink') return 'Monster energy drink';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function DescriptionBadge({ value }: { value: string }) {
  const color = descriptionStyle(value).hex;
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium leading-5"
      style={{
        backgroundColor: `${color}22`,
        color,
        boxShadow: `inset 0 0 0 1px ${color}55`,
      }}
    >
      {descriptionLabel(value)}
    </span>
  );
}

function IconFrame({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      {children}
    </svg>
  );
}

function GasIcon() {
  return (
    <IconFrame>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 20V7a2 2 0 012-2h6a2 2 0 012 2v13M5 20h10M7.5 9h5M15 11h2a1.5 1.5 0 011.5 1.5V17a2 2 0 004 0v-4.5L20 10" />
    </IconFrame>
  );
}

function GroceriesIcon() {
  return (
    <IconFrame>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6.5 8h11l-1 12h-9l-1-12zM9 8V6.5a3 3 0 016 0V8" />
    </IconFrame>
  );
}

function EatingOutIcon() {
  return (
    <IconFrame>
      <path strokeLinecap="round" strokeLinejoin="round" d="M7 3v7M5 3v4a2 2 0 004 0V3M5 12v9M16 3c1.2 2.4 2 4 2 6.5V21M16 3v18" />
    </IconFrame>
  );
}

function OtherIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <circle cx="6" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="18" cy="12" r="1.4" />
    </svg>
  );
}

const QUICK_ACTIONS: { description: string; label: string; icon: ReactNode; need: boolean }[] = [
  { description: 'gas', label: 'Gas', icon: <GasIcon />, need: true },
  { description: 'groceries', label: 'Groceries', icon: <GroceriesIcon />, need: true },
  { description: 'eating out', label: 'Eating out', icon: <EatingOutIcon />, need: false },
  { description: 'Other', label: 'Other', icon: <OtherIcon />, need: false },
];

function RemainingAmount({ value }: { value: number | undefined }) {
  if (value === undefined || !Number.isFinite(value)) return <span className="text-gray-400">—</span>;
  return <span className={`font-medium whitespace-nowrap ${value < 0 ? 'text-red-600' : 'text-gray-900'}`}>{formatMoney(value)}</span>;
}

function MenuDots() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <circle cx="12" cy="5" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="12" cy="19" r="1.75" />
    </svg>
  );
}

function NeedMark({ need }: { need: boolean }) {
  if (need) {
    return (
      <svg viewBox="0 0 20 20" className="inline h-4 w-4 text-green-500" fill="currentColor" aria-label="Yes">
        <path fillRule="evenodd" d="M16.704 5.29a1 1 0 010 1.42l-7.25 7.25a1 1 0 01-1.42 0l-3.25-3.25a1 1 0 111.42-1.42l2.54 2.54 6.54-6.54a1 1 0 011.42 0z" clipRule="evenodd" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" className="inline h-4 w-4 text-red-500" fill="currentColor" aria-label="No">
      <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
    </svg>
  );
}

function CategoryPie({ slices }: { slices: { label: string; value: number; color: string }[] }) {
  const visible = slices.filter(slice => slice.value > 0);
  const total = visible.reduce((sum, slice) => sum + slice.value, 0);
  if (total <= 0) {
    return <p className="text-center text-gray-500 py-8">No spending in this view.</p>;
  }

  const size = 220;
  const center = size / 2;
  const radius = 96;
  let cursor = -Math.PI / 2;
  const wedges = visible.map((slice, index) => {
    const sweep = (slice.value / total) * Math.PI * 2;
    const title = `${slice.label}: ${formatMoney(slice.value)}`;
    if (visible.length === 1) {
      return { index, title, color: slice.color, full: true, d: '' };
    }
    const start = cursor;
    cursor += sweep;
    const x1 = center + radius * Math.cos(start);
    const y1 = center + radius * Math.sin(start);
    const x2 = center + radius * Math.cos(cursor);
    const y2 = center + radius * Math.sin(cursor);
    const large = sweep > Math.PI ? 1 : 0;
    const d = `M ${center} ${center} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`;
    return { index, title, color: slice.color, full: false, d };
  });

  return (
    <figure>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Spending by category" className="w-full h-auto">
        {wedges.map(wedge => (
          wedge.full ? (
            <circle key={wedge.index} cx={center} cy={center} r={radius} fill={wedge.color}>
              <title>{wedge.title}</title>
            </circle>
          ) : (
            <path key={wedge.index} d={wedge.d} fill={wedge.color}>
              <title>{wedge.title}</title>
            </path>
          )
        ))}
      </svg>
      <figcaption className="mt-4">
        <ul className="space-y-1 text-sm">
          {visible.map((slice, index) => (
            <li key={index} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 min-w-0">
                <span className="inline-block h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: slice.color }} />
                <span className="truncate">{slice.label}</span>
              </span>
              <span className="text-gray-700">{formatMoney(slice.value)}</span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

type EntryKind = 'expense' | 'bill' | 'transfer' | 'balance' | 'paycheck';

type RowEdit =
  | { kind: 'expense'; index: number }
  | { kind: 'recurring'; source: ExpenseItem }
  | { kind: 'paycheck'; date: string; added: boolean }
  | { kind: 'balance'; date: string };

function mergeDescriptionOptions(custom: string[], removed: string[] = []): string[] {
  const hidden = new Set(removed.map(item => item.trim().toLowerCase()).filter(Boolean));
  const seen = new Set<string>();
  const merged: string[] = [];
  [...BASE_DESCRIPTION_OPTIONS, ...custom].forEach(option => {
    const trimmed = option.trim();
    const key = trimmed.toLowerCase();
    if (!key || key === 'other' || seen.has(key) || hidden.has(key)) return;
    seen.add(key);
    merged.push(trimmed);
  });
  merged.push('Other');
  return merged;
}

function matchingChoice(description: string, options: string[]): string | undefined {
  return options.find(option => option.toLowerCase() === description.trim().toLowerCase());
}

// Utility functions for date formatting and month extraction
function formatDateMMDDYYYY(dateStr: string): string {
  if (!dateStr) return '';
  const d = parseDate(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}
function getMonthYear(dateStr: string): string {
  if (!dateStr) return '';
  const d = parseDate(dateStr);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function isStoredBill(item: ExpenseItem): boolean {
  if (item.source === 'paycheck' || item.source === 'balance' || item.source === 'recurring' || item.source === 'transfer-in' || item.source === 'transfer-out') {
    return false;
  }
  return item.description.trim().toLowerCase() === 'bills' || !!item.recurringMonthly;
}

function countsAsSpending(item: ExpenseItem): boolean {
  return item.source !== 'transfer-in' && item.source !== 'transfer-out';
}

function amountClass(item: ExpenseItem): string {
  if (item.source === 'balance') return 'text-blue-700';
  if (item.source === 'transfer-out') return 'text-red-600';
  return 'text-green-600';
}

function transferRows(transfers: DatedTransfer[]): ExpenseItem[] {
  return transfers.map(transfer => ({
    merchant: transfer.text.replace(/\s+/g, ' ').trim().slice(0, 42) || (transfer.direction === 'in' ? 'Transfer in' : 'Transfer out'),
    date: transfer.date,
    amount: formatMoney(transfer.amount),
    description: transfer.direction === 'in' ? 'transfer in' : 'transfer out',
    descriptionText: transfer.text,
    need: false,
    status: 'Paid' as const,
    source: transfer.direction === 'in' ? 'transfer-in' as const : 'transfer-out' as const,
    transferKey: transfer.key,
  }));
}

function RowActions({
  onEdit,
  onDelete,
  onMarkTransferIn,
  transferInLabel,
}: {
  onEdit?: () => void;
  onDelete?: () => void;
  onMarkTransferIn?: () => void;
  transferInLabel?: string;
}) {
  const [menuStyle, setMenuStyle] = useState<{ top: number; left: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = menuStyle !== null;

  const close = () => setMenuStyle(null);

  const toggle = () => {
    if (open) {
      close();
      return;
    }
    const button = rootRef.current?.querySelector('button');
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const width = 188;
    setMenuStyle({
      top: rect.bottom + 4,
      left: Math.max(8, rect.right - width),
    });
  };

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const onScroll = () => close();
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  const choose = (action: () => void) => {
    close();
    action();
  };

  return (
    <div className="relative inline-block text-left" ref={rootRef}>
      <button
        type="button"
        aria-label="Row actions"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={toggle}
        className="p-2 rounded-md text-gray-500 hover:bg-gray-100"
      >
        <MenuDots />
      </button>
      {open && menuStyle && createPortal(
        <div
          ref={menuRef}
          role="menu"
          style={{ position: 'fixed', top: menuStyle.top, left: menuStyle.left, width: 188 }}
          className="z-50 rounded-md bg-white shadow-lg border border-gray-200 py-1"
        >
          {onEdit && (
            <button
              type="button"
              role="menuitem"
              onMouseDown={(event) => {
                event.preventDefault();
                choose(onEdit);
              }}
              className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
            >
              Edit
            </button>
          )}
          {onMarkTransferIn && (
            <button
              type="button"
              role="menuitem"
              onMouseDown={(event) => {
                event.preventDefault();
                choose(onMarkTransferIn);
              }}
              className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
            >
              {transferInLabel || 'Transferred in'}
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              role="menuitem"
              onMouseDown={(event) => {
                event.preventDefault();
                choose(onDelete);
              }}
              className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
            >
              Delete
            </button>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}

function DescriptionField({
  value,
  otherText,
  options,
  onValueChange,
  onOtherTextChange,
  onAddChoice,
  onDeleteChoice,
  required = false,
  disabled = false,
}: {
  value: string;
  otherText: string;
  options: string[];
  onValueChange: (value: string) => void;
  onOtherTextChange: (value: string) => void;
  onAddChoice: (label: string) => void;
  onDeleteChoice: (label: string) => void;
  required?: boolean;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState('');

  const addChoice = () => {
    const label = draft.trim();
    if (!label) return;
    onAddChoice(label);
    setDraft('');
  };

  const commitOther = () => {
    const label = otherText.trim();
    if (!label || label.toLowerCase() === 'other') return;
    onAddChoice(label);
  };

  return (
    <div className="space-y-2 min-w-[12rem]">
      <select
        aria-label="Description"
        value={value}
        onChange={event => onValueChange(event.target.value)}
        className="block w-full rounded-md border-gray-300 shadow-sm form-input disabled:bg-gray-100"
        required={required}
        disabled={disabled}
      >
        <option value="">Select...</option>
        {options.map(option => (
          <option key={option} value={option}>{descriptionLabel(option)}</option>
        ))}
        {value && !options.some(option => option.toLowerCase() === value.toLowerCase()) && (
          <option value={value}>{descriptionLabel(value)}</option>
        )}
      </select>
      {!disabled && value === 'Other' && (
        <input
          type="text"
          aria-label="Optional description"
          placeholder="Optional description"
          value={otherText}
          onChange={event => onOtherTextChange(event.target.value)}
          onBlur={commitOther}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitOther();
            }
          }}
          className="block w-full rounded-md border-gray-300 shadow-sm form-input"
        />
      )}
      {!disabled && value && value !== 'Other' && (
        <button
          type="button"
          onClick={() => {
            onDeleteChoice(value);
            onValueChange('');
            onOtherTextChange('');
          }}
          className="text-sm text-red-600 hover:text-red-700"
        >
          Remove choice
        </button>
      )}
      {!disabled && (
      <div className="flex gap-2">
        <input
          type="text"
          aria-label="New description choice"
          placeholder="Add a choice"
          value={draft}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addChoice();
            }
          }}
          className="block w-full rounded-md border-gray-300 shadow-sm form-input"
        />
        <button
          type="button"
          onClick={addChoice}
          className="btn-primary shrink-0 px-3"
        >
          Add
        </button>
      </div>
      )}
    </div>
  );
}

function ExpenseTracker({ username, canUpload }: { username: string; canUpload: boolean }) {
  const normalizedUsername = username.trim().toLowerCase();
  const [spendingData, setSpendingData] = useState<ExpenseItem[]>(initialData);
  const [showAddForm, setShowAddForm] = useState(false);
  const [entryKind, setEntryKind] = useState<EntryKind>('expense');
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [transferDirection, setTransferDirection] = useState<'in' | 'out'>('in');
  const [panel, setPanel] = useState<'expenses' | 'bills' | 'insights'>('expenses');
  const addMenuRef = useRef<HTMLDivElement>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<RowEdit | null>(null);
  const [newExpense, setNewExpense] = useState<Omit<ExpenseItem, 'amount'> & { amount: number }>({
    merchant: '',
    date: '',
    amount: 0,
    description: '',
    descriptionText: '',
    need: false,
    status: 'Scheduled',
  });
  const [editExpense, setEditExpense] = useState<ExpenseItem | null>(null);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedDescription, setSelectedDescription] = useState<string>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [customChoices, setCustomChoices] = useState<string[]>(() => loadDescriptionChoices(normalizedUsername));
  const [removedChoices, setRemovedChoices] = useState<string[]>(() => loadRemovedChoices(normalizedUsername));
  const [editOtherText, setEditOtherText] = useState('');
  const [paycheckSettings, setPaycheckSettings] = useState<PaycheckSettings | null>(() => resolvePaycheckSettings(normalizedUsername));
  const [payInterval, setPayInterval] = useState('14');
  const [pastPayNote, setPastPayNote] = useState('');
  const [balanceSnapshots, setBalanceSnapshots] = useState<BalanceSnapshot[]>(() => loadBalanceSnapshots(normalizedUsername));
  const [statementTransfers, setStatementTransfers] = useState<DatedTransfer[]>(() => loadDatedTransfers(normalizedUsername));
  const [balanceDate, setBalanceDate] = useState('');
  const [balanceAmount, setBalanceAmount] = useState('');
  const [readyFor, setReadyFor] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [uploadNote, setUploadNote] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const saveQueue = useRef(Promise.resolve());
  const persistEnabled = useRef(false);
  const rememberChange = () => {
    persistEnabled.current = true;
  };
  const ready = readyFor === normalizedUsername;

  useEffect(() => {
    let cancel = false;
    setReadyFor(null);
    setLoadError('');
    getLedger()
      .then(async (remote) => {
        if (cancel) return;
        const local = readBrowserLedger(normalizedUsername);
        let source: UserLedger = remote;
        let hadRecord = ledgerHasData(remote);
        if (!hadRecord && local && ledgerHasData(local)) {
          await saveLedger(local);
          if (cancel) return;
          source = local;
          hadRecord = true;
        }
        clearBrowserLedger(normalizedUsername);
        installLedger(normalizedUsername, source);
        const expenses = hadRecord ? loadExpenses(normalizedUsername) : initialData;
        const paychecks = resolvePaycheckSettings(normalizedUsername);
        const balances = loadBalanceSnapshots(normalizedUsername);
        const transfers = loadDatedTransfers(normalizedUsername);
        const choices = loadDescriptionChoices(normalizedUsername);
        const removed = loadRemovedChoices(normalizedUsername);
        persistEnabled.current = false;
        setSpendingData(expenses);
        setPaycheckSettings(paychecks);
        setBalanceSnapshots(balances);
        setStatementTransfers(transfers);
        setCustomChoices(choices);
        setRemovedChoices(removed);
        setSelectedDescription('all');
        setReadyFor(normalizedUsername);
      })
      .catch(() => {
        if (!cancel) setLoadError('Could not load your expenses.');
      });
    return () => {
      cancel = true;
    };
  }, [normalizedUsername]);

  useEffect(() => {
    if (!ready || !persistEnabled.current) return;
    const ledger = {
      expenses: spendingData,
      paycheckSettings,
      balanceSnapshots,
      transfers: statementTransfers.map(transfer => ({
        key: transfer.key,
        amount: transfer.amount,
        direction: transfer.direction,
      })),
      descriptionChoices: customChoices,
      removedChoices,
    };
    installLedger(normalizedUsername, ledger);
    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        await saveLedger(ledger);
        setSaveError('');
      })
      .catch(() => {
        setSaveError('Could not save your expenses.');
      });
  }, [ready, spendingData, paycheckSettings, balanceSnapshots, statementTransfers, customChoices, removedChoices, normalizedUsername]);

  useEffect(() => {
    const scoped = selectedMonth === 'all'
      ? spendingData
      : spendingData.filter(item => getMonthYear(item.date) === selectedMonth);
    const range = selectedMonth === 'all'
      ? periodThroughToday(scoped, new Date(), paycheckSettings?.anchor, paycheckSettings?.extraDates)
      : monthRange(selectedMonth);
    const snapshot = latestBalanceSnapshot(balanceSnapshots, range.end);
    const spendingScoped = scoped.filter(countsAsSpending);
    const savingsItems = (snapshot
      ? spendingData.filter(item => item.date > snapshot.date && item.date <= range.end)
      : scoped).filter(countsAsSpending);
    const inRange = (date: string) => (!snapshot || date > snapshot.date) && date >= range.start && date <= range.end;
    const statementIn = statementTransfers.reduce((sum, transfer) => (
      transfer.direction === 'in' && inRange(transfer.date) ? sum + transfer.amount : sum
    ), 0);
    const savingsSetAside = statementTransfers.reduce((sum, transfer) => (
      transfer.direction === 'out' && inRange(transfer.date) ? sum + transfer.amount : sum
    ), 0);
    const manualIn = spendingData.reduce((sum, item) => (
      item.source === 'transfer-in' && inRange(item.date) ? sum + Math.abs(parseMoney(item.amount)) : sum
    ), 0);
    const primary = primaryAiSuggestion(sumByCategory(spendingScoped));
    const savings = savingsSuggestion(
      savingsItems,
      savingsSetAside,
      snapshot ? { start: snapshot.date, end: range.end } : range,
      paycheckSettings,
      snapshot,
      statementIn + manualIn
    );
    const upcoming = upcomingSuggestions(spendingData, paycheckSettings, new Date(), {
      promptPaycheck: true,
      promptMonthly: false,
    });
    const next = [primary, savings, ...upcoming].filter(Boolean).join(' ');
    setSuggestion(next || null);
  }, [spendingData, normalizedUsername, selectedMonth, paycheckSettings, balanceSnapshots, statementTransfers]);

  const paychecks = buildPaychecks(new Date(), paycheckSettings).filter(item => includeInSchedule(item));

  useEffect(() => {
    if (!addMenuOpen) return;
    const onMouseDown = (event: MouseEvent) => {
      if (!addMenuRef.current?.contains(event.target as Node)) setAddMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAddMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [addMenuOpen]);

  const blankEntry = (): Omit<ExpenseItem, 'amount'> & { amount: number } => ({
    merchant: '',
    date: '',
    amount: 0,
    description: '',
    descriptionText: '',
    need: false,
    status: 'Scheduled',
    recurringMonthly: false,
  });

  const openEntry = (kind: EntryKind, preset?: Partial<Omit<ExpenseItem, 'amount'> & { amount: number }>) => {
    setEntryKind(kind);
    setPastPayNote('');
    setAddMenuOpen(false);
    setShowAddForm(true);
    if (kind === 'transfer') setTransferDirection('in');
    if (kind !== 'balance') setNewExpense({ ...blankEntry(), ...preset });
  };

  const openQuick = (description: string, need: boolean) => {
    openEntry('expense', {
      description,
      date: todayISO(),
      status: 'Paid',
      need,
    });
    setPanel('expenses');
  };

  const addPastPaycheck = () => {
    rememberChange();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newExpense.date)) {
      setPastPayNote('Choose a paycheck date.');
      return;
    }
    if (!paycheckSettings) {
      const amount = Math.abs(Number(newExpense.amount));
      const interval = Math.round(Number(payInterval));
      if (!Number.isFinite(amount) || amount <= 0) {
        setPastPayNote('Enter the paycheck amount.');
        return;
      }
      if (!Number.isFinite(interval) || interval < 1) {
        setPastPayNote('Choose how often the paycheck arrives.');
        return;
      }
      const settings = { amount, intervalDays: interval, anchor: newExpense.date, extraDates: [] as string[] };
      savePaycheckSettings(normalizedUsername, settings);
      setPaycheckSettings(settings);
      setPastPayNote('');
      setShowAddForm(false);
      setEntryKind('expense');
      setNewExpense(current => ({ ...current, date: '', amount: 0 }));
      return;
    }
    const result = addRetroactivePaycheck(normalizedUsername, newExpense.date);
    if (!result.added || !result.settings) {
      setPastPayNote(result.already ? 'That paycheck is already on the schedule.' : 'Choose a paycheck date.');
      return;
    }
    setPaycheckSettings(result.settings);
    setPastPayNote('');
    setShowAddForm(false);
    setEntryKind('expense');
    setNewExpense(current => ({ ...current, date: '' }));
  };

  const addTransfer = () => {
    rememberChange();
    const inbound = transferDirection === 'in';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newExpense.date)) {
      setPastPayNote(inbound ? 'Choose the date the money was transferred in.' : 'Choose the date the money was transferred out.');
      return;
    }
    const amount = Math.abs(Number(newExpense.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      setPastPayNote(inbound ? 'Enter the amount that was transferred in.' : 'Enter the amount that was transferred out.');
      return;
    }
    setSpendingData(current => [...current, {
      merchant: newExpense.merchant.trim() || (inbound ? 'Transfer in' : 'Transfer out'),
      date: newExpense.date,
      amount: formatMoney(amount),
      description: inbound ? 'transfer in' : 'transfer out',
      descriptionText: inbound ? 'Transferred in' : 'Transferred out',
      need: false,
      status: 'Paid',
      source: inbound ? 'transfer-in' : 'transfer-out',
      descriptionManual: true,
    }]);
    setPastPayNote('');
    setShowAddForm(false);
    setEntryKind('expense');
    setNewExpense(blankEntry());
  };

  const handleAddBill = () => {
    rememberChange();
    const amount = Math.abs(Number(newExpense.amount));
    if (!newExpense.merchant.trim()) {
      setPastPayNote('Enter the bill name.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newExpense.date)) {
      setPastPayNote('Choose the due date.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setPastPayNote('Enter the bill amount.');
      return;
    }
    const dueLater = newExpense.date > todayISO();
    setSpendingData(current => [...current, {
      merchant: newExpense.merchant.trim(),
      date: newExpense.date,
      amount: formatMoney(amount),
      description: 'bills',
      descriptionText: '',
      need: true,
      status: dueLater ? 'Upcoming' : 'Scheduled',
      recurringMonthly: !!newExpense.recurringMonthly,
      descriptionManual: true,
    }]);
    setPastPayNote('');
    setShowAddForm(false);
    setEntryKind('expense');
    setNewExpense(blankEntry());
    setPanel('bills');
  };

  const markTransferredIn = (index: number, transferredIn: boolean) => {
    rememberChange();
    setSpendingData(current => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      if (!transferredIn) {
        const next = { ...item };
        delete next.source;
        return next;
      }
      return { ...item, source: 'transfer-in', descriptionManual: true };
    }));
  };

  const uploadCsv = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadError('');
    setUploadNote('');
    setUploading(true);
    persistEnabled.current = false;
    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        const csv = await file.text();
        const result = await importCheckingCsv(csv, file.name);
        persistEnabled.current = false;
        installLedger(normalizedUsername, result.ledger);
        setSpendingData(loadExpenses(normalizedUsername));
        setStatementTransfers(loadDatedTransfers(normalizedUsername));
        setUploadNote(
          `Added ${result.added} expenses from ${file.name}. ${result.skipped} duplicates were skipped. ${result.income} deposits and ${result.transfers} savings transfers were left out of spending.`
        );
      })
      .catch((caught: unknown) => {
        setUploadError(caught instanceof Error ? caught.message : 'That CSV could not be imported.');
      })
      .finally(() => {
        setUploading(false);
      });
  };

  const closeAddForm = () => {
    setShowAddForm(false);
    setAddMenuOpen(false);
    setEntryKind('expense');
    setPastPayNote('');
  };

  const removePastPaycheck = (date: string) => {
    rememberChange();
    const next = removeRetroactivePaycheck(normalizedUsername, date);
    if (next) setPaycheckSettings(next);
  };

  const recordBalance = () => {
    rememberChange();
    const amount = Number(balanceAmount);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(balanceDate)) {
      setPastPayNote('Choose the date of this balance.');
      return;
    }
    if (!Number.isFinite(amount)) {
      setPastPayNote('Enter the current account balance.');
      return;
    }
    const next = saveBalanceSnapshot(normalizedUsername, balanceDate, amount);
    if (!next) {
      setPastPayNote('Choose the date of this balance.');
      return;
    }
    setBalanceSnapshots(next);
    setPastPayNote('');
    setBalanceDate('');
    setBalanceAmount('');
    setShowAddForm(false);
    setEntryKind('expense');
  };

  const removeBalance = (date: string) => {
    rememberChange();
    setBalanceSnapshots(removeBalanceSnapshot(normalizedUsername, date));
  };

  const balanceItems: ExpenseItem[] = balanceSnapshots.map(snap => ({
    merchant: 'Account balance',
    date: snap.date,
    amount: formatMoney(snap.amount),
    description: 'account balance',
    descriptionText: 'Balance recorded',
    need: true,
    status: 'Paid',
    source: 'balance',
  }));
  const descriptionOptions = mergeDescriptionOptions(customChoices, removedChoices);
  const matchesDescription = (description: string) =>
    selectedDescription === 'all' || description.toLowerCase() === selectedDescription;

  const recurringItems = projectedRecurringRows(spendingData);
  const billRows = spendingData
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => isStoredBill(item))
    .sort((a, b) => a.item.date.localeCompare(b.item.date) || a.item.merchant.localeCompare(b.item.merchant));
  const nextBillDue = (item: ExpenseItem): string | null => {
    const match = recurringItems.find(row => (
      row.merchant.trim().toLowerCase() === item.merchant.trim().toLowerCase()
      && Math.abs(parseMoney(row.amount) - parseMoney(item.amount)) < 0.009
    ));
    return match?.date || null;
  };
  const rowKey = (item: ExpenseItem, index: number) =>
    item.transferKey ? `transfer-${item.transferKey}` : index >= 0 ? `expense-${index}` : `${item.source || 'row'}-${item.date}-${item.merchant}-${item.amount}`;
  const importedTransfers = transferRows(statementTransfers);
  const scheduleRows = [
    ...spendingData.map((item, index) => ({ item, index })),
    ...paychecks.map(item => ({ item, index: -1 })),
    ...balanceItems.map(item => ({ item, index: -1 })),
    ...recurringItems.map(item => ({ item, index: -1 })),
    ...importedTransfers.map(item => ({ item, index: -1 })),
  ];
  const remainingByKey = estimatedRemainingByKey(
    scheduleRows.map(row => ({ key: rowKey(row.item, row.index), item: row.item }))
  );
  const displayRows = scheduleRows
    .filter(row => (selectedMonth === 'all' || getMonthYear(row.item.date) === selectedMonth) && matchesDescription(row.item.description))
    .sort((a, b) => b.item.date.localeCompare(a.item.date) || a.item.merchant.localeCompare(b.item.merchant));

  // Get all unique months from spending and the paycheck schedule
  const monthSet = new Set<string>();
  [...spendingData, ...paychecks, ...balanceItems, ...recurringItems, ...importedTransfers].forEach(exp => {
    const m = getMonthYear(exp.date);
    if (m) monthSet.add(m);
  });
  const months = Array.from(monthSet).sort().reverse(); // latest first
  const monthLabels = months.map(m => {
    const [year, month] = m.split('-');
    const d = new Date(Number(year), Number(month) - 1, 1);
    return `${d.toLocaleString('default', { month: 'long' })} ${year}`;
  });

  // Filtered data for chart
  const filteredData = spendingData.filter(exp =>
    countsAsSpending(exp)
    && (selectedMonth === 'all' || getMonthYear(exp.date) === selectedMonth)
    && matchesDescription(exp.description)
  );

  const descriptionFilters = Array.from(new Set(
    [...descriptionOptions, ...spendingData.map(item => item.description), ...paychecks.map(item => item.description), ...balanceItems.map(item => item.description), ...importedTransfers.map(item => item.description)]
      .map(value => value.trim())
      .filter(Boolean)
      .map(value => value.toLowerCase())
  )).sort((a, b) => descriptionLabel(a).localeCompare(descriptionLabel(b)));

  const saveDescriptionLists = (custom: string[], removed: string[]) => {
    rememberChange();
    storeDescriptionLists(normalizedUsername, custom, removed);
    setCustomChoices(custom);
    setRemovedChoices(removed);
  };

  const addDescriptionChoice = (label: string): string | null => {
    const trimmed = label.trim();
    if (!trimmed || trimmed.toLowerCase() === 'other') return null;
    const removed = removedChoices.filter(item => item.trim().toLowerCase() !== trimmed.toLowerCase());
    const existing = matchingChoice(trimmed, mergeDescriptionOptions(customChoices, removed));
    if (existing) {
      if (removed.length !== removedChoices.length) saveDescriptionLists(customChoices, removed);
      return existing;
    }
    saveDescriptionLists([...customChoices, trimmed], removed);
    return trimmed;
  };

  const deleteDescriptionChoice = (label: string) => {
    const key = label.trim().toLowerCase();
    if (!key || key === 'other') return;
    const custom = customChoices.filter(item => item.trim().toLowerCase() !== key);
    const removed = removedChoices.some(item => item.trim().toLowerCase() === key)
      ? removedChoices
      : [...removedChoices, key];
    saveDescriptionLists(custom, removed);
    if (selectedDescription.toLowerCase() === key) setSelectedDescription('all');
  };

  const resolvedDescription = (choice: string, otherText: string): string =>
    choice === 'Other' ? otherText.trim() || 'Other' : choice;

  // Calculate category totals for filtered data
  const categoryTotals: { [key: string]: number } = {};
  filteredData.forEach(exp => {
    const cat = exp.description.toLowerCase();
    const amt = parseMoney(exp.amount);
    categoryTotals[cat] = (categoryTotals[cat] || 0) + amt;
  });

  const categorySlices = Object.entries(categoryTotals).map(([category, value]) => ({
    label: descriptionLabel(category),
    value,
    color: descriptionStyle(category).hex,
  }));

  const handleAddExpense = () => {
    rememberChange();
    const description = resolvedDescription(newExpense.description, newExpense.descriptionText || '');
    addDescriptionChoice(description);
    const formattedExpense: ExpenseItem = {
      ...newExpense,
      description,
      descriptionText: '',
      descriptionManual: true,
      amount: `$${newExpense.amount.toFixed(2)}`,
    };
    setSpendingData([...spendingData, formattedExpense]);
    setShowAddForm(false);
    setNewExpense({
      merchant: '',
      date: '',
      amount: 0,
      description: '',
      descriptionText: '',
      need: false,
      status: 'Scheduled',
      recurringMonthly: false,
    });
  };

  const handleDelete = (index: number) => {
    rememberChange();
    setSpendingData(spendingData.filter((_, i) => i !== index));
  };

  const beginEdit = (item: ExpenseItem, index: number) => {
    const choice = matchingChoice(item.description, descriptionOptions);
    const locked = index < 0 && (item.source === 'paycheck' || item.source === 'balance');
    setEditingKey(rowKey(item, index));
    setEditExpense({ ...item, description: choice || (locked ? item.description : 'Other') });
    setEditOtherText(choice || locked ? '' : item.description);
    if (index >= 0) {
      setEditTarget({ kind: 'expense', index });
    } else if (item.source === 'recurring') {
      setEditTarget({ kind: 'recurring', source: item });
    } else if (item.source === 'paycheck') {
      setEditTarget({ kind: 'paycheck', date: item.date, added: item.descriptionText === 'Paycheck added' });
    } else if (item.source === 'balance') {
      setEditTarget({ kind: 'balance', date: item.date });
    }
  };

  const formattedEditAmount = (amount: ExpenseItem['amount']): string => (
    typeof amount === 'string' ? amount : formatMoney(parseMoney(amount))
  );

  const handleEditChange = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (!editExpense) return;
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      setEditExpense({
        ...editExpense,
        [name]: (e.target as HTMLInputElement).checked,
      });
    } else {
      setEditExpense({
        ...editExpense,
        [name]: value,
      });
    }
  };

  const handleSave = () => {
    rememberChange();
    if (!editExpense || !editTarget) return;
    const description = resolvedDescription(editExpense.description, editOtherText);
    const amount = formattedEditAmount(editExpense.amount);

    if (editTarget.kind === 'expense') {
      addDescriptionChoice(description);
      const updatedData = [...spendingData];
      const original = updatedData[editTarget.index];
      if (!original) return;
      updatedData[editTarget.index] = {
        ...original,
        merchant: editExpense.merchant,
        date: editExpense.date,
        amount,
        description,
        need: editExpense.need,
        status: editExpense.status,
        recurringMonthly: !!editExpense.recurringMonthly,
        descriptionManual: true,
      };
      setSpendingData(updatedData);
    } else if (editTarget.kind === 'recurring') {
      addDescriptionChoice(description);
      setSpendingData(updateRecurringTemplate(spendingData, editTarget.source, {
        ...editExpense,
        description,
        amount,
        recurringMonthly: !!editExpense.recurringMonthly,
      }));
    } else if (editTarget.kind === 'paycheck' && paycheckSettings) {
      const paycheckAmount = parseMoney(amount);
      if (paycheckAmount <= 0) return;
      let extraDates = [...(paycheckSettings.extraDates || [])];
      if (editTarget.added) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(editExpense.date)) return;
        extraDates = extraDates.filter(date => date !== editTarget.date);
        const alreadyScheduled = buildPaychecks(new Date(), { ...paycheckSettings, extraDates: [] })
          .some(item => item.date === editExpense.date);
        if (!alreadyScheduled && !extraDates.includes(editExpense.date)) extraDates.push(editExpense.date);
        extraDates.sort();
      }
      const next = { ...paycheckSettings, amount: paycheckAmount, extraDates };
      savePaycheckSettings(normalizedUsername, next);
      setPaycheckSettings(next);
    } else if (editTarget.kind === 'balance') {
      const balanceValue = parseMoney(amount);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(editExpense.date) || !Number.isFinite(balanceValue)) return;
      if (editExpense.date !== editTarget.date) removeBalanceSnapshot(normalizedUsername, editTarget.date);
      const saved = saveBalanceSnapshot(normalizedUsername, editExpense.date, balanceValue);
      if (!saved) return;
      setBalanceSnapshots(saved);
    } else {
      return;
    }

    setEditingKey(null);
    setEditTarget(null);
    setEditExpense(null);
    setEditOtherText('');
  };

  const handleCancel = () => {
    setEditingKey(null);
    setEditTarget(null);
    setEditExpense(null);
    setEditOtherText('');
  };

  const deleteRow = (item: ExpenseItem, index: number) => {
    rememberChange();
    if (index >= 0) {
      handleDelete(index);
    } else if (item.source === 'recurring') {
      setSpendingData(clearRecurringTemplate(spendingData, item));
    } else if (item.descriptionText === 'Paycheck added') {
      removePastPaycheck(item.date);
    } else if (item.transferKey) {
      setStatementTransfers(removeStoredTransfer(normalizedUsername, item.transferKey));
    } else if (item.source === 'balance') {
      removeBalance(item.date);
    }
    if (editingKey === rowKey(item, index)) handleCancel();
  };

  const identityLocked = editTarget?.kind === 'paycheck' || editTarget?.kind === 'balance';
  const dateLocked = editTarget?.kind === 'paycheck' && !editTarget.added;
  const statusLocked = identityLocked || editTarget?.kind === 'recurring';

  const filtersActive = selectedMonth !== 'all' || selectedDescription !== 'all';
  const activeMonthLabel = selectedMonth === 'all'
    ? ''
    : monthLabels[months.indexOf(selectedMonth)] || selectedMonth;
  const clearFilters = () => {
    setSelectedMonth('all');
    setSelectedDescription('all');
  };
  const filterChipClass = 'inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-2.5 py-1 text-sm text-gray-800 hover:bg-gray-50';
  const filterPanel = (
    <div className="mb-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen(open => !open)}
          className="btn-secondary"
        >
          {filtersOpen ? 'Hide filter' : 'Add filter'}
        </button>
        {!filtersOpen && selectedMonth !== 'all' && (
          <button type="button" className={filterChipClass} onClick={() => setSelectedMonth('all')}>
            {activeMonthLabel}
            <span aria-hidden="true">×</span>
            <span className="sr-only">Remove month filter</span>
          </button>
        )}
        {!filtersOpen && selectedDescription !== 'all' && (
          <button type="button" className={filterChipClass} onClick={() => setSelectedDescription('all')}>
            {descriptionLabel(selectedDescription)}
            <span aria-hidden="true">×</span>
            <span className="sr-only">Remove description filter</span>
          </button>
        )}
        {!filtersOpen && filtersActive && (
          <button type="button" onClick={clearFilters} className="text-sm font-medium text-gray-600 underline">
            Clear
          </button>
        )}
      </div>
      {filtersOpen && (
        <div className="mt-3 rounded-[0.75rem] border border-gray-300 bg-white p-4 shadow-[0_1px_2px_rgba(31,26,20,0.05)]">
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium text-gray-900">Month</p>
              <div className="kind-switch mt-2 mb-0" role="group" aria-label="Month">
                <button
                  type="button"
                  aria-pressed={selectedMonth === 'all'}
                  className="kind-option"
                  onClick={() => setSelectedMonth('all')}
                >
                  All months
                </button>
                {months.map((month, index) => (
                  <button
                    key={month}
                    type="button"
                    aria-pressed={selectedMonth === month}
                    className="kind-option"
                    onClick={() => setSelectedMonth(month)}
                  >
                    {monthLabels[index]}
                  </button>
                ))}
              </div>
            </div>
            <div className="max-w-xs">
              <label htmlFor="description-filter" className="block text-sm font-medium text-gray-900">Description</label>
              <select
                id="description-filter"
                aria-label="Filter by description"
                value={selectedDescription}
                onChange={event => setSelectedDescription(event.target.value)}
                className="form-input mt-2"
              >
                <option value="all">All descriptions</option>
                {descriptionFilters.map(value => (
                  <option key={value} value={value}>{descriptionLabel(value)}</option>
                ))}
              </select>
            </div>
            {filtersActive && (
              <button type="button" onClick={clearFilters} className="text-sm font-medium text-gray-600 underline">
                Clear filters
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (loadError) {
    return <p className="text-center text-red-600">{loadError}</p>;
  }
  if (!ready) {
    return <p className="text-center text-gray-600">Loading your expenses…</p>;
  }

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl text-gray-900">
            Your Expense Manager
          </h1>
          {saveError && <p className="mt-1 text-sm text-red-600">{saveError}</p>}
          {uploadNote && <p className="mt-1 text-sm text-gray-600">{uploadNote}</p>}
          {uploadError && <p className="mt-1 text-sm text-red-600">{uploadError}</p>}
        </div>
        {canUpload && (
          <label className="btn-secondary cursor-pointer text-center">
            {uploading ? 'Importing…' : 'Import CSV'}
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={uploadCsv}
              disabled={uploading}
            />
          </label>
        )}
      </div>

      <section className="mb-5 rounded-[0.75rem] border border-gray-300 bg-white p-4 shadow-[0_1px_2px_rgba(31,26,20,0.05)]" aria-labelledby="quick-actions-heading">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="quick-actions-heading" className="text-lg text-gray-900">Quick Actions</h2>
            <p className="mt-0.5 text-sm text-gray-600">Add a basic expense for today. Use Add new for bills, transfers, and other entries.</p>
          </div>
          <div className="relative" ref={addMenuRef}>
            <button
              type="button"
              aria-expanded={addMenuOpen}
              aria-haspopup="menu"
              onClick={() => setAddMenuOpen(open => !open)}
              className="btn-primary"
            >
              Add new
            </button>
            {addMenuOpen && (
              <div role="menu" className="menu-panel absolute right-0 z-40 mt-1 w-56 py-1">
                {([
                  ['expense', 'Expense'],
                  ['bill', 'Bill'],
                  ['transfer', 'Transfer'],
                  ['balance', 'Current balance reset'],
                  ['paycheck', 'Paycheck'],
                ] as [EntryKind, string][]).map(([kind, label]) => (
                  <button
                    key={kind}
                    type="button"
                    role="menuitem"
                    onClick={() => openEntry(
                      kind,
                      kind === 'bill'
                        ? { description: 'bills', need: true, status: 'Upcoming', recurringMonthly: true }
                        : undefined
                    )}
                    className="block w-full px-3 py-2 text-left text-sm text-gray-900 hover:bg-gray-100"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {QUICK_ACTIONS.map(action => (
            <button
              key={action.description}
              type="button"
              onClick={() => openQuick(action.description, action.need)}
              className="flex items-center gap-2 rounded-[0.5rem] border border-gray-300 bg-gray-50 px-3 py-3 text-left text-sm font-semibold text-gray-900 transition hover:border-gray-900 hover:bg-white"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.4rem] border border-gray-300 bg-white text-gray-800">
                {action.icon}
              </span>
              {action.label}
            </button>
          ))}
        </div>
      </section>

      {showAddForm && (
        <div className="form-panel mb-4">
          <h2 className="text-xl">{entryKind === 'paycheck' ? 'Add paycheck' : entryKind === 'bill' ? 'Add bill' : entryKind === 'transfer' ? 'Add transfer' : entryKind === 'balance' ? 'Current balance reset' : 'Add expense'}</h2>
          <div className="kind-switch" role="group" aria-label="What to add">
            {([
              ['expense', 'Expense'],
              ['bill', 'Bill'],
              ['transfer', 'Transfer'],
              ['balance', 'Current balance reset'],
              ['paycheck', 'Paycheck'],
            ] as [EntryKind, string][]).map(([kind, label]) => (
              <button
                key={kind}
                type="button"
                aria-pressed={entryKind === kind}
                onClick={() => openEntry(
                  kind,
                  kind === 'bill'
                    ? { description: 'bills', need: true, status: 'Upcoming', recurringMonthly: true }
                    : undefined
                )}
                className="kind-option"
              >
                {label}
              </button>
            ))}
          </div>
          {entryKind === 'paycheck' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {!paycheckSettings && (
                <>
                  <div>
                    <label htmlFor="paycheck-amount" className="block text-sm font-medium text-gray-700">Amount</label>
                    <input
                      id="paycheck-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={newExpense.amount || ''}
                      onChange={event => setNewExpense(current => ({ ...current, amount: parseFloat(event.target.value) }))}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm form-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="paycheck-interval" className="block text-sm font-medium text-gray-700">Every how many days</label>
                    <input
                      id="paycheck-interval"
                      type="number"
                      min="1"
                      step="1"
                      value={payInterval}
                      onChange={event => setPayInterval(event.target.value)}
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm form-input"
                    />
                    <div className="kind-switch mt-2">
                      {[{ days: '7', label: 'Weekly' }, { days: '14', label: 'Every 2 weeks' }, { days: '30', label: 'Every 30 days' }].map(preset => (
                        <button
                          key={preset.days}
                          type="button"
                          aria-pressed={payInterval === preset.days}
                          onClick={() => setPayInterval(preset.days)}
                          className="kind-option"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              <div>
                <label htmlFor="past-paycheck" className="block text-sm font-medium text-gray-700">Paycheck date</label>
                <input
                  id="past-paycheck"
                  type="date"
                  value={newExpense.date}
                  onChange={event => setNewExpense(current => ({ ...current, date: event.target.value }))}
                  className="mt-1 block rounded-md border-gray-300 shadow-sm form-input"
                />
              </div>
              <p className="md:col-span-2 text-sm text-gray-600">
                {paycheckSettings
                  ? `Adds ${formatMoney(paycheckSettings.amount)} on that date, using the amount already set for the schedule.`
                  : 'Sets how much arrives and how often, starting on that date.'}
              </p>
              {pastPayNote && <p className="md:col-span-2 text-sm text-gray-600">{pastPayNote}</p>}
            </div>
          ) : entryKind === 'transfer' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="kind-switch md:col-span-2" role="group" aria-label="Transfer direction">
                <button
                  type="button"
                  aria-pressed={transferDirection === 'in'}
                  onClick={() => setTransferDirection('in')}
                  className="kind-option"
                >
                  Transfer in
                </button>
                <button
                  type="button"
                  aria-pressed={transferDirection === 'out'}
                  onClick={() => setTransferDirection('out')}
                  className="kind-option"
                >
                  Transfer out
                </button>
              </div>
              <div>
                <label htmlFor="transfer-date" className="block text-sm font-medium text-gray-700">Date</label>
                <input
                  id="transfer-date"
                  type="date"
                  value={newExpense.date}
                  onChange={event => setNewExpense(current => ({ ...current, date: event.target.value }))}
                  className="mt-1 block w-full form-input"
                />
              </div>
              <div>
                <label htmlFor="transfer-amount" className="block text-sm font-medium text-gray-700">Amount</label>
                <input
                  id="transfer-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={newExpense.amount || ''}
                  onChange={event => setNewExpense(current => ({ ...current, amount: parseFloat(event.target.value) }))}
                  className="mt-1 block w-full form-input"
                />
              </div>
              <div>
                <label htmlFor="transfer-account" className="block text-sm font-medium text-gray-700">{transferDirection === 'in' ? 'From' : 'To'}</label>
                <input
                  id="transfer-account"
                  type="text"
                  placeholder={transferDirection === 'in' ? 'Savings or another account' : 'Savings or another account'}
                  value={newExpense.merchant}
                  onChange={event => setNewExpense(current => ({ ...current, merchant: event.target.value }))}
                  className="mt-1 block w-full form-input"
                />
              </div>
              <p className="md:col-span-2 text-sm text-gray-600">
                {transferDirection === 'in'
                  ? 'Adds this amount to the estimated balance. It stays separate from the paycheck schedule.'
                  : 'Subtracts this amount from the estimated balance. It stays out of spending categories.'}
              </p>
              {pastPayNote && <p className="md:col-span-2 text-sm text-gray-600">{pastPayNote}</p>}
            </div>
          ) : entryKind === 'bill' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label htmlFor="bill-name" className="block text-sm font-medium text-gray-700">Bill</label>
                <input
                  id="bill-name"
                  type="text"
                  placeholder="Rent, electric, phone"
                  value={newExpense.merchant}
                  onChange={event => setNewExpense(current => ({ ...current, merchant: event.target.value }))}
                  className="mt-1 block w-full form-input"
                />
              </div>
              <div>
                <label htmlFor="bill-amount" className="block text-sm font-medium text-gray-700">Amount</label>
                <input
                  id="bill-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  value={newExpense.amount || ''}
                  onChange={event => setNewExpense(current => ({ ...current, amount: parseFloat(event.target.value) }))}
                  className="mt-1 block w-full form-input"
                />
              </div>
              <div>
                <label htmlFor="bill-due" className="block text-sm font-medium text-gray-700">Due date</label>
                <input
                  id="bill-due"
                  type="date"
                  value={newExpense.date}
                  onChange={event => setNewExpense(current => ({ ...current, date: event.target.value }))}
                  className="mt-1 block w-full form-input"
                />
              </div>
              <div className="flex items-end">
                <label className="choice-row w-full">
                  <input
                    type="checkbox"
                    checked={!!newExpense.recurringMonthly}
                    onChange={event => setNewExpense(current => ({ ...current, recurringMonthly: event.target.checked }))}
                  />
                  Repeats monthly on this day
                </label>
              </div>
              <p className="md:col-span-2 text-sm text-gray-600">
                Bills show in the Bills section with their due date. A monthly bill is listed again next month unless that month already has the same bill.
              </p>
              {pastPayNote && <p className="md:col-span-2 text-sm text-gray-600">{pastPayNote}</p>}
            </div>
          ) : entryKind === 'balance' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label htmlFor="balance-date" className="block text-sm font-medium text-gray-700">Balance date</label>
                <input
                  id="balance-date"
                  type="date"
                  value={balanceDate}
                  onChange={event => setBalanceDate(event.target.value)}
                  className="mt-1 block w-full form-input"
                />
              </div>
              <div>
                <label htmlFor="balance-amount" className="block text-sm font-medium text-gray-700">Current balance</label>
                <input
                  id="balance-amount"
                  type="number"
                  step="0.01"
                  value={balanceAmount}
                  onChange={event => setBalanceAmount(event.target.value)}
                  className="mt-1 block w-full form-input"
                />
              </div>
              <p className="md:col-span-2 text-sm text-gray-600">
                Replaces the running estimate from this date forward. Later paychecks add to it, and later spending subtracts.
              </p>
              {pastPayNote && <p className="md:col-span-2 text-sm text-gray-600">{pastPayNote}</p>}
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">Merchant</label>
              <input
                type="text"
                value={newExpense.merchant}
                onChange={(e) => setNewExpense({ ...newExpense, merchant: e.target.value })}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm form-input"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Date</label>
              <input
                type="date"
                value={newExpense.date}
                onChange={(e) => setNewExpense({ ...newExpense, date: e.target.value })}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm form-input"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Amount</label>
              <input
                type="number"
                step="0.01"
                value={newExpense.amount}
                onChange={(e) => setNewExpense({ ...newExpense, amount: parseFloat(e.target.value) })}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm form-input"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Description</label>
              <div className="mt-1">
                <DescriptionField
                  required
                  value={newExpense.description}
                  otherText={newExpense.descriptionText || ''}
                  options={descriptionOptions}
                  onValueChange={value => setNewExpense(current => ({ ...current, description: value }))}
                  onOtherTextChange={value => setNewExpense(current => ({ ...current, descriptionText: value }))}
                  onAddChoice={label => {
                    const choice = addDescriptionChoice(label);
                    if (!choice) return;
                    setNewExpense(current => ({ ...current, description: choice, descriptionText: '' }));
                  }}
                  onDeleteChoice={deleteDescriptionChoice}
                />
              </div>
            </div>
            <div>
              <span className="block text-sm font-medium text-gray-700">Need</span>
              <label className="choice-row">
                <input
                  type="checkbox"
                  checked={newExpense.need}
                  onChange={(e) => setNewExpense({ ...newExpense, need: e.target.checked })}
                />
                Count this as a need
              </label>
            </div>
            <div>
              <span className="block text-sm font-medium text-gray-700">Recurring</span>
              <label className="choice-row">
                <input
                  type="checkbox"
                  checked={!!newExpense.recurringMonthly}
                  onChange={(e) => setNewExpense({ ...newExpense, recurringMonthly: e.target.checked })}
                />
                Repeats monthly
              </label>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Status</label>
              <select
                value={newExpense.status}
                onChange={(e) => setNewExpense({ ...newExpense, status: e.target.value as ExpenseItem['status'] })}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm form-input"
              >
                <option value="Scheduled">Scheduled</option>
                <option value="Pending">Pending</option>
                <option value="Upcoming">Upcoming</option>
                <option value="Paid">Paid</option>
              </select>
            </div>
          </div>
          )}
          <div className="form-actions">
            <button
              type="button"
              onClick={closeAddForm}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={entryKind === 'paycheck' ? addPastPaycheck : entryKind === 'transfer' ? addTransfer : entryKind === 'bill' ? handleAddBill : entryKind === 'balance' ? recordBalance : handleAddExpense}
              className="btn-primary"
            >
              {entryKind === 'paycheck' ? 'Add paycheck' : entryKind === 'transfer' ? (transferDirection === 'in' ? 'Add transfer in' : 'Add transfer out') : entryKind === 'bill' ? 'Add bill' : entryKind === 'balance' ? 'Record balance' : 'Add expense'}
            </button>
          </div>
        </div>
      )}

      <div className="mb-5 border-b border-gray-300" role="tablist" aria-label="Views">
        {([
          ['expenses', 'Expenses'],
          ['bills', 'Bills'],
          ['insights', 'Insights'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`view-tab-${id}`}
            aria-controls={`view-panel-${id}`}
            aria-selected={panel === id}
            onClick={() => setPanel(id)}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold ${
              panel === id
                ? 'border-gray-900 text-gray-900'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {panel === 'expenses' && (
      <div id="view-panel-expenses" role="tabpanel" aria-labelledby="view-tab-expenses">
          {filterPanel}
          {/* Table for md+ screens */}
          <div className="w-full overflow-x-auto hidden md:block">
            <table className="ledger-table min-w-full w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="py-1.5 px-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Merchant</th>
                  <th className="py-1.5 px-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                  <th className="py-1.5 px-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                  <th className="py-1.5 px-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Description</th>
                  <th className="py-1.5 px-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Need</th>
                  <th className="py-1.5 px-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="py-1.5 px-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Estimated remaining</th>
                  <th className="py-1.5 px-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {displayRows.map(({ item, index }) => (
                  <tr key={rowKey(item, index)} className="border-b">
                    {editingKey === rowKey(item, index) ? (
                      <>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Merchant</span>
                          <input
                            type="text"
                            name="merchant"
                            value={editExpense?.merchant || ''}
                            onChange={handleEditChange}
                            disabled={identityLocked}
                            className="block w-full rounded-md border-gray-300 shadow-sm form-input disabled:bg-gray-100"
                          />
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Date</span>
                          <input
                            type="date"
                            name="date"
                            value={editExpense?.date || ''}
                            onChange={handleEditChange}
                            disabled={dateLocked}
                            className="block w-full rounded-md border-gray-300 shadow-sm form-input disabled:bg-gray-100"
                          />
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Amount</span>
                          <input
                            type="text"
                            name="amount"
                            value={editExpense?.amount || ''}
                            onChange={handleEditChange}
                            className="block w-full rounded-md border-gray-300 shadow-sm form-input"
                          />
                          {editTarget?.kind === 'paycheck' && (
                            <span className="block text-xs text-gray-500 mt-1">Applies to every paycheck</span>
                          )}
                          {editTarget?.kind === 'recurring' && (
                            <span className="block text-xs text-gray-500 mt-1">Updates this monthly bill</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Description</span>
                          <DescriptionField
                            value={editExpense?.description || ''}
                            otherText={editOtherText}
                            options={descriptionOptions}
                            disabled={identityLocked}
                            onValueChange={value => setEditExpense(current => current ? { ...current, description: value } : current)}
                            onOtherTextChange={setEditOtherText}
                            onAddChoice={label => {
                              const choice = addDescriptionChoice(label);
                              if (!choice) return;
                              setEditExpense(current => current ? { ...current, description: choice } : current);
                              setEditOtherText('');
                            }}
                            onDeleteChoice={deleteDescriptionChoice}
                          />
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Need</span>
                          <input
                            type="checkbox"
                            name="need"
                            checked={!!editExpense?.need}
                            onChange={handleEditChange}
                            disabled={identityLocked}
                            className="mt-1"
                          />
                          <label className="mt-3 flex items-center gap-2 text-sm text-gray-700">
                            <input
                              type="checkbox"
                              name="recurringMonthly"
                              checked={!!editExpense?.recurringMonthly}
                              onChange={handleEditChange}
                              disabled={identityLocked}
                            />
                            Recurring
                          </label>
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Status</span>
                          <select
                            name="status"
                            value={editExpense?.status || 'Scheduled'}
                            onChange={handleEditChange}
                            disabled={statusLocked}
                            className="block w-full rounded-md border-gray-300 shadow-sm form-input disabled:bg-gray-100"
                          >
                            <option value="Scheduled">Scheduled</option>
                            <option value="Pending">Pending</option>
                            <option value="Upcoming">Upcoming</option>
                            <option value="Paid">Paid</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <RemainingAmount value={remainingByKey.get(rowKey(item, index))} />
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <div className="flex flex-col xl:flex-row space-y-2 xl:space-y-0 xl:space-x-2">
                            <button
                              type="button"
                              onClick={handleSave}
                              className="btn-primary w-full xl:w-auto"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={handleCancel}
                              className="btn-secondary w-full xl:w-auto"
                            >
                              Cancel
                            </button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Merchant</span>
                          <span className="block md:inline mt-1 md:mt-0">{item.merchant}</span>
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Date</span>
                          <span className="block md:inline mt-1 md:mt-0">{formatDateMMDDYYYY(item.date)}</span>
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Amount</span>
                          <span className={`block md:inline mt-1 md:mt-0 font-bold ${amountClass(item)}`}>{item.amount}</span>
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Description</span>
                          <span className="block md:inline mt-1 md:mt-0"><DescriptionBadge value={item.description} /></span>
                          {item.recurringMonthly && <span className="block text-xs text-gray-500">Recurring monthly</span>}
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Need</span>
                          <span className="block md:inline mt-1 md:mt-0">
                            <NeedMark need={item.need} />
                          </span>
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <span className="block md:hidden text-xs text-gray-500 font-semibold mb-1">Status</span>
                          <span className="block md:inline mt-1 md:mt-0">
                            {item.source === 'balance' ? (
                              <span className="bg-blue-500 text-white py-1 px-3 rounded">Recorded</span>
                            ) : (
                              <span className={`${statusClasses[item.status]} inline-block py-0.5 px-1.5 text-xs`}>
                                {item.status}
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <RemainingAmount value={remainingByKey.get(rowKey(item, index))} />
                        </td>
                        <td className="py-1.5 px-2 align-top">
                          <RowActions
                            onEdit={item.transferKey ? undefined : () => beginEdit(item, index)}
                            onDelete={
                              index >= 0 || item.source === 'recurring' || item.source === 'balance' || item.descriptionText === 'Paycheck added' || !!item.transferKey
                                ? () => deleteRow(item, index)
                                : undefined
                            }
                            onMarkTransferIn={
                              index >= 0 && item.source !== 'balance' && item.source !== 'recurring'
                                ? () => markTransferredIn(index, item.source !== 'transfer-in')
                                : undefined
                            }
                            transferInLabel={item.source === 'transfer-in' ? 'Count as spending' : 'Transferred in'}
                          />
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Card layout for small screens */}
          <div className="block md:hidden space-y-2">
            {displayRows.map(({ item, index }) => (
              <div key={rowKey(item, index)} className="sheet p-3">
                {editingKey === rowKey(item, index) ? (
                  <>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Merchant</span>
                      <input
                        type="text"
                        name="merchant"
                        value={editExpense?.merchant || ''}
                        onChange={handleEditChange}
                        disabled={identityLocked}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm form-input disabled:bg-gray-100"
                      />
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Date</span>
                      <input
                        type="date"
                        name="date"
                        value={editExpense?.date || ''}
                        onChange={handleEditChange}
                        disabled={dateLocked}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm form-input disabled:bg-gray-100"
                      />
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Amount</span>
                      <input
                        type="text"
                        name="amount"
                        value={editExpense?.amount || ''}
                        onChange={handleEditChange}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm form-input"
                      />
                      {editTarget?.kind === 'paycheck' && (
                        <span className="block text-xs text-gray-500 mt-1">Applies to every paycheck</span>
                      )}
                      {editTarget?.kind === 'recurring' && (
                        <span className="block text-xs text-gray-500 mt-1">Updates this monthly bill</span>
                      )}
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Description</span>
                      <div className="mt-1">
                        <DescriptionField
                          value={editExpense?.description || ''}
                          otherText={editOtherText}
                          options={descriptionOptions}
                          disabled={identityLocked}
                          onValueChange={value => setEditExpense(current => current ? { ...current, description: value } : current)}
                          onOtherTextChange={setEditOtherText}
                          onAddChoice={label => {
                            const choice = addDescriptionChoice(label);
                            if (!choice) return;
                            setEditExpense(current => current ? { ...current, description: choice } : current);
                            setEditOtherText('');
                          }}
                          onDeleteChoice={deleteDescriptionChoice}
                        />
                      </div>
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Need</span>
                      <input
                        type="checkbox"
                        name="need"
                        checked={!!editExpense?.need}
                        onChange={handleEditChange}
                        disabled={identityLocked}
                        className="mt-1"
                      />
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Recurring</span>
                      <label className="mt-1 flex items-center gap-2 text-sm text-gray-700">
                        <input
                          type="checkbox"
                          name="recurringMonthly"
                          checked={!!editExpense?.recurringMonthly}
                          onChange={handleEditChange}
                          disabled={identityLocked}
                        />
                        Repeats monthly
                      </label>
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Status</span>
                      <select
                        name="status"
                        value={editExpense?.status || 'Scheduled'}
                        onChange={handleEditChange}
                        disabled={statusLocked}
                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm form-input disabled:bg-gray-100"
                      >
                        <option value="Scheduled">Scheduled</option>
                        <option value="Pending">Pending</option>
                        <option value="Upcoming">Upcoming</option>
                        <option value="Paid">Paid</option>
                      </select>
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Estimated remaining</span>
                      <RemainingAmount value={remainingByKey.get(rowKey(item, index))} />
                    </div>
                    <div className="flex space-x-2 mt-4">
                      <button
                        type="button"
                        onClick={handleSave}
                        className="btn-primary w-full"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={handleCancel}
                        className="btn-secondary w-full"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Merchant</span>
                      <div className="font-medium text-gray-900">{item.merchant}</div>
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Date</span>
                      <div className="font-medium text-gray-900">{formatDateMMDDYYYY(item.date)}</div>
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Amount</span>
                      <div className={`font-bold ${amountClass(item)}`}>{item.amount}</div>
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Description</span>
                      <DescriptionBadge value={item.description} />
                      {item.recurringMonthly && <div className="text-xs text-gray-500">Recurring monthly</div>}
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Need</span>
                      <div>
                        <NeedMark need={item.need} />
                      </div>
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Status</span>
                      <div>
                        {item.source === 'balance' ? (
                          <span className="bg-blue-500 text-white py-1 px-3 rounded">Recorded</span>
                        ) : (
                          <span className={`${statusClasses[item.status]} inline-block py-0.5 px-1.5 text-xs`}>
                            {item.status}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mb-2">
                      <span className="text-xs text-gray-500 font-semibold">Estimated remaining</span>
                      <RemainingAmount value={remainingByKey.get(rowKey(item, index))} />
                    </div>
                    <div className="flex justify-end mt-2">
                      <RowActions
                        onEdit={item.transferKey ? undefined : () => beginEdit(item, index)}
                        onDelete={
                          index >= 0 || item.source === 'recurring' || item.source === 'balance' || item.descriptionText === 'Paycheck added' || !!item.transferKey
                            ? () => deleteRow(item, index)
                            : undefined
                        }
                        onMarkTransferIn={
                          index >= 0 && item.source !== 'balance' && item.source !== 'recurring'
                            ? () => markTransferredIn(index, item.source !== 'transfer-in')
                            : undefined
                        }
                        transferInLabel={item.source === 'transfer-in' ? 'Count as spending' : 'Transferred in'}
                      />
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
      </div>
      )}

      {panel === 'bills' && (
        <div id="view-panel-bills" role="tabpanel" aria-labelledby="view-tab-bills">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl text-gray-900">Bills</h2>
              <p className="text-sm text-gray-600">Due dates for bills and anything set to repeat each month.</p>
            </div>
            <button
              type="button"
              onClick={() => openEntry('bill', { description: 'bills', need: true, status: 'Upcoming', recurringMonthly: true })}
              className="btn-primary"
            >
              Add bill
            </button>
          </div>
          {billRows.length === 0 ? (
            <p className="text-sm text-gray-600">No bills yet. Add one with a name, amount, and due date.</p>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="ledger-table min-w-full w-full text-sm">
                <thead>
                  <tr>
                    <th className="py-1.5 px-2 text-left">Bill</th>
                    <th className="py-1.5 px-2 text-left">Amount</th>
                    <th className="py-1.5 px-2 text-left">Due date</th>
                    <th className="py-1.5 px-2 text-left">Repeats</th>
                    <th className="py-1.5 px-2 text-left">Status</th>
                    <th className="py-1.5 px-2 text-left">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {billRows.map(({ item, index }) => {
                    const upcoming = item.recurringMonthly ? nextBillDue(item) : null;
                    return (
                      <tr key={rowKey(item, index)}>
                        <td className="py-1.5 px-2">{item.merchant}</td>
                        <td className="py-1.5 px-2 font-medium">{item.amount}</td>
                        <td className="py-1.5 px-2">
                          {formatDateMMDDYYYY(item.date)}
                          {item.recurringMonthly && (
                            <span className="block text-xs text-gray-600">
                              Day {Number(item.date.slice(8, 10))} each month
                              {upcoming ? ` · next ${formatDateMMDDYYYY(upcoming)}` : ''}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">{item.recurringMonthly ? 'Monthly' : 'Once'}</td>
                        <td className="py-1.5 px-2">
                          <span className={`${statusClasses[item.status]} inline-block py-0.5 px-1.5 text-xs`}>{item.status}</span>
                        </td>
                        <td className="py-1.5 px-2">
                          <RowActions
                            onEdit={() => beginEdit(item, index)}
                            onDelete={() => deleteRow(item, index)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {panel === 'insights' && (
        <div id="view-panel-insights" role="tabpanel" aria-labelledby="view-tab-insights" className="space-y-6">
          <div>
            <h2 className="text-xl mb-3">Spending by category</h2>
            {filterPanel}
            <div className="max-w-sm">
              <CategoryPie slices={categorySlices} />
            </div>
          </div>
          {suggestion && (
            <div className="note text-sm">
              <strong>Note:</strong> {suggestion}
              <button className="ml-3 text-sm underline" onClick={() => setSuggestion(null)}>Dismiss</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ExpenseTracker; 
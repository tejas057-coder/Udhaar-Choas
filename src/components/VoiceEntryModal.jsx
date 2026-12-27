import { useState, useEffect, useRef } from 'react';
import { Mic, Square, AlertCircle, ArrowRight, RotateCcw, Users } from 'lucide-react';
import Modal from './Modal';
import {
  createSpeechRecognition,
  isSpeechRecognitionSupported,
  parseVoiceCommand,
} from '../utils/voiceParser';
import {
  addDaysISO,
  formatINR,
  formatPhoneDisplay,
  normalizeIndianPhone,
  todayISO,
  validateIndianPhone,
} from '../utils/format';

const SAMPLE_COMMANDS = [
  'Add due on Hitesh birthday of rupees 7000',
  'Samrudhi ke naam par 500 rupaye udhaar add karo',
  'Nipul paid 1500 rupees',
  'Shikant ne dedh hazaar payment kiya',
];

export default function VoiceEntryModal({
  isOpen,
  onClose,
  customers,
  onSaveTransaction,
  onCreateCustomerAndSave,
  onSwitchToManual,
}) {
  const supported = isSpeechRecognitionSupported();
  const [lang, setLang] = useState('hi-IN');
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [speechError, setSpeechError] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [step, setStep] = useState('record'); // 'record' | 'confirm'

  // Parsed metadata for confirmation UI
  const [candidateCustomers, setCandidateCustomers] = useState([]);
  const [parseIssues, setParseIssues] = useState([]);

  // Editable confirmation state
  const [type, setType] = useState('udhaar');
  const [customerMode, setCustomerMode] = useState('existing'); // 'existing' | 'new'
  const [customerId, setCustomerId] = useState('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState(addDaysISO(30));
  const [note, setNote] = useState('');
  const [formErrors, setFormErrors] = useState({});

  const recognitionRef = useRef(null);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopListening();
      setStep('record');
      setTranscript('');
      setSpeechError('');
      setPermissionDenied(false);
      setCandidateCustomers([]);
      setParseIssues([]);
      setFormErrors({});
    }
    return () => stopListening();
  }, [isOpen]);

  const applyParsedTranscript = (text) => {
    const cleanText = String(text || '').trim();
    if (!cleanText) {
      setSpeechError('Please speak or type a command first.');
      return;
    }

    const parsed = parseVoiceCommand(cleanText, customers);

    if (parsed.isLikelyInvalid) {
      setSpeechError(
        'Could not understand a customer name or amount. Try saying: "Rahul ke naam par 500 rupaye udhaar add karo" or enter manually.'
      );
      return;
    }

    setSpeechError('');
    setTranscript(cleanText);
    setType(parsed.type);
    setAmount(parsed.amount);
    setDate(todayISO());
    setDueDate(addDaysISO(30));
    setNote(parsed.note || '');
    setCandidateCustomers(parsed.candidateCustomers || []);
    setParseIssues(parsed.issues || []);
    setFormErrors({});

    if (parsed.hasMultipleMatches) {
      // Do NOT auto-select when multiple customers match — let user choose explicitly
      setCustomerMode('existing');
      setCustomerId('');
      setNewCustomerName('');
    } else if (parsed.matchedCustomer) {
      setCustomerMode('existing');
      setCustomerId(parsed.matchedCustomer.id);
      setNewCustomerName('');
    } else if (parsed.customerName) {
      setCustomerMode('new');
      setCustomerId('');
      setNewCustomerName(parsed.customerName);
      setNewCustomerPhone('');
    } else {
      setCustomerMode('existing');
      setCustomerId('');
      setNewCustomerName('');
    }

    setStep('confirm');
  };

  const handleStartListening = () => {
    if (!supported) {
      setSpeechError(
        'Voice recognition is not supported in this browser. Type your command below or switch to manual entry.'
      );
      return;
    }

    setSpeechError('');
    setPermissionDenied(false);
    setTranscript('');

    const recognition = createSpeechRecognition(lang);
    if (!recognition) {
      setSpeechError('Could not initialize voice recognition. Please use manual entry.');
      return;
    }

    recognitionRef.current = recognition;
    let finalText = '';
    let latestTranscript = '';

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += piece;
        } else {
          interim += piece;
        }
      }
      latestTranscript = (finalText + interim).trim();
      setTranscript(latestTranscript);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setPermissionDenied(true);
        setSpeechError(
          'Microphone permission was blocked. Allow microphone access in your browser address bar, or use manual entry below.'
        );
      } else if (event.error === 'audio-capture') {
        setSpeechError('No working microphone was found on this device. Please type your command or enter manually.');
      } else if (event.error === 'no-speech') {
        setSpeechError('No speech detected. Speak clearly closer to the mic and try again.');
      } else if (event.error === 'network') {
        setSpeechError('Network error during voice recognition. Type your command below or use manual entry.');
      } else if (event.error !== 'aborted') {
        setSpeechError('Voice recognition stopped unexpectedly. Please try again or enter manually.');
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
      const result = (finalText || latestTranscript).trim();
      if (result) {
        applyParsedTranscript(result);
      }
    };

    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setSpeechError('Unable to access microphone right now. Please try again or use manual entry.');
    }
  };

  const handleConfirmSave = (e) => {
    e.preventDefault();
    const errs = {};

    const numAmt = parseFloat(amount);
    if (!amount || Number.isNaN(numAmt) || numAmt <= 0) {
      errs.amount = 'Enter a valid amount greater than ₹0.';
    } else if (numAmt > 10000000) {
      errs.amount = 'Amount seems unusually high. Please double-check.';
    }

    if (customerMode === 'existing' && !customerId) {
      errs.customerId = 'Select an existing customer or create a new one.';
    }

    if (customerMode === 'new') {
      if (!newCustomerName.trim() || newCustomerName.trim().length < 2) {
        errs.newCustomerName = 'Enter the new customer name (at least 2 characters).';
      }
      const normalized = normalizeIndianPhone(newCustomerPhone);
      if (newCustomerPhone.trim() && !validateIndianPhone(normalized)) {
        errs.newCustomerPhone = 'Enter a valid 10-digit mobile number or leave blank.';
      }
    }

    if (type === 'udhaar' && dueDate && dueDate < date) {
      errs.dueDate = 'Due date cannot be before the transaction date.';
    }

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    const txnPayload = {
      type,
      amount: Number(numAmt.toFixed(2)),
      date,
      dueDate: type === 'udhaar' ? dueDate || addDaysISO(30, date) : null,
      note: note.trim(),
      source: 'voice',
    };

    if (customerMode === 'existing') {
      onSaveTransaction({ ...txnPayload, customerId });
    } else {
      onCreateCustomerAndSave(
        {
          name: newCustomerName.trim(),
          phone: newCustomerPhone.trim() ? normalizeIndianPhone(newCustomerPhone) : '',
          address: '',
          note: 'Added via Voice Entry',
        },
        txnPayload
      );
    }
    onClose();
  };

  const handleManualFallback = () => {
    onClose();
    onSwitchToManual();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={step === 'record' ? 'Voice-Based Udhaar Entry' : 'Confirm Voice Entry'}
      subtitle={
        step === 'record'
          ? 'Speak naturally in Hindi, English, or Hinglish.'
          : 'Review and edit the extracted details before saving.'
      }
      maxWidth="max-w-lg"
    >
      {step === 'record' ? (
        <div className="space-y-5">
          {/* Language selector */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#646B66]">Recognition Language</span>
            <div className="flex rounded-md border border-[#E5E2DC] bg-[#F7F6F2] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setLang('hi-IN')}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  lang === 'hi-IN'
                    ? 'bg-white text-[#1E4D3B] shadow-xs'
                    : 'text-[#646B66] hover:text-[#1F2421]'
                }`}
              >
                Hindi / Hinglish
              </button>
              <button
                type="button"
                onClick={() => setLang('en-IN')}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  lang === 'en-IN'
                    ? 'bg-white text-[#1E4D3B] shadow-xs'
                    : 'text-[#646B66] hover:text-[#1F2421]'
                }`}
              >
                English (IN)
              </button>
            </div>
          </div>

          {!supported && (
            <div className="flex items-start gap-2.5 rounded-md border border-[#FDE4B8] bg-[#FEF7EC] px-3.5 py-3 text-xs text-[#9A5B13]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p>
                  Your browser does not support the Web Speech API. Type a command below or switch to manual entry.
                </p>
                <button
                  type="button"
                  onClick={handleManualFallback}
                  className="mt-1.5 font-semibold underline hover:text-[#78460C]"
                >
                  Open manual entry form
                </button>
              </div>
            </div>
          )}

          {/* Microphone area */}
          <div className="flex flex-col items-center justify-center rounded-lg border border-[#ECEAE4] bg-[#F7F6F2] px-4 py-5 text-center">
            <button
              type="button"
              onClick={isListening ? stopListening : handleStartListening}
              disabled={!supported}
              className={`flex h-16 w-16 items-center justify-center rounded-full border-4 transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                isListening
                  ? 'border-[#FECDCA] bg-[#B42318] text-white'
                  : 'border-[#DDE9E3] bg-[#1E4D3B] text-white hover:bg-[#163A2C]'
              }`}
              aria-label={isListening ? 'Stop recording' : 'Start recording'}
            >
              {isListening ? (
                <Square className="h-7 w-7 fill-current" />
              ) : (
                <Mic className="h-8 w-8" />
              )}
            </button>
            <div aria-hidden="true" className={isListening?'wave recording':'wave'}>
              {Array.from({length:41},(_,i)=><i key={i} style={{animationDelay:-i*0.37+'s',height:4+Math.abs(Math.sin(i*2.4))*19+'px'}}/>)}
            </div>
            <p aria-live="polite" className="text-sm font-medium">
              {isListening ? 'Listening… Tap to stop' : 'Tap microphone to speak'}
            </p>
            <p className="mt-1 text-xs text-[#646B66]">
              Supports spoken numbers like “dedh hazaar” or “paanch sau”
            </p>

            {transcript && (
              <div className="mt-4 w-full rounded-md border border-[#E5E2DC] bg-white px-3.5 py-2.5 text-left text-sm text-[#1F2421]">
                {transcript}
              </div>
            )}

            {speechError && (
              <div className="mt-3 w-full rounded-md border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2.5 text-left text-xs text-[#B42318]">
                <p>{speechError}</p>
                {permissionDenied && (
                  <button
                    type="button"
                    onClick={handleManualFallback}
                    className="mt-1.5 font-semibold underline"
                  >
                    Switch to manual entry
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Type command fallback */}
          <div>
            <label htmlFor="voice-text-input" className="block text-xs font-medium text-[#646B66]">
              Or type a command in Hindi, English, or Hinglish
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="voice-text-input"
                type="text"
                value={transcript}
                onChange={(e) => {
                  setTranscript(e.target.value);
                  if (speechError) setSpeechError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && transcript.trim()) {
                    e.preventDefault();
                    applyParsedTranscript(transcript);
                  }
                }}
                placeholder="Rahul ke naam par 500 rupaye udhaar add karo"
                className="flex-1 rounded-md border border-[#E5E2DC] bg-white px-3 py-2 text-sm text-[#1F2421] outline-none placeholder:text-[#9AA09C] focus:border-[#1E4D3B]"
              />
              <button
                type="button"
                disabled={!transcript.trim()}
                onClick={() => applyParsedTranscript(transcript)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1E4D3B] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#163A2C] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Parse
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Sample chips */}
          <div>
            <p className="text-xs font-medium text-[#646B66]">Try a sample command</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SAMPLE_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => applyParsedTranscript(cmd)}
                  className="rounded border border-[#E5E2DC] bg-white px-2.5 py-1 text-left text-xs text-[#1F2421] transition-colors hover:border-[#1E4D3B] hover:bg-[#EDF3F0]"
                >
                  “{cmd}”
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[#ECEAE4] pt-4">
            <button
              type="button"
              onClick={handleManualFallback}
              className="text-xs font-medium text-[#1E4D3B] hover:underline"
            >
              Use manual entry instead
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#E5E2DC] bg-white px-4 py-2 text-sm font-medium text-[#1F2421] hover:bg-[#F7F6F2]"
            >
              Close
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleConfirmSave} className="space-y-4" noValidate>
          {/* Heard transcript box */}
          <div className="rounded-md border border-[#ECEAE4] bg-[#F7F6F2] px-3.5 py-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#646B66]">
                Recognized Command
              </span>
              <button
                type="button"
                onClick={() => setStep('record')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1E4D3B] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Speak again
              </button>
            </div>
            <p className="mt-1 text-sm text-[#1F2421]">“{transcript}”</p>
          </div>

          {/* Parse warnings/notes */}
          {parseIssues.length > 0 && (
            <div className="rounded-md border border-[#FDE4B8] bg-[#FEF7EC] px-3.5 py-2.5 text-xs text-[#9A5B13]">
              <ul className="space-y-1">
                {parseIssues.map((issue, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{issue}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Disambiguation for similar customer names */}
          {candidateCustomers.length > 1 && customerMode === 'existing' && (
            <div className="rounded-md border border-[#C9DDD4] bg-[#EDF3F0] p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-[#1E4D3B]">
                <Users className="h-3.5 w-3.5" />
                Similar customers found — select one:
              </p>
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {candidateCustomers.map((cand) => {
                  const selected = customerId === cand.id;
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => {
                        setCustomerId(cand.id);
                        setFormErrors((prev) => ({ ...prev, customerId: '' }));
                      }}
                      className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                        selected
                          ? 'border-[#1E4D3B] bg-white font-medium text-[#1F2421]'
                          : 'border-[#C9DDD4] bg-white/70 text-[#555B57] hover:bg-white'
                      }`}
                    >
                      <p className="truncate font-medium text-[#1F2421]">{cand.name}</p>
                      <p className="mt-0.5 text-[11px] text-[#646B66] tabular-nums">
                        {cand.phone ? formatPhoneDisplay(cand.phone) : 'No phone'}
                        {cand.balance > 0 ? ` • Due ${formatINR(cand.balance)}` : ''}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Transaction Type */}
          <div className="grid grid-cols-2 rounded-md border border-[#E5E2DC] bg-[#F7F6F2] p-1">
            <button
              type="button"
              onClick={() => setType('udhaar')}
              className={`rounded py-1.5 text-sm font-medium transition-colors ${
                type === 'udhaar'
                  ? 'bg-white text-[#B42318] shadow-xs'
                  : 'text-[#646B66] hover:text-[#1F2421]'
              }`}
            >
              Udhaar (Debit)
            </button>
            <button
              type="button"
              onClick={() => setType('payment')}
              className={`rounded py-1.5 text-sm font-medium transition-colors ${
                type === 'payment'
                  ? 'bg-white text-[#1E4D3B] shadow-xs'
                  : 'text-[#646B66] hover:text-[#1F2421]'
              }`}
            >
              Payment (Credit)
            </button>
          </div>

          {/* Customer matching */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-[#1F2421]">Customer</label>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setCustomerMode('existing')}
                  className={`font-medium ${
                    customerMode === 'existing'
                      ? 'text-[#1E4D3B] underline'
                      : 'text-[#646B66] hover:text-[#1F2421]'
                  }`}
                >
                  Existing
                </button>
                <span className="text-[#D5D1C8]">|</span>
                <button
                  type="button"
                  onClick={() => setCustomerMode('new')}
                  className={`font-medium ${
                    customerMode === 'new'
                      ? 'text-[#1E4D3B] underline'
                      : 'text-[#646B66] hover:text-[#1F2421]'
                  }`}
                >
                  Create New
                </button>
              </div>
            </div>

            {customerMode === 'existing' ? (
              <div>
                <select
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value);
                    setFormErrors((prev) => ({ ...prev, customerId: '' }));
                  }}
                  className={`w-full rounded-md border px-3 py-2 text-sm text-[#1F2421] outline-none focus:border-[#1E4D3B] ${
                    formErrors.customerId ? 'border-[#B42318]' : 'border-[#E5E2DC]'
                  }`}
                >
                  <option value="">Select customer…</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.balance > 0 ? ` — Due ${formatINR(c.balance)}` : ''}
                    </option>
                  ))}
                </select>
                {formErrors.customerId && (
                  <p className="mt-1 text-xs text-[#B42318]">{formErrors.customerId}</p>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <input
                    type="text"
                    value={newCustomerName}
                    onChange={(e) => {
                      setNewCustomerName(e.target.value);
                      setFormErrors((prev) => ({ ...prev, newCustomerName: '' }));
                    }}
                    placeholder="New customer name"
                    className={`w-full rounded-md border px-3 py-2 text-sm text-[#1F2421] outline-none focus:border-[#1E4D3B] ${
                      formErrors.newCustomerName ? 'border-[#B42318]' : 'border-[#E5E2DC]'
                    }`}
                  />
                  {formErrors.newCustomerName && (
                    <p className="mt-1 text-xs text-[#B42318]">{formErrors.newCustomerName}</p>
                  )}
                </div>
                <div>
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={newCustomerPhone}
                    onChange={(e) => {
                      setNewCustomerPhone(e.target.value);
                      setFormErrors((prev) => ({ ...prev, newCustomerPhone: '' }));
                    }}
                    placeholder="Mobile (optional)"
                    className={`w-full rounded-md border px-3 py-2 text-sm text-[#1F2421] outline-none focus:border-[#1E4D3B] ${
                      formErrors.newCustomerPhone ? 'border-[#B42318]' : 'border-[#E5E2DC]'
                    }`}
                  />
                  {formErrors.newCustomerPhone && (
                    <p className="mt-1 text-xs text-[#B42318]">{formErrors.newCustomerPhone}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Amount */}
          <div>
            <label htmlFor="voice-amount" className="block text-sm font-medium text-[#1F2421]">
              Amount (INR) <span className="text-[#B42318]">*</span>
            </label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-[#646B66]">
                ₹
              </span>
              <input
                id="voice-amount"
                type="number"
                step="any"
                min="1"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setFormErrors((prev) => ({ ...prev, amount: '' }));
                }}
                className={`w-full rounded-md border py-2 pl-7 pr-3 text-base font-medium text-[#1F2421] tabular-nums outline-none focus:border-[#1E4D3B] ${
                  formErrors.amount ? 'border-[#B42318]' : 'border-[#E5E2DC]'
                }`}
              />
            </div>
            {formErrors.amount && (
              <p className="mt-1 text-xs text-[#B42318]">{formErrors.amount}</p>
            )}
          </div>

          {/* Dates */}
          <div className={`grid gap-3 ${type === 'udhaar' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div>
              <label htmlFor="voice-date" className="block text-xs font-medium text-[#646B66]">
                Date
              </label>
              <input
                id="voice-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#E5E2DC] px-3 py-2 text-sm text-[#1F2421] outline-none focus:border-[#1E4D3B]"
              />
            </div>
            {type === 'udhaar' && (
              <div>
                <label htmlFor="voice-due" className="block text-xs font-medium text-[#646B66]">
                  Due Date
                </label>
                <input
                  id="voice-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#E5E2DC] px-3 py-2 text-sm text-[#1F2421] outline-none focus:border-[#1E4D3B]"
                />
                {formErrors.dueDate && (
                  <p className="mt-1 text-xs text-[#B42318]">{formErrors.dueDate}</p>
                )}
              </div>
            )}
          </div>

          {/* Note */}
          <div>
            <label htmlFor="voice-note" className="block text-xs font-medium text-[#646B66]">
              Note
            </label>
            <input
              id="voice-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#E5E2DC] px-3 py-2 text-sm text-[#1F2421] outline-none focus:border-[#1E4D3B]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#ECEAE4] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#E5E2DC] bg-white px-4 py-2 text-sm font-medium text-[#1F2421] hover:bg-[#F7F6F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`rounded-md px-4 py-2 text-sm font-medium text-white transition-colors ${
                type === 'udhaar'
                  ? 'bg-[#B42318] hover:bg-[#931C13]'
                  : 'bg-[#1E4D3B] hover:bg-[#163A2C]'
              }`}
            >
              Confirm & Save
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

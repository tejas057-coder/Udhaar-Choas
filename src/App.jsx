import LedgerChat from './components/LedgerChat';
import {motion} from 'framer-motion';
import {Skeleton} from './components/UI';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { Settings, BookOpen, Plus, RefreshCw, AlertCircle } from 'lucide-react';
import Sidebar from './components/Sidebar';
import DashboardView from './components/DashboardView';
import CustomersView from './components/CustomersView';
import CustomerDetailView from './components/CustomerDetailView';
import TransactionsView from './components/TransactionsView';
import RecoveryView from './components/RecoveryView';
import CustomerModal from './components/CustomerModal';
import TransactionModal from './components/TransactionModal';
import VoiceEntryModal from './components/VoiceEntryModal';
import ReminderModal from './components/ReminderModal';
import ShopSettingsModal from './components/ShopSettingsModal';
import ConfirmDialog from './components/ConfirmDialog';
import Toast from './components/Toast';
import { api } from './utils/api';
import { computeCustomerSummary, computeDashboardStats } from './utils/ledger';
import { formatINR } from './utils/format';
import AuthPanel from './components/AuthPanel';

export default function App() {
  const [store, setStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(null);
  const [authenticated, setAuthenticated] = useState(Boolean(localStorage.getItem('udhaarease_auth_token')));
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);

  // Modals
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);

  const [txnModalState, setTxnModalState] = useState({
    isOpen: false,
    type: 'udhaar',
    customerId: '',
  });

  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [reminderCustomer, setReminderCustomer] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [toast, setToast] = useState(null);

  const dismissToast = useCallback(()=>setToast(null),[]);
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  // Load everything from MongoDB Atlas via Express API
  const loadFromServer = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const data = await api.bootstrap();
      setStore({
        dbMode: data.dbMode || 'mongodb_atlas',
        emailConfigured: Boolean(data.emailConfigured),
        shopName: data.shopProfile?.name || 'UdhaarEase Store',
        shopProfile: data.shopProfile,
        customers: data.customers || [],
        transactions: data.transactions || [],
        reminderHistory: data.reminderHistory || [],
        shop: data.shop || null,
      });
    } catch (err) {
      if (err.status === 401) {
        api.logout();
        setAuthenticated(false);
        setStore(null);
        setLoading(false);
        return;
      }
      setApiError(
        err.message ||
          'Cannot connect to the UdhaarEase backend API. Make sure .env has a valid MONGODB_URI and run "npm run server".'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated) loadFromServer();
    else setLoading(false);
  }, [loadFromServer, authenticated]);

  // Derived summaries (computed dynamically from MongoDB records)
  const customerSummaries = useMemo(() => {
    if (!store) return [];
    return store.customers.map((c) => computeCustomerSummary(c, store.transactions));
  }, [store?.customers, store?.transactions]);

  const customerMap = useMemo(() => {
    const map = {};
    for (const c of customerSummaries) {
      map[c.id] = c;
    }
    return map;
  }, [customerSummaries]);

  const stats = useMemo(() => {
    if (!store) {
      return {
        totalOutstanding: 0,
        totalCollected: 0,
        overdueAmount: 0,
        customerCount: 0,
        activeDueCustomers: 0,
        overdueCustomers: 0,
        paymentCount: 0,
      };
    }
    return computeDashboardStats(customerSummaries, store.transactions);
  }, [store?.transactions, customerSummaries]);

  const recentTransactions = useMemo(() => {
    if (!store) return [];
    return [...store.transactions]
      .sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        if (cmp !== 0) return cmp;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      })
      .slice(0, 7);
  }, [store?.transactions]);

  const priorityCustomers = useMemo(() => {
    return customerSummaries
      .filter((c) => c.balance > 0)
      .sort((a, b) => Number(b.isOverdue) - Number(a.isOverdue) || b.priorityScore - a.priorityScore || b.balance - a.balance)
      .slice(0, 5);
  }, [customerSummaries]);

  const selectedCustomer = selectedCustomerId ? customerMap[selectedCustomerId] || null : null;

  // Navigation
  const handleNavigate = (tab) => {
    setActiveTab(tab);
    setSelectedCustomerId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCustomer = (customerId) => {
    setSelectedCustomerId(customerId);
    setActiveTab('customers');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Customer CRUD (MongoDB API)
  const handleSaveCustomer = async (payload) => {
    try {
      if (payload.id) {
        const updated = await api.updateCustomer(payload.id, {
          name: payload.name,
          phone: payload.phone,
          email: payload.email,
          address: payload.address,
          note: payload.note,
        });
        setStore((prev) => ({
          ...prev,
          customers: prev.customers.map((c) => (c.id === updated.id ? updated : c)),
        }));
        showToast(`Updated ${updated.name}`);
      } else {
        const created = await api.createCustomer({
          name: payload.name,
          phone: payload.phone,
          email: payload.email,
          address: payload.address,
          note: payload.note,
        });
        setStore((prev) => ({
          ...prev,
          customers: [...prev.customers, created],
        }));
        showToast(`Added ${created.name}`);
      }
    } catch (err) {
      showToast(err.message || 'Failed to save customer', 'error');
    }
  };

  const handleDeleteCustomer = async (customerId) => {
    const custName = customerMap[customerId]?.name || 'Customer';
    try {
      await api.deleteCustomer(customerId);
      setStore((prev) => ({
        ...prev,
        customers: prev.customers.filter((c) => c.id !== customerId),
        transactions: prev.transactions.filter((t) => t.customerId !== customerId),
        reminderHistory: prev.reminderHistory.filter((r) => r.customerId !== customerId),
      }));
      setSelectedCustomerId(null);
      showToast(`Deleted ${custName}`);
    } catch (err) {
      showToast(err.message || 'Failed to delete customer', 'error');
    }
  };

  // Transactions CRUD (MongoDB API)
  const handleSaveTransaction = async (payload) => {
    try {
      const created = await api.createTransaction({
        customerId: payload.customerId,
        type: payload.type,
        amount: payload.amount,
        date: payload.date,
        dueDate: payload.dueDate,
        note: payload.note,
        source: payload.source || 'manual',
      });
      setStore((prev) => ({
        ...prev,
        transactions: [created, ...prev.transactions],
      }));
      const custName = customerMap[payload.customerId]?.name || 'customer';
      showToast(
        payload.type === 'udhaar'
          ? `Added ${formatINR(payload.amount)} udhaar for ${custName}`
          : `Recorded ${formatINR(payload.amount)} payment from ${custName}`
      );
    } catch (err) {
      showToast(err.message || 'Failed to save transaction', 'error');
      return false;
    }
  };

  const handleCreateCustomerAndSaveTxn = async (customerPayload, txnPayload) => {
    try {
      const { customer, transaction } = await api.createCustomerWithTransaction(
        customerPayload,
        txnPayload
      );
      setStore((prev) => ({
        ...prev,
        customers: [...prev.customers, customer],
        transactions: [transaction, ...prev.transactions],
      }));
      showToast(
        `Created ${customer.name} and saved ${formatINR(transaction.amount)} ${transaction.type}`
      );
    } catch (err) {
      showToast(err.message || 'Failed to save voice entry', 'error');
    }
  };

  const handleDeleteTransaction = async (txnId) => {
    try {
      await api.deleteTransaction(txnId);
      setStore((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== txnId),
      }));
      showToast('Transaction deleted');
    } catch (err) {
      showToast(err.message || 'Failed to delete transaction', 'error');
    }
  };

  const handleSaveCustomerEmail = async (customer, email) => {
    const updated = await api.updateCustomer(customer.id, {
      name: customer.name,
      phone: customer.phone || '',
      email,
      address: customer.address || '',
      note: customer.note || '',
    });
    setStore((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === updated.id ? updated : c)),
    }));
    showToast(`Saved email for ${updated.name}`);
  };

  const handleToggleConsent = async (customerId, consent) => {
    try {
      const updated = await api.updateConsent(customerId, consent);
      setStore((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => (c.id === updated.id ? updated : c)),
      }));
    } catch (err) {
      showToast(err.message || 'Failed to update consent', 'error');
    }
  };

  const handleLogReminder = async (entry) => {
    try {
      const record = await api.logReminder(entry);
      setStore((prev) => ({
        ...prev,
        reminderHistory: [...(prev.reminderHistory || []), record],
      }));
      showToast('Statement PDF downloaded');
    } catch (err) {
      showToast(err.message || 'Could not log reminder', 'error');
    }
  };

  const handleSendEmailReminder = async (payload) => {
    try {
      const { log } = await api.sendEmailReminder(payload);
      setStore((prev) => ({
        ...prev,
        reminderHistory: [...(prev.reminderHistory || []), log],
        customers: prev.customers.map((c) =>
          c.id === payload.customerId ? { ...c, lastRemindedAt: log.date } : c
        ),
      }));
      showToast(`Email reminder sent to ${log.customerEmail}`);
    } catch (err) {
      if (err.payload?.log) {
        setStore((prev) => ({
          ...prev,
          reminderHistory: [...(prev.reminderHistory || []), err.payload.log],
        }));
      }
      throw err;
    }
  };

  const handleSaveShopProfile = async (profile) => {
    try {
      const updated = await api.saveSettings(profile);
      setStore((prev) => ({
        ...prev,
        shopName: updated.name,
        shopProfile: updated,
      }));
      showToast('Shop settings saved');
    } catch (err) {
      showToast(err.message || 'Failed to save shop settings', 'error');
    }
  };

  const handleResetDemo = () => {
    setConfirmState({
      title: 'Reset Ledger?',
      message:
        'This deletes all transactions and reminder history and restores the 4 initial customers with zero balances.',
      confirmLabel: 'Reset Ledger',
      tone: 'danger',
      onConfirm: async () => {
        try {
          const fresh = await api.resetLedger();
          setStore({
            dbMode: store?.dbMode || 'local_json_fallback',
            emailConfigured: Boolean(store?.emailConfigured),
            shopName: fresh.shopProfile?.name || 'UdhaarEase Store',
            shopProfile: fresh.shopProfile,
            customers: fresh.customers || [],
            transactions: [],
            reminderHistory: [],
          });
          setSelectedCustomerId(null);
          setActiveTab('dashboard');
          showToast('Ledger reset to 4 initial customers');
        } catch (err) {
          showToast(err.message || 'Failed to reset ledger', 'error');
        }
      },
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-[#646B66]">
        <Skeleton/>
      </div>
    );
  }

  if (!authenticated) return <AuthPanel onAuthenticated={() => { setAuthenticated(true); setLoading(true); }} />;

  if (apiError || !store) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-4">
        <div className="w-full max-w-md rounded-lg border border-[#DDE3D9] bg-white p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B42318]" />
            <div>
              <h1 className="text-base font-semibold text-[#1C2923]">
                Couldn’t load your ledger
              </h1>
              <p className="mt-2 text-sm">Check your connection and try again.</p>
              <details className="mt-2 text-xs text-muted"><summary>Connection details</summary>{apiError}</details>
              <button
                type="button"
                onClick={loadFromServer}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#214F38] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#102C24]"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Connection
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas text-[#1C2923]">
      <Sidebar
        activeTab={activeTab}
        onNavigate={handleNavigate}
        overdueCount={stats.overdueCustomers}
        shopName={store.shopName}
        dbMode={store.dbMode}
        onOpenVoice={() => setVoiceModalOpen(true)}
        onEditShopName={() => setSettingsOpen(true)}

      />
      <button type="button" onClick={() => { api.logout(); setStore(null); setAuthenticated(false); }} className="fixed right-4 top-3 z-30 rounded-md border border-[#DDE3D9] bg-white px-3 py-1.5 text-xs font-medium text-[#214F38] shadow-sm">Sign out</button>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-[#DDE3D9] bg-white pl-12 pr-3 py-2.5 lg:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#214F38] text-white">
            <BookOpen className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-none text-[#1C2923]">UdhaarEase</p>
            <p className="mt-0.5 truncate text-[11px] text-[#646B66]">{store.shopName}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            setTxnModalState({ isOpen: true, type: 'udhaar', customerId: selectedCustomerId || '' })
          }
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-[#214F38] px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#102C24]"
        >
          <Plus className="h-3.5 w-3.5" />
          Udhaar
        </button>
        <button aria-label="Settings" className="p-2" onClick={() => setSettingsOpen(true)}><Settings size={19}/></button>
      </header>

      {/* Main Content */}
      <main className="pb-24 lg:pb-10 lg:pl-56">
        <motion.div key={activeTab+(selectedCustomer?.id||'')} initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} transition={{duration:.2}} className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {activeTab === 'dashboard' && (
            <DashboardView transactions={store.transactions} remainingTrialDays={store.shop?.remainingTrialDays}
              stats={stats}
              recentTransactions={recentTransactions}
              priorityCustomers={priorityCustomers}
              customerMap={customerMap}
              onOpenVoice={() => setVoiceModalOpen(true)}
              onOpenAddUdhaar={(cid) =>
                setTxnModalState({ isOpen: true, type: 'udhaar', customerId: cid || '' })
              }
              onOpenRecordPayment={(cid) =>
                setTxnModalState({ isOpen: true, type: 'payment', customerId: cid || '' })
              }
              onSelectCustomer={handleSelectCustomer}
              onOpenReminder={(cust) => setReminderCustomer(cust)}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'customers' && !selectedCustomer && (
            <CustomersView
              customers={customerSummaries}
              onAddCustomer={() => {
                setEditingCustomer(null);
                setCustomerModalOpen(true);
              }}
              onSelectCustomer={handleSelectCustomer}
              onOpenAddUdhaar={(cid) =>
                setTxnModalState({ isOpen: true, type: 'udhaar', customerId: cid || '' })
              }
              onOpenRecordPayment={(cid) =>
                setTxnModalState({ isOpen: true, type: 'payment', customerId: cid || '' })
              }
            />
          )}

          {activeTab === 'customers' && selectedCustomer && (
            <CustomerDetailView
              customer={selectedCustomer}
              shopProfile={store.shopProfile}
              onBack={() => setSelectedCustomerId(null)}
              onEditCustomer={(cust) => {
                setEditingCustomer(cust);
                setCustomerModalOpen(true);
              }}
              onDeleteCustomer={handleDeleteCustomer}
              onOpenAddUdhaar={(cid) =>
                setTxnModalState({ isOpen: true, type: 'udhaar', customerId: cid })
              }
              onOpenRecordPayment={(cid) =>
                setTxnModalState({ isOpen: true, type: 'payment', customerId: cid })
              }
              onOpenReminder={(cust) => setReminderCustomer(cust)}
              onDeleteTransaction={handleDeleteTransaction}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              transactions={store.transactions}
              customerMap={customerMap}
              onSelectCustomer={handleSelectCustomer}
              onOpenAddUdhaar={(cid) =>
                setTxnModalState({ isOpen: true, type: 'udhaar', customerId: cid || '' })
              }
              onOpenRecordPayment={(cid) =>
                setTxnModalState({ isOpen: true, type: 'payment', customerId: cid || '' })
              }
              onDeleteTransaction={handleDeleteTransaction}
            />
          )}

          {activeTab === 'recovery' && (
            <RecoveryView shopProfile={store.shopProfile}
              customers={customerSummaries}
              reminderHistory={store.reminderHistory || []}
              onOpenReminder={(cust) => setReminderCustomer(cust)}
              onOpenRecordPayment={(cid) =>
                setTxnModalState({ isOpen: true, type: 'payment', customerId: cid })
              }
              onSelectCustomer={handleSelectCustomer}
            />
          )}
        </motion.div>
      </main>

      <LedgerChat language={store.shopProfile?.defaultLanguage} onTransaction={handleSaveTransaction}
        onReminder={handleSendEmailReminder} onSnapshot={data=>setStore(previous=>({...previous,...data,shopName:data.shopProfile?.name||previous.shopName}))}/>
      {/* Modals */}
      <CustomerModal
        isOpen={customerModalOpen}
        onClose={() => {
          setCustomerModalOpen(false);
          setEditingCustomer(null);
        }}
        onSave={handleSaveCustomer}
        editingCustomer={editingCustomer}
      />

      <TransactionModal
        isOpen={txnModalState.isOpen}
        onClose={() => setTxnModalState((prev) => ({ ...prev, isOpen: false }))}
        onSave={handleSaveTransaction}
        customers={customerSummaries}
        initialType={txnModalState.type}
        initialCustomerId={txnModalState.customerId}
        onRequestNewCustomer={() => {
          setEditingCustomer(null);
          setCustomerModalOpen(true);
        }}
      />

      <VoiceEntryModal
        isOpen={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        customers={customerSummaries}
        onSaveTransaction={handleSaveTransaction}
        onCreateCustomerAndSave={handleCreateCustomerAndSaveTxn}
        onSwitchToManual={() =>
          setTxnModalState({ isOpen: true, type: 'udhaar', customerId: selectedCustomerId || '' })
        }
      />

      <ReminderModal
        isOpen={Boolean(reminderCustomer)}
        onClose={() => setReminderCustomer(null)}
        customer={reminderCustomer ? customerMap[reminderCustomer.id] || reminderCustomer : null}
        shopProfile={store.shopProfile}
        emailConfigured={Boolean(store.emailConfigured)}
        reminderHistory={store.reminderHistory || []}
        onToggleConsent={handleToggleConsent}
        onLogReminder={handleLogReminder}
        onSendEmailReminder={handleSendEmailReminder}
        onSaveCustomerEmail={handleSaveCustomerEmail}
      />

      <ShopSettingsModal emailConfigured={store.emailConfigured} onReset={() => {setSettingsOpen(false); handleResetDemo()}}
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        shopProfile={store.shopProfile}
        onSave={handleSaveShopProfile}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        tone={confirmState?.tone || 'danger'}
        onConfirm={() => confirmState?.onConfirm?.()}
        onCancel={() => setConfirmState(null)}
      />

      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}

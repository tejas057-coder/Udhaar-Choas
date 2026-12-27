import {Button} from './UI';
import { useState, useEffect } from 'react';
import { Info } from 'lucide-react';
import Modal from './Modal';

export default function ShopSettingsModal({ isOpen, onClose, shopProfile, emailConfigured, onReset, onSave }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [upiId, setUpiId] = useState('');
  const [defaultLanguage, setDefaultLanguage] = useState('en');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && shopProfile) {
      setName(shopProfile.name || '');
      setPhone(shopProfile.phone || '');
      setAddress(shopProfile.address || '');
      setUpiId(shopProfile.upiId || '');
      setDefaultLanguage(shopProfile.defaultLanguage || 'en');
      setError('');
    }
  }, [isOpen, shopProfile]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Shop name is required.');
      return;
    }
    if (upiId.trim() && !upiId.trim().includes('@')) {
      setError('Enter a valid UPI ID (e.g., sharmakirana@upi) or leave blank.');
      return;
    }
    onSave({
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      upiId: upiId.trim(),
      defaultLanguage,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Settings"
      subtitle="Shop details appear on statements and receipts."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="shop-name" className="block text-sm font-medium text-[#1C2923]">
            Shop Name <span className="text-[#B42318]">*</span>
          </label>
          <input
            id="shop-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            className="mt-1.5 w-full rounded-md border border-[#DDE3D9] px-3 py-2 text-sm text-[#1C2923] focus:border-[#214F38]"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="shop-phone" className="block text-sm font-medium text-[#1C2923]">
              Contact Phone
            </label>
            <input
              id="shop-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9820011223"
              className="mt-1.5 w-full rounded-md border border-[#DDE3D9] px-3 py-2 text-sm text-[#1C2923] tabular-nums focus:border-[#214F38]"
            />
          </div>

          <div>
            <label htmlFor="shop-upi" className="block text-sm font-medium text-[#1C2923]">
              UPI ID (for QR code)
            </label>
            <input
              id="shop-upi"
              type="text"
              value={upiId}
              onChange={(e) => {
                setUpiId(e.target.value);
                setError('');
              }}
              placeholder="yourshop@upi"
              className="mt-1.5 w-full rounded-md border border-[#DDE3D9] px-3 py-2 text-sm text-[#1C2923] focus:border-[#214F38]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="shop-address" className="block text-sm font-medium text-[#1C2923]">
            Shop Address
          </label>
          <input
            id="shop-address"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Main Market Road, City"
            className="mt-1.5 w-full rounded-md border border-[#DDE3D9] px-3 py-2 text-sm text-[#1C2923] focus:border-[#214F38]"
          />
        </div>

        <div>
          <h3 className="border-t border-border-subtle pt-4 mb-3 font-semibold text-sm">Email notifications</h3><label htmlFor="shop-lang" className="block text-sm font-medium text-[#1C2923]">
            Default Reminder Language
          </label>
          <select
            id="shop-lang"
            value={defaultLanguage}
            onChange={(e) => setDefaultLanguage(e.target.value)}
            className="mt-1.5 w-full rounded-md border border-[#DDE3D9] bg-white px-3 py-2 text-sm text-[#1C2923] focus:border-[#214F38]"
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="mr">मराठी (Marathi)</option>
          </select>
        </div>

        {/* Email Notification Info */}
        <div className="flex items-start gap-2.5 rounded-md border border-[#DDE3D9] bg-[#F5F6F1] px-3.5 py-3 text-xs text-[#646B66]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#214F38]" />
          <p>
            {emailConfigured ? 'Email is configured. Automated 30-day reminders include a PDF statement.' : 'Email is not configured. Contact your administrator to enable reminders.'} Manage consent in each customer’s reminder form.
            </p>
        </div>

        {error && <p className="text-xs font-medium text-[#B42318]">{error}</p>}

        <div className="flex items-center justify-end gap-2.5 border-t border-[#E9EDE6] pt-4">
          <Button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#DDE3D9] bg-white px-4 py-2 text-sm font-medium text-[#1C2923] hover:bg-[#F5F6F1]"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            className="rounded-md bg-[#214F38] px-4 py-2 text-sm font-medium text-white hover:bg-[#102C24]"
          >
            Save Settings
          </Button>
        </div>
      </form>
      <details className="mt-4 border-t border-border-row pt-3 text-xs text-muted"><summary className="cursor-pointer">Ledger management</summary>
        <Button onClick={onReset} className="py-3 text-overdue">Reset ledger</Button>
      </details>
    </Modal>
  );
}

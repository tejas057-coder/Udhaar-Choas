import {Button} from './UI';
import { useState, useEffect } from 'react';
import Modal from './Modal';
import { normalizeIndianPhone, validateIndianPhone } from '../utils/format';

export default function CustomerModal({ isOpen, onClose, onSave, editingCustomer }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (isOpen) {
      if (editingCustomer) {
        setName(editingCustomer.name || '');
        setPhone(editingCustomer.phone || '');
        setEmail(editingCustomer.email || '');
        setAddress(editingCustomer.address || '');
        setNote(editingCustomer.note || '');
      } else {
        setName('');
        setPhone('');
        setEmail('');
        setAddress('');
        setNote('');
      }
      setErrors({});
    }
  }, [isOpen, editingCustomer]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length < 2) {
      nextErrors.name = 'Please enter the customer name (at least 2 characters).';
    }
    const normalizedPhone = phone.trim() ? normalizeIndianPhone(phone) : '';
    if (normalizedPhone && !validateIndianPhone(normalizedPhone)) {
      nextErrors.phone = 'Enter a valid 10-digit Indian mobile number (starting with 6–9) or leave blank.';
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = 'Enter a valid email address or leave blank.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSave({
      id: editingCustomer?.id || null,
      name: trimmedName,
      phone: normalizedPhone,
      email: trimmedEmail,
      address: address.trim(),
      note: note.trim(),
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingCustomer ? 'Edit Customer' : 'Add New Customer'}
      subtitle={
        editingCustomer
          ? 'Update customer contact details, email, and notes.'
          : 'Add a customer to start tracking their udhaar ledger.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="cust-name" className="block text-sm font-medium text-[#1C2923]">
            Full Name <span className="text-[#B42318]">*</span>
          </label>
          <input
            id="cust-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
            }}
            placeholder="e.g. Rajesh Gupta"
            className={`mt-1.5 w-full rounded-md border px-3 py-2 text-sm text-[#1C2923] outline-none transition-colors placeholder:text-[#9AA09C] focus:border-[#214F38] ${
              errors.name ? 'border-[#B42318] bg-[#FEF3F2]/40' : 'border-[#DDE3D9] bg-white'
            }`}
            autoFocus
          />
          {errors.name && <p className="mt-1 text-xs text-[#B42318]">{errors.name}</p>}
        </div>

        <div>
          <label htmlFor="cust-email" className="block text-sm font-medium text-[#1C2923]">
            Email Address <span className="text-xs font-normal text-[#646B66]">(for payment reminders)</span>
          </label>
          <input
            id="cust-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
            }}
            placeholder="e.g. customer@gmail.com"
            className={`mt-1.5 w-full rounded-md border px-3 py-2 text-sm text-[#1C2923] outline-none transition-colors placeholder:text-[#9AA09C] focus:border-[#214F38] ${
              errors.email ? 'border-[#B42318] bg-[#FEF3F2]/40' : 'border-[#DDE3D9] bg-white'
            }`}
          />
          {errors.email && <p className="mt-1 text-xs text-[#B42318]">{errors.email}</p>}
        </div>

        <div>
          <label htmlFor="cust-phone" className="block text-sm font-medium text-[#1C2923]">
            Mobile Number <span className="text-xs font-normal text-[#646B66]">(Optional)</span>
          </label>
          <div className="mt-1.5 flex">
            <span className="inline-flex items-center rounded-l-md border border-r-0 border-[#DDE3D9] bg-[#F5F6F1] px-3 text-sm text-[#646B66]">
              +91
            </span>
            <input
              id="cust-phone"
              type="tel"
              inputMode="numeric"
              maxLength={14}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
              }}
              placeholder="98765 43210"
              className={`w-full rounded-r-md border px-3 py-2 text-sm text-[#1C2923] tabular-nums outline-none transition-colors placeholder:text-[#9AA09C] focus:border-[#214F38] ${
                errors.phone ? 'border-[#B42318] bg-[#FEF3F2]/40' : 'border-[#DDE3D9] bg-white'
              }`}
            />
          </div>
          {errors.phone && <p className="mt-1 text-xs text-[#B42318]">{errors.phone}</p>}
        </div>

        <div>
          <label htmlFor="cust-address" className="block text-sm font-medium text-[#1C2923]">
            Address / Area <span className="text-xs font-normal text-[#646B66]">(Optional)</span>
          </label>
          <input
            id="cust-address"
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="e.g. Station Road, Lane 2"
            className="mt-1.5 w-full rounded-md border border-[#DDE3D9] bg-white px-3 py-2 text-sm text-[#1C2923] outline-none transition-colors placeholder:text-[#9AA09C] focus:border-[#214F38]"
          />
        </div>

        <div>
          <label htmlFor="cust-note" className="block text-sm font-medium text-[#1C2923]">
            Note <span className="text-xs font-normal text-[#646B66]">(Optional)</span>
          </label>
          <textarea
            id="cust-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Monthly kirana customer, pays on 5th"
            className="mt-1.5 w-full resize-none rounded-md border border-[#DDE3D9] bg-white px-3 py-2 text-sm text-[#1C2923] outline-none transition-colors placeholder:text-[#9AA09C] focus:border-[#214F38]"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[#E9EDE6] pt-4">
          <Button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#DDE3D9] bg-white px-4 py-2 text-sm font-medium text-[#1C2923] transition-colors hover:bg-[#F5F6F1]"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            className="rounded-md bg-[#214F38] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#102C24]"
          >
            {editingCustomer ? 'Save Changes' : 'Add Customer'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

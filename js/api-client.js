/**
 * Unified Frontend API Client.
 * Connects to Local Full-Stack Node.js API by default; supports optional Supabase Public Config
 * (Anon Key + RLS ONLY — never service_role keys or admin credentials in frontend).
 */

export async function fetchPortalData() {
  const res = await fetch('/api/portal-data', { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('Unable to fetch portal data');
  return res.json();
}

export async function fetchServices({ category = '', query = '' } = {}) {
  const params = new URLSearchParams();
  if (category) params.set('category', category);
  if (query) params.set('q', query);
  const res = await fetch(`/api/services?${params.toString()}`);
  if (!res.ok) throw new Error('Unable to load services');
  return res.json();
}

export async function fetchNotifications({ sectionType = '', subCategory = '', status = '', query = '' } = {}) {
  const params = new URLSearchParams();
  if (sectionType) params.set('sectionType', sectionType);
  if (subCategory) params.set('subCategory', subCategory);
  if (status) params.set('status', status);
  if (query) params.set('q', query);
  const res = await fetch(`/api/notifications?${params.toString()}`);
  if (!res.ok) throw new Error('Unable to load notifications');
  return res.json();
}

export async function submitCustomerInquiry(payload) {
  const res = await fetch('/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Submission failed. Please verify inputs.');
  }
  return data;
}

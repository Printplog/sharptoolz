import { apiClient } from './apiClient';

export interface PromoCode {
  id: number;
  code: string;
  amount: string;
  is_active: boolean;
  max_uses: number | null;
  times_used: number;
  expires_at: string | null;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface PromoCodeRedemption {
  id: number;
  user: { id: number; username: string; email: string };
  amount: string;
  ip_address: string | null;
  created_at: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export type PromoCodeInput = Partial<
  Pick<PromoCode, 'code' | 'amount' | 'is_active' | 'max_uses' | 'expires_at' | 'note'>
>;

export interface PromoCodeStats {
  total_codes: number;
  live_codes: number;
  total_signups: number;
  signups_last_7_days: number;
  total_bonus_given: string;
  bonus_still_unspent: string;
}

const BASE = '/admin/promo-codes/';

export const getPromoCodeStats = async () => {
  const res = await apiClient.get<PromoCodeStats>(`${BASE}stats/`);
  return res.data;
};

export const getPromoCodes = async (params: { search?: string; page?: number; pageSize?: number }) => {
  const query = new URLSearchParams();
  if (params.search) query.set('search', params.search);
  query.set('page', String(params.page ?? 1));
  query.set('page_size', String(params.pageSize ?? 20));
  const res = await apiClient.get<Paginated<PromoCode>>(`${BASE}?${query.toString()}`);
  return res.data;
};

export const createPromoCode = async (data: PromoCodeInput) => {
  const res = await apiClient.post<PromoCode>(BASE, data);
  return res.data;
};

export const updatePromoCode = async (id: number, data: PromoCodeInput) => {
  const res = await apiClient.patch<PromoCode>(`${BASE}${id}/`, data);
  return res.data;
};

export const deletePromoCode = async (id: number) => {
  await apiClient.delete(`${BASE}${id}/`);
};

export const getPromoCodeRedemptions = async (id: number) => {
  const res = await apiClient.get<Paginated<PromoCodeRedemption>>(`${BASE}${id}/redemptions/?page_size=100`);
  return res.data;
};

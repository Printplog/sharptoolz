// Generouted, changes to this file will be overridden
/* eslint-disable */

import { components, hooks, utils } from '@generouted/react-router/client'

export type Path =
  | `/`
  | `/about`
  | `/admin/analytics`
  | `/admin/api-network`
  | `/admin/api-network/:userId`
  | `/admin/audit-logs`
  | `/admin/dashboard`
  | `/admin/docs`
  | `/admin/documents`
  | `/admin/escort-profiles`
  | `/admin/escort-profiles/:id`
  | `/admin/escort-profiles/new`
  | `/admin/fonts`
  | `/admin/fonts/FontUploadDialog`
  | `/admin/online-banking`
  | `/admin/online-banking/:id`
  | `/admin/payouts`
  | `/admin/promo-codes`
  | `/admin/revenue-distribution`
  | `/admin/settings`
  | `/admin/svg-test-render`
  | `/admin/templates`
  | `/admin/templates/:id`
  | `/admin/tools`
  | `/admin/tools/:id/templates`
  | `/admin/tools/countries/:id`
  | `/admin/traffic-sources`
  | `/admin/transactions`
  | `/admin/tutorials`
  | `/admin/user-activity`
  | `/admin/users`
  | `/admin/users/:id`
  | `/admin/waitlist`
  | `/admin/wallet`
  | `/all-tools`
  | `/all-tools/:id`
  | `/api-docs`
  | `/auth/forgot-password`
  | `/auth/google-callback`
  | `/auth/login`
  | `/auth/register`
  | `/auth/reset-password`
  | `/contact`
  | `/cookies`
  | `/dashboard`
  | `/documents`
  | `/documents/:id`
  | `/embed`
  | `/escort-profiles`
  | `/escort-profiles/:id`
  | `/online-banking`
  | `/online-banking/:id`
  | `/privacy`
  | `/referrals`
  | `/settings`
  | `/settings/api`
  | `/settings/api/appearance`
  | `/sharp-guy`
  | `/sub`
  | `/support`
  | `/svg-test-render`
  | `/terms`
  | `/tools`
  | `/tools/:id`
  | `/tools/escort`
  | `/tools/fernway`
  | `/tutorials`
  | `/wallet`

export type Params = {
  '/admin/api-network/:userId': { userId: string }
  '/admin/escort-profiles/:id': { id: string }
  '/admin/online-banking/:id': { id: string }
  '/admin/templates/:id': { id: string }
  '/admin/tools/:id/templates': { id: string }
  '/admin/tools/countries/:id': { id: string }
  '/admin/users/:id': { id: string }
  '/all-tools/:id': { id: string }
  '/documents/:id': { id: string }
  '/escort-profiles/:id': { id: string }
  '/online-banking/:id': { id: string }
  '/tools/:id': { id: string }
}

export type ModalPath = never

export const { Link, Navigate } = components<Path, Params>()
export const { useModals, useNavigate, useParams } = hooks<Path, Params, ModalPath>()
export const { redirect } = utils<Path, Params>()

import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import LaunchMembership, { remainingOfferSeconds } from '@/features/billing/LaunchMembership'
import { useAuthStore } from '@/store/authStore'
import { useBillingStore, type WalletOverview } from '@/features/billing/store'
import { apiClient } from '@/lib/apiClient'
import i18n from '@/i18n'

export async function run() {
  await i18n.changeLanguage('en')
  const root = createRoot(document.getElementById('root')!)
  const original = { get: apiClient.get, post: apiClient.post, delete: apiClient.delete }
  const account = { kind:'FREE',tier:'FREE',active:false,startsAt:null,expiresAt:null,trialDays:null,daysRemaining:null } as const
  const wallet:WalletOverview = { canJoinClass:false, canCreateClass:false, access:account, subscriptions:[], orders:[] }
  const user = { id:'welcome-qa',email:'welcome-qa@example.invalid',fullName:'Learner',role:'USER',access:account }
  const claimed = new Date(Date.now()-3000).toISOString()
  const created={id:'welcome-order',plan:'MAX_3',currency:'UZS' as const,amountMinor:18000000,status:'PENDING',method:'CLICK',checkoutUrl:'https://my.click.uz/services/pay?service_id=1&merchant_id=2&amount=180000.00&transaction_param=welcome-order',createdAt:new Date().toISOString()}
  const calls:string[]=[]
  useAuthStore.setState({user:user as any,accessToken:'fixture',refreshToken:'fixture'})
  useBillingStore.setState({userId:null,wallet:null})
  apiClient.get=async <T,>(path:string)=>{
    calls.push(path)
    if(path==='/billing/plans')return {providers:[{code:'CLICK',enabled:true}]} as T
    if(path==='/billing/welcome')return {bonusClaimedAt:claimed,serverNow:new Date().toISOString()} as T
    if(path.startsWith('/billing/quote'))return {token:'signed-uzs',amountUzs:180000} as T
    if(path==='/billing/account')return {...wallet,orders:[...wallet.orders]} as T
    throw new Error(path)
  }
  apiClient.post=async <T,>(path:string,body?:unknown)=>{
    assert.equal(path,'/billing/checkout')
    assert.deepEqual(body,{product:'MAX_3',currency:'UZS',provider:'CLICK',quote:'signed-uzs'})
    wallet.orders=[created];return {id:created.id,url:created.checkoutUrl} as T
  }
  apiClient.delete=async <T,>(path:string)=>{
    assert.equal(path,`/billing/requests/${created.id}`)
    wallet.orders=[{...created,status:'CANCELED'}];return {status:'CANCELED'} as T
  }
  const settle=async()=>act(async()=>{await new Promise(resolve=>setTimeout(resolve,25))})
  try {
    const start=new Date('2026-12-27T10:00:00Z').toISOString(), stamp=Date.parse(start)
    assert.equal(remainingOfferSeconds(start,stamp),600)
    assert.equal(remainingOfferSeconds(start,stamp+600000),0)
    assert.equal(remainingOfferSeconds(start,stamp+1080000),0)
    await act(async()=>root.render(<MemoryRouter initialEntries={['/premium']}><LaunchMembership/></MemoryRouter>))
    await settle()
    assert.equal(document.querySelectorAll('.pm-plans > *').length,4)
    assert.equal(document.querySelector('.pm-plans button[aria-pressed="true"] > b')?.textContent,'3 months')
    assert.equal(document.querySelectorAll('.pm-sale').length,4)
    assert.match(document.querySelector('.pm-plans')!.textContent!,/105 000.*180 000.*480 000/)
    await act(async()=>document.querySelector<HTMLButtonElement>('.pm-pay button.pm-action')!.click())
    await settle()
    assert.ok(calls.includes('/billing/quote?product=MAX_3&currency=UZS'))
    const payment=document.querySelector('.billing-click-payment')!
    assert.ok(payment)
    assert.match(payment.textContent!,/180[\s,.]?000/)
    assert.ok(payment.querySelector('a[href^="https://t.me/IvyGoo_bot?start=pay_"]'))
    const cancel=Array.from(payment.querySelectorAll('button')).find(button=>button.textContent?.includes('Cancel order'))!
    await act(async()=>cancel.click());await settle()
    assert.equal(document.querySelector('.billing-click-payment'),null)
    assert.ok(document.querySelector('.pm-pay button.pm-action'))
    console.log('PASS: fixed UZS plans, expiring welcome offer, Click order, QR payment, cancel and retry')
  } finally {
    await act(async()=>root.unmount());Object.assign(apiClient,original)
  }
}

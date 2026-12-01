import React, { act } from 'react'
import assert from 'node:assert/strict'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import Invitation from '../../src/features/sat/DecemberPredictionInvitation'
import { DECEMBER_PREDICTION_START, DECEMBER_PREDICTION_END } from '../../src/features/sat/decemberPrediction'
import { useAuthStore } from '../../src/store/authStore'
import { useAiAssistantStore } from '../../src/store/aiAssistantStore'
import i18n from '../../src/i18n'

function Location() { const location=useLocation();return <output data-location>{location.pathname+location.search+location.hash}</output> }
export async function run() {
  localStorage.clear()
  await i18n.changeLanguage('en')
  const container=document.getElementById('root')!
  const root=createRoot(container)
  const originalNow=Date.now, originalTimeout=window.setTimeout
  let now=DECEMBER_PREDICTION_START+3600000
  Date.now=()=>now
  window.setTimeout=((callback: TimerHandler,delay?: number,...args: unknown[])=>originalTimeout.call(window,callback,delay===2500||delay===1000?0:delay,...args)) as typeof window.setTimeout
  const render=async (enabled=true)=>{await act(async()=>{root.render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><Invitation enabled={enabled}/><Location/></MemoryRouter>);await new Promise(resolve=>originalTimeout(resolve,25))})}
  const settle=async()=>{await act(async()=>{await new Promise(resolve=>originalTimeout(resolve,30))})}
  const invitation=()=>container.querySelector('[data-december-prediction-invitation]')
  try {
    useAiAssistantStore.setState({talkOpen:false,isSending:false,isExamModeActive:false})
    useAuthStore.setState({hydrated:true,accessToken:'local-test',user:{id:'existing-account',createdAt:'2025-01-01'} as never})
    await render();await settle()
    assert.ok(invitation(),'Existing registered account sees the recommendation')
    const close=container.querySelector<HTMLButtonElement>('[aria-label="Dismiss December SAT recommendation"]')!
    await act(async()=>close.click())
    await render();await settle();assert.equal(invitation(),null,'Dismissal survives navigation for that account')
    await act(async()=>useAuthStore.setState({user:{id:'new-account',createdAt:'2026-12-01'} as never}))
    await settle();assert.ok(invitation(),'A different newly registered account has its own invitation')
    await render(false);assert.equal(invitation(),null,'Exam/disabled surfaces suppress the invitation')
    await render();await settle();assert.ok(invitation())
    const action=[...container.querySelectorAll('button')].find(button=>button.textContent?.includes('Explore the three mocks'))!
    await act(async()=>action.click())
    assert.equal(container.querySelector('[data-location]')?.textContent,'/sat/mocks?collection=december-prediction#december-predictions')
    assert.equal(invitation(),null)
    await act(async()=>useAuthStore.setState({user:{id:'deadline-account'} as never}))
    now=DECEMBER_PREDICTION_END-1
    await act(async()=>window.dispatchEvent(new Event('focus')));await settle();assert.ok(invitation(),'December 5 remains included in Tashkent')
    now=DECEMBER_PREDICTION_END
    await act(async()=>window.dispatchEvent(new Event('focus')))
    assert.equal(invitation(),null,'An open tab hides the recommendation at expiry')
    await act(async()=>useAuthStore.setState({user:undefined as never,accessToken:undefined as never}))
    await settle();assert.equal(invitation(),null,'Guests and signed-out accounts see no invitation')
  } finally {
    await act(async()=>root.unmount())
    Date.now=originalNow;window.setTimeout=originalTimeout
  }
}

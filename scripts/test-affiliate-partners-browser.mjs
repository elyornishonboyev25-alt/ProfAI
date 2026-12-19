import { createServer } from 'node:http'
import { spawn, execFileSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'

// Isolated fixture: no production accounts, bank transfers or database writes.
const source = `
import React from 'react'; import {createRoot} from 'react-dom/client'; import {MemoryRouter, Routes, Route, useLocation} from 'react-router-dom';
import i18n from './src/i18n';
import './src/styles/premium-identity.css';
import './src/styles/workspace-refinement.css';
import './src/styles/ielts-exam-workspace.css';
import './src/styles/ivygoo-glass.css';
import './src/styles/midnight-navy.css';
import './src/styles/catalog-glass-finish.css';
import './src/styles/responsive-workspace.css';
import OwnerAffiliates from './src/features/affiliates/AffiliatePanel';
import PartnerDashboard from './src/pages/PartnerDashboard';
import Dashboard from './src/pages/Dashboard';
import PartnerProgram, {ProgramLandingSection} from './src/features/affiliates/ProgramPublic';
import AboutIvyGoo from './src/pages/AboutIvyGoo';
import Membership from './src/features/billing/Membership';
import {apiClient,ApiError} from './src/lib/apiClient'; import {useAuthStore} from './src/store/authStore';
import {useBillingStore} from './src/features/billing/store'; import {BILLING_PRODUCTS} from './src/features/billing/catalog';
const partner={id:'partner-a',email:'partner@gmail.com',code:'K7M4Q9',active:true};
window.qualified=3;
const fixtureUser=useAuthStore.getState().user;
const summary=[{currency:'UZS',earned:1760000,ownEarned:1600000,bonusEarned:160000,paid:0,pending:1760000,sales:1},{currency:'USD',earned:95,ownEarned:95,bonusEarned:0,paid:0,pending:95,sales:1}];
const wallet={canCreateClass:false,canJoinClass:false,subscriptions:[],orders:[],access:{kind:'FREE',tier:'FREE',active:false,startsAt:null,expiresAt:null,trialDays:null,daysRemaining:null}};
useAuthStore.setState({user:{id:'affiliate-browser',email:partner.email,fullName:'Partner',role:'USER',access:wallet.access},accessToken:'fixture'});
useBillingStore.setState({userId:'affiliate-browser',wallet});
const page=items=>({items,total:items.length,page:1,pageSize:20});
let invited=false; window.calls=[];
apiClient.get=async path=>{
 if(path==='/dashboard/overview')return {metrics:{totalTests:0,averageScore:0,weeklyStudySeconds:0,currentRank:null,currentStreak:0},weeklyProgress:[],recommendedTests:[],activityTimeline:[],miniLeaderboard:[]};
 if(path==='/billing/affiliates/me')return {partner,summary,referrals:1,payoutReady:false,eligibility:{qualifiedBuyers:window.qualified,requiredBuyers:5,unlocked:window.qualified>=5,payoutReady:false,canWithdraw:false}};
 if(path==='/billing/affiliates/referral')return {code:partner.code};
 if(path.startsWith('/billing/affiliates/owner?'))return page(window.directoryMode?[{...partner,summary,_count:{referrals:1}},{id:'partner-b',email:'dilshod.hamkor@gmail.com',code:'IELTS2026PREMIUMCODE',active:false,summary:summary.map(row=>({...row,earned:0,ownEarned:0,bonusEarned:0,pending:0,sales:0})),_count:{referrals:0}}]:invited?[{...partner,summary,_count:{referrals:1}}]:[]);
 if(path.includes('/partners?'))return page([{id:'teammate',name:'Dilshod',active:true,joinedAt:'2026-12-15T10:00:00Z',referrals:2,sales:1,directEarned:[{currency:'UZS',amountMinor:1600000}],bonus:[{currency:'UZS',amountMinor:160000}]}]);
 if(path.includes('/activity?'))return page([{createdAt:'2026-12-15T10:00:00Z',user:{id:'customer',fullName:'Aziza Karimova',createdAt:'2026-12-14T08:00:00Z'}}]);
 if(path.includes('/bonuses?'))return page([{id:'bonus',plan:'PRO_1',currency:'UZS',amountMinor:8000000,sourceCommissionMinor:1600000,affiliateCommissionMinor:160000,status:'APPROVED',createdAt:'2026-12-15T10:02:00Z',performedAt:'2026-12-15T10:02:00Z',affiliatePaidAt:null,user:{fullName:'Dilshod'}}]);
 if(path.includes('/sales?'))return page([{id:'sale',plan:'PRO_1',currency:'UZS',amountMinor:8000000,status:'APPROVED',createdAt:'2026-12-15T10:01:00Z',performedAt:'2026-12-15T10:02:00Z',affiliateCommissionMinor:1600000,affiliatePaidAt:null,affiliatePayoutStatus:'WAITING_SETUP',user:{fullName:'Aziza Karimova'}}]);
 if(path==='/billing/plans')return {products:BILLING_PRODUCTS,providers:[{code:'PAYME',currency:'UZS',enabled:true}]};
 if(path==='/billing/discount')return {spun:false,discount:null};
 if(path==='/promo/status')return {telegramEnabled:true,botUsername:'IvyGoo_bot'};
 if(path.startsWith('/billing/quote?')){const q=new URL(path,'http://localhost').searchParams;const p=BILLING_PRODUCTS.find(p=>p.code===q.get('product')); const promoCode=q.get('promoCode')||'';const cents=Math.round(p.amountUsd*(promoCode ? .8 : 1));return {partnerPromo:!!promoCode,product:p.code,currency:'UZS',promoCode,amountUsd:cents,amountUzs:cents*130,subtotalUsd:p.amountUsd,subtotalUzs:p.amountUsd*130,promoDiscountUsd:p.amountUsd-cents,promoDiscountUzs:(p.amountUsd-cents)*130,rate:13000,date:'2026-12-16',expiresAt:Date.now()+900000,token:'fixture-quote'};}
 return wallet;
};
apiClient.post=async(path,body)=>{window.calls.push({path,body});if(path.endsWith('/owner')){invited=true;partner.email=body.email;return partner;}if(path.endsWith('/claim')){if(window.claimFailure==='NETWORK')throw Error('Network unavailable');if(window.claimFailure)throw new ApiError('Fixture code rejection',400,window.claimFailure);return {code:partner.code};}if(path.endsWith('/join'))return {partner};throw Error('Fixture stops before payment');};
apiClient.patch=async(path,body)=>{window.calls.push({path,body});if(path.endsWith('/code')){if(window.codeConflict)throw new ApiError('Occupied',409,'PROMO_EXISTS');partner.code=body.code;return {code:partner.code};}partner.active=body.active;return body;};
const root=createRoot(document.getElementById('root'));
let scene=0;
function Destination(){const location=useLocation();return <pre id="fixture-register">{JSON.stringify(location.state)}</pre>}
window.show=mode=>{
 window.claimFailure=({ownCode:'SELF_REFERRAL',pausedCode:'PARTNER_CODE_INACTIVE',savedCode:'ALREADY_CLAIMED',networkCode:'NETWORK'})[mode];
 if(mode==='home'||mode==='homePaused')partner.active=mode==='home';
 const guest=['program','about','landing','guestCheckout'].includes(mode);
 const stored=fixtureUser||{id:'affiliate-browser',email:partner.email,fullName:'Partner',role:'USER',access:wallet.access};
 useAuthStore.setState({user:guest?null:mode==='codeOwner'?{...stored,email:'elyornishonboyev000@gmail.com'}:mode==='otherCodeOwner'?{...stored,email:'firdavsalimqulov998@gmail.com',nickname:'erkinov'}:stored});
 const path=mode==='home'||mode==='homePaused'?'/dashboard':['owner','codeOwner','otherCodeOwner'].includes(mode)?'/owner':mode==='partner'?'/partner':mode==='about'?'/about':mode==='landing'?'/':mode==='program'||mode==='join'?'/partners?via='+partner.code:'/premium?promo='+partner.code;
 root.render(<MemoryRouter key={mode+(scene++)} initialEntries={[path]}><div style={{maxWidth:1180,margin:'24px auto',padding:16}}><Routes><Route path="/dashboard" element={<Dashboard/>}/><Route path="/owner" element={<OwnerAffiliates/>}/><Route path="/partner" element={<PartnerDashboard/>}/><Route path="/partners" element={<PartnerProgram/>}/><Route path="/about" element={<AboutIvyGoo/>}/><Route path="/" element={<ProgramLandingSection/>}/><Route path="/register" element={<Destination/>}/><Route path="/premium" element={<Membership/>}/></Routes></div></MemoryRouter>);
};
i18n.changeLanguage('uz').then(()=>window.show('owner'));
`
const bundle = await build({ stdin: { contents: source, resolveDir: process.cwd(), loader: 'tsx' }, bundle: true, platform: 'browser', format: 'iife',
  outfile: 'fixture.js', write: false, tsconfig: 'tsconfig.json', define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
  loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.woff2': 'dataurl', '.woff': 'dataurl', '.ttf': 'dataurl' } })
const baseCss = (await postcss([tailwindcss()]).process(await readFile('src/index.css', 'utf8'), { from: 'src/index.css' })).css
const css = baseCss + bundle.outputFiles.filter(file => file.path.endsWith('.css')).map(file => file.text).join('\n')
const logo = execFileSync('git', ['show', 'HEAD:public/brand/ivygoo-logo.png'], { maxBuffer: 5000000 })
const server = createServer((req, res) => {
  if (req.url.startsWith('/brand/ivygoo-logo.png')) { res.setHeader('Content-Type', 'image/png'); res.end(logo); return }
  res.setHeader('Content-Type', (req.url === '/fixture.js' ? 'application/javascript' : req.url === '/fixture.css' ? 'text/css' : 'text/html') + '; charset=utf-8')
  res.end(req.url === '/fixture.js' ? bundle.outputFiles.find(file => file.path.endsWith('.js')).text : req.url === '/fixture.css' ? css : '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>')
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
try {
  const output = 'artifacts/affiliate-partners'
  await mkdir(output, { recursive: true })
  const python = process.env.AFFILIATE_TEST_PYTHON || (process.platform === 'win32' ? 'C:/Users/User/.codex/skill-tools/python/Scripts/python.exe' : 'python3')
  await new Promise((resolve, reject) => {
    const child = spawn(python, ['scripts/test-affiliate-partners-browser.py', `http://127.0.0.1:${server.address().port}`, output], { stdio: 'inherit', windowsHide: true })
    child.once('error', reject); child.once('exit', code => code === 0 ? resolve() : reject(new Error(`Browser checks exited with ${code}`)))
  })
} finally { await new Promise(resolve => server.close(resolve)) }

/** Typeset reviewed text with the site's existing SAT math component, offline. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const result=await build({entryPoints:['src/components/sat/SATRichText.tsx'],bundle:true,platform:'node',format:'esm',write:false,
  jsx:'automatic',alias:{'@':resolve('src')},loader:{'.css':'empty'},external:['react','react/jsx-runtime']})
let code=result.outputFiles[0].text
for(const name of ['react','react/jsx-runtime'])code=code.replaceAll(`from ${JSON.stringify(name)}`,`from ${JSON.stringify(import.meta.resolve(name))}`)
const {default:RichText}=await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
const superscript=Object.fromEntries([...'⁰¹²³⁴⁵⁶⁷⁸⁹ˣᵗᵇᶜ'].map((letter,index)=>[letter,'0123456789xtbc'[index]]))
function latex(text){
  return text.replace(/[⁰¹²³⁴-⁹ˣᵗᵇᶜ]+/g,value=>`^{${[...value].map(letter=>superscript[letter]).join('')}}`)
    .replace(/√\(([^()]+)\)|√(\d+)/g,(_,group,number)=>`\\sqrt{${group??number}}`)
    .replaceAll('π','\\pi ').replaceAll('−','-')
}
function onlyMath(text){
  if(text.includes('$')||/[:]|\b(?:feet|line|point|width|area|mean|year|table|population)\b/i.test(text))return false
  const words=text.match(/[a-z]{2,}/gi)??[]
  return words.every(word=>['sin','cos','tan','log','ln'].includes(word.toLowerCase()))
}
function marked(text,choice){
  if(onlyMath(text))return `$${latex(text)}$`
  if(choice)return text
  return text.split('\n').map(line=>{
    if(onlyMath(line))return `$${latex(line)}$`
    return line.replace(/((?:[fghpqcswBP]\([a-zA-Z]\)|[Rymn])\s*=\s*)(.+?)(?=\. [A-Z]|, (?:where|with|and)| (?:gives|estimates|models|represents|with)\b|$)/g,(full)=>onlyMath(full)?`$${latex(full)}$`:full)
  }).join('\n')
}
const source=JSON.parse(readFileSync('src/data/sat/decemberNativeSolutions.json','utf8')), output={}
for(const [id,question] of Object.entries(source)){
  if(!question.task&&!question.choiceTexts)continue
  const render=(text,choice)=>renderToStaticMarkup(React.createElement(RichText,{text:marked(text.replace(/\$\$/g,'$'),choice),inlineMath:choice}))
  output[id]={task:question.task?render(question.task,false):'',choices:(question.choiceTexts??question.choices??[]).map(text=>render(text,true))}
}
const transcriptions=JSON.parse(readFileSync('src/data/sat/decemberTextTranscriptions.json','utf8'))
for(const [id,fix] of Object.entries(transcriptions)){
  if(!fix.taskRichText&&!fix.choicesRichText)continue
  const render=(text,choice=false)=>renderToStaticMarkup(React.createElement(RichText,{text,inlineMath:choice}))
  output[`presentation:${id}`]={task:fix.taskRichText?render(fix.taskRichText):'',choices:(fix.choicesRichText??[]).map(text=>render(text,true))}
}
mkdirSync('tmp/sat-dsatuz',{recursive:true})
writeFileSync('tmp/sat-dsatuz/typeset-math.json',JSON.stringify(output))
console.log(`Typeset ${Object.keys(output).length} reviewed questions using SATRichText; no network or model calls.`)

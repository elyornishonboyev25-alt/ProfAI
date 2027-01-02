import type { SharedSectionSummary } from '@/lib/sharedResultsApi'

export function downloadResultImage(title: string, date: string, band: number, seconds: number,
  correct: number, total: number, wrong: number, skipped: number, sections: SharedSectionSummary[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  const ctx = canvas.getContext('2d')!
  const font = (weight = 500, size = 21) => { ctx.font = `${weight} ${size}px Arial, sans-serif` }
  function lines(text: string, width: number) {
    const out = ['']
    for (const char of text) {
      if (char === '\n' || ctx.measureText(out[out.length - 1] + char).width > width) out.push('')
      if (char !== '\n') out[out.length - 1] += char
    }
    return out
  }
  font()
  const rows = sections.map(section => (section.answers ?? []).map(answer => {
    const columns = [lines(answer.number, 118), lines(answer.given || '—', 340), lines(answer.key, 415), [answer.status]]
    return { columns, height: Math.max(...columns.map(column => column.length)) * 28 + 26 }
  }))
  const secondsUsed = Math.max(0, Math.round(seconds))
  canvas.height = 352 + sections.reduce((sum, _, i) => sum + 115 + rows[i].reduce((h, row) => h + row.height, 0), 0)
  const rect = (y: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(0, y, canvas.width, h) }
  const write = (value: string, x: number, y: number, color: string, width = 1170) => {
    ctx.fillStyle = color
    ctx.fillText(value, x, y, width)
  }
  rect(0, canvas.height, '#ffffff')
  rect(0, 222, '#11233f')
  font(700, 25)
  write('IvyGoo   /   IELTS', 52, 52, '#a6ceff')
  font(700, 38)
  write(title, 52, 121, '#fff', 885)
  font(500, 23)
  write(new Date(date).toLocaleString() + '     •     ' + Math.floor(secondsUsed / 60) + ' min ' + secondsUsed % 60 + ' sec', 52, 177, '#dceaff')
  font(700, 50)
  write(band.toFixed(1) + ' / 9', 1000, 123, '#fff')
  font(700, 25)
  write(`${correct} / ${total} correct`, 52, 274, '#087756')
  write(`${wrong} incorrect`, 482, 274, '#b63240')
  write(`${skipped} skipped`, 850, 274, '#52647c')
  let y = 307
  const x = [52, 195, 575, 1030]
  sections.forEach((section, i) => {
    rect(y, 60, '#e4efff')
    font(700, 24)
    write(section.title, 52, y + 38, '#112c59', 925)
    write(section.correctAnswers + ' / ' + section.totalQuestions, 1030, y + 38, '#104dcc')
    font(700, 18)
    ;['QUESTION', 'YOUR ANSWER', 'CORRECT ANSWER', 'STATUS'].forEach((label, j) => write(label, x[j], y + 96, '#52647c'))
    y += 115
    font()
    rows[i].forEach(({columns, height}, index) => {
      if (index % 2 === 0) rect(y, height, '#f4f7fc')
      const color = columns[3][0] === 'correct' ? '#087756' : columns[3][0] === 'incorrect' ? '#b63240' : '#52647c'
      columns.forEach((column, j) => column.forEach((line, k) => write(line, x[j], y + 34 + k * 28, j === 3 ? color : '#152944')))
      y += height
    })
  })
  const link = document.createElement('a')
  link.download = 'IvyGoo-IELTS-' + date.replace(/[^0-9]/g, '').slice(0, 14) + '.png'
  link.href = canvas.toDataURL('image/png')
  link.click()
}

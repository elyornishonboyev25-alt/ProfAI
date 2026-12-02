/** Turn source note markers into semantic lists while preserving inline markup. */
export function normalizeSATNoteLists(fragment: DocumentFragment) {
  fragment.querySelectorAll('p').forEach(paragraph => {
    const lines = paragraph.innerHTML.split(/<br\s*\/?\s*>|\n|(?=•\s+)/gi)
    const marker = /^(?:\s|<[^>]+>)*(?:-|•|&#8226;)\s+/
    if (lines.filter(line => marker.test(line)).length < 2) return
    const replacement = document.createDocumentFragment()
    let list: HTMLUListElement | undefined
    for (const line of lines) {
      if (marker.test(line)) {
        if (!list) { list = document.createElement('ul'); replacement.append(list) }
        const item = document.createElement('li')
        item.innerHTML = line.replace(marker, '')
        list.append(item)
      } else if (list?.lastElementChild) {
        list.lastElementChild.insertAdjacentHTML('beforeend', ` ${line}`)
      } else if (line.trim()) {
        const intro = document.createElement('p')
        intro.innerHTML = line
        replacement.append(intro)
      }
    }
    paragraph.replaceWith(replacement)
  })
}

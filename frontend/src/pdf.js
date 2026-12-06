import html2pdf from 'html2pdf.js'
import html2canvas from 'html2canvas'

/**
 * Télécharge la zone #pdf-content en PDF A4.
 */
export function downloadPagePdf(filename = 'f1-predictions') {
  const element = document.getElementById('pdf-content')
  if (!element) {
    console.warn('Zone #pdf-content introuvable')
    return Promise.resolve()
  }

  const opt = {
    margin: [10, 9, 12, 9],
    filename: `${filename}.pdf`,
    image: { type: 'jpeg', quality: 0.96 },
    html2canvas: {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      windowWidth: Math.max(element.scrollWidth, 794),
    },
    jsPDF: {
      unit: 'mm',
      format: 'a4',
      orientation: 'portrait',
    },
    pagebreak: {
      mode: ['css', 'avoid-all'],
      before: '.page-break-before',
      after: '.page-break-after',
      avoid: ['tr', '.card', '.champion-banner', '.disclaimer', '.podium-list li'],
    },
  }

  document.body.classList.add('printing')

  return new Promise((resolve) => {
    setTimeout(async () => {
      try {
        await html2pdf().set(opt).from(element).save()
        resolve()
      } catch (err) {
        console.error('Génération PDF échouée :', err)
        resolve()
      } finally {
        document.body.classList.remove('printing')
      }
    }, 180)
  })
}

/**
 * Capture mobile dark — même affichage que le front PC (vrais tableaux).
 * @param {string} filename
 * @param {string} title
 * @param {string} subtitle
 * @param {object} [opts]
 * @param {number} [opts.limit] - ne garde que les N premières lignes (ex: 8)
 */
export async function downloadMobileCapture(
  filename = 'f1-mobile',
  title = 'F1 · Predictions ML 2026',
  subtitle = 'Estimation ML — pas un résultat certain',
  opts = {},
) {
  const { limit = null } = opts
  const source = document.getElementById('pdf-content')
  if (!source) {
    console.warn('Zone #pdf-content introuvable')
    return
  }

  // Largeur type « contenu PC » pour des tableaux lisibles
  const W = 920
  const BG = '#0b0d11'

  const stage = document.createElement('div')
  stage.className = 'mobile-capture-root'
  stage.style.cssText = `
    position: fixed !important;
    left: -10000px !important;
    top: 0 !important;
    width: ${W}px !important;
    max-width: ${W}px !important;
    margin: 0 !important;
    padding: 20px 24px !important;
    background: ${BG} !important;
    z-index: -1 !important;
    pointer-events: none !important;
    color: #eef0f3 !important;
  `

  const clone = source.cloneNode(true)
  clone.removeAttribute('id')
  clone.querySelectorAll('.page-actions, .tabs').forEach((el) => {
    el.style.display = 'none'
  })

  // Limite aux N premières entrées (tableaux, listes podium, cartes)
  if (limit && limit > 0) {
    clone.querySelectorAll('table tbody').forEach((tbody) => {
      const rows = Array.from(tbody.querySelectorAll('tr'))
      rows.slice(limit).forEach((r) => r.remove())
    })
    clone.querySelectorAll('.podium-list').forEach((list) => {
      const items = Array.from(list.querySelectorAll('li'))
      items.slice(limit).forEach((li) => li.remove())
    })
    clone.querySelectorAll('.cards').forEach((grid) => {
      const cards = Array.from(grid.querySelectorAll('.card'))
      cards.slice(limit).forEach((c) => c.remove())
    })
    // Masque le disclaimer long pour un top-8 plus court
    clone.querySelectorAll('.disclaimer').forEach((el) => {
      el.style.display = 'none'
    })
  }

  stage.appendChild(clone)
  document.body.appendChild(stage)

  await new Promise((r) => setTimeout(r, 100))

  let canvas
  try {
    canvas = await html2canvas(stage, {
      scale: 2,
      backgroundColor: BG,
      useCORS: true,
      logging: false,
      width: W,
      windowWidth: W,
      scrollX: 0,
      scrollY: 0,
    })
  } catch (err) {
    console.error('Capture mobile échouée :', err)
    stage.remove()
    return
  }

  const contentH = Math.ceil(canvas.height / 2)
  const contentW = Math.ceil(canvas.width / 2)

  const HEAD_H = 78
  const FOOT_H = 48
  const GAP = 12
  const outW = contentW
  const outH = HEAD_H + GAP + contentH + GAP + FOOT_H

  const out = document.createElement('canvas')
  out.width = outW * 2
  out.height = outH * 2
  const ctx = out.getContext('2d')
  ctx.scale(2, 2)

  ctx.fillStyle = BG
  ctx.fillRect(0, 0, outW, outH)

  // Bandeau rouge
  const grad = ctx.createLinearGradient(0, 0, outW, 0)
  grad.addColorStop(0, '#e10600')
  grad.addColorStop(0.5, '#ff6b35')
  grad.addColorStop(1, '#7a0000')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, outW, 5)

  const PAD = 24

  // Header
  ctx.fillStyle = '#eef0f3'
  ctx.font = '800 20px Segoe UI, system-ui, sans-serif'
  ctx.fillText(title, PAD, 34)

  ctx.fillStyle = '#9aa2af'
  ctx.font = '13px Segoe UI, system-ui, sans-serif'
  ctx.fillText(subtitle, PAD, 54)

  // Chip
  ctx.fillStyle = 'rgba(0, 210, 106, 0.15)'
  ctx.strokeStyle = 'rgba(0, 210, 106, 0.5)'
  ctx.lineWidth = 1
  roundRect(ctx, PAD, 62, 96, 18, 9)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#00d26a'
  ctx.font = '700 10px Segoe UI, system-ui, sans-serif'
  ctx.fillText('● MODÈLE ML', PAD + 12, 74)

  // Contenu (tableaux PC)
  const contentY = HEAD_H + GAP
  ctx.drawImage(canvas, 0, contentY, contentW, contentH)

  // Footer
  const footY = outH - FOOT_H
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.beginPath()
  ctx.moveTo(PAD, footY)
  ctx.lineTo(outW - PAD, footY)
  ctx.stroke()

  ctx.fillStyle = '#9aa2af'
  ctx.font = '12px Segoe UI, system-ui, sans-serif'
  const footLabel = limit
    ? `Top ${limit} · ExtraTrees + HistGradientBoosting · F1 2026`
    : 'ExtraTrees + HistGradientBoosting · F1 2026'
  ctx.fillText(footLabel, PAD, footY + 24)
  ctx.fillStyle = '#6b7280'
  ctx.font = '11px Segoe UI, system-ui, sans-serif'
  ctx.fillText('Abu Dhabi GP · estimation probabiliste', PAD, footY + 40)

  stage.remove()

  const link = document.createElement('a')
  link.download = `${filename}.png`
  link.href = out.toDataURL('image/png')
  link.click()
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

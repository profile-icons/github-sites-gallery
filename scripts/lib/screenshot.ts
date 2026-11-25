export async function hasDarkPreview(images: { light: string; dark: string }): Promise<boolean> {
  const width = 144
  const height = 90
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Unable to compare screenshots: no canvas context.')

  const samples: Uint8ClampedArray[] = []
  for (const base64 of [images.light, images.dark]) {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }))
    try {
      context.clearRect(0, 0, width, height)
      context.drawImage(bitmap, 0, 0, width, height)
      samples.push(context.getImageData(0, 0, width, height).data)
    } finally {
      bitmap.close()
    }
  }

  const [light, dark] = samples
  if (!light || !dark) return false
  let substantiallyDarker = 0
  let totalDarkening = 0
  for (let i = 0; i < light.length; i += 4) {
    const change =
      0.2126 * ((light[i] ?? 0) - (dark[i] ?? 0)) +
      0.7152 * ((light[i + 1] ?? 0) - (dark[i + 1] ?? 0)) +
      0.0722 * ((light[i + 2] ?? 0) - (dark[i + 2] ?? 0))
    totalDarkening += change
    if (change >= 30) substantiallyDarker += 1
  }
  const count = width * height
  return substantiallyDarker / count >= 0.05 && totalDarkening / count >= 4
}

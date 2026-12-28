export function zip(obj) {
  const enc = new TextEncoder(),
    chunks = [],
    dir = []
  let offset = 0
  const num = (v, n = 4) => Array.from({ length: n }, (_, i) => (v >>> (8 * i)) & 255),
    sh = (v) => num(v, 2)
  for (let [path, txt] of Object.entries(obj)) {
    const name = enc.encode(path),
      bytes = typeof txt === 'string' ? enc.encode(txt) : txt
    let crc = -1
    for (let v of bytes) {
      crc ^= v
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
    const fields = [
      ...sh(20),
      ...sh(2048),
      ...sh(0),
      ...sh(0),
      ...sh(23964),
      ...num(~crc),
      ...num(bytes.length),
      ...num(bytes.length),
      ...sh(name.length),
      ...sh(0),
    ]
    let head = new Uint8Array([80, 75, 3, 4, ...fields, ...name])
    chunks.push(head, bytes)
    dir.push(
      80,
      75,
      1,
      2,
      ...sh(20),
      ...fields,
      ...sh(0),
      ...sh(0),
      ...sh(0),
      ...num(0),
      ...num(offset),
      ...name,
    )
    offset += head.length + bytes.length
  }
  const n = Object.keys(obj).length
  return new Blob(
    [
      ...chunks,
      new Uint8Array(dir),
      new Uint8Array([
        80,
        75,
        5,
        6,
        ...num(0),
        ...sh(n),
        ...sh(n),
        ...num(dir.length),
        ...num(offset),
        ...sh(0),
      ]),
    ],
    { type: 'application/zip' },
  )
}

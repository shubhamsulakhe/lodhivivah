'use client'
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

interface QrCodeImgProps {
  value: string
  size?: number
  className?: string
  alt?: string
}

export default function QrCodeImg({ value, size = 96, className = '', alt = 'QR Code' }: QrCodeImgProps) {
  const [src, setSrc] = useState<string>('')

  useEffect(() => {
    let mounted = true
    if (!value) {
      setSrc('')
      return
    }
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: {
        dark: '#431407',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (mounted) setSrc(url)
      })
      .catch(() => {
        if (mounted) setSrc('')
      })
    return () => {
      mounted = false
    }
  }, [value, size])

  if (!src) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`bg-orange-50 border border-orange-200 rounded-lg animate-pulse ${className}`}
      />
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`rounded-lg border border-orange-200/80 bg-white ${className}`}
    />
  )
}

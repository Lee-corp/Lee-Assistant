import { useCallback, useEffect, useRef, useState } from 'react'

async function ensureMicPermission(): Promise<boolean> {
  try {
    const result = await navigator.permissions.query({ name: 'microphone' as PermissionName })
    if (result.state === 'granted') return true
    if (result.state === 'denied') return false

    // Permission is "prompt" — side panel can't show the prompt, so open a tab
    return new Promise<boolean>((resolve) => {
      const listener = (message: { type: string; granted: boolean }) => {
        if (message.type === 'MIC_PERMISSION_RESULT') {
          chrome.runtime.onMessage.removeListener(listener)
          resolve(message.granted)
        }
      }
      chrome.runtime.onMessage.addListener(listener)
      chrome.tabs.create({ url: chrome.runtime.getURL('tabs/mic-permission.html') })
    })
  } catch {
    // permissions.query not supported, try getUserMedia directly
    return true
  }
}

export function useAudioRecorder() {
  const [isRecording, setIsRecording] = useState(false)
  const [duration, setDuration] = useState(0)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | undefined>(undefined)
  const resolveStopRef = useRef<((blob: Blob) => void) | null>(null)

  const cleanupStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
    if (timerRef.current !== undefined) {
      clearInterval(timerRef.current)
      timerRef.current = undefined
    }
    setDuration(0)
  }, [])

  const startRecording = useCallback(async () => {
    try {
      const hasPermission = await ensureMicPermission()
      if (!hasPermission) return

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      chunksRef.current = []

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus',
      })
      mediaRecorderRef.current = mediaRecorder

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm;codecs=opus' })
        chunksRef.current = []
        cleanupStream()
        setIsRecording(false)
        if (resolveStopRef.current) {
          resolveStopRef.current(blob)
          resolveStopRef.current = null
        }
      }

      mediaRecorder.start()
      setIsRecording(true)
      setDuration(0)

      timerRef.current = window.setInterval(() => {
        setDuration(prev => prev + 1)
      }, 1000)
    } catch (err) {
      console.error('Failed to start recording:', err)
      cleanupStream()
    }
  }, [cleanupStream])

  const stopRecording = useCallback((): Promise<Blob> => {
    return new Promise((resolve) => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        resolveStopRef.current = resolve
        mediaRecorderRef.current.stop()
      } else {
        resolve(new Blob([], { type: 'audio/webm;codecs=opus' }))
      }
    })
  }, [])

  const cancelRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.onstop = null
      mediaRecorderRef.current.stop()
    }
    resolveStopRef.current = null
    chunksRef.current = []
    cleanupStream()
    setIsRecording(false)
  }, [cleanupStream])

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.onstop = null
        mediaRecorderRef.current.stop()
      }
      cleanupStream()
    }
  }, [cleanupStream])

  return {
    isRecording,
    duration,
    startRecording,
    stopRecording,
    cancelRecording,
  }
}
